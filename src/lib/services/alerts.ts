import type { ModuleKey } from "@prisma/client";
import { prisma } from "../db";
import { daysUntil, fmtDate } from "../format";
import { getSettings } from "../settings";
import { can, type Principal } from "../permissions";
import type { RoleKey } from "../constants";

/** Umbral de alerta alcanzado: el menor de alertDays que sea >= días restantes. */
export function alertBucket(days: number, alertDays: number[]): number | "vencida" | null {
  if (days < 0) return "vencida";
  const sorted = [...alertDays].sort((a, b) => a - b);
  const t = sorted.find((d) => days <= d);
  return t ?? null;
}

type Recipient = { id: string; roleKey: RoleKey; grants: Principal["grants"]; name: string; email: string; roleName: string };

async function recipients(): Promise<Recipient[]> {
  const users = await prisma.user.findMany({ where: { active: true }, include: { role: true, grants: true } });
  return users.map((u) => ({ id: u.id, name: u.name, email: u.email, roleKey: u.role.key as RoleKey, roleName: u.role.name, grants: u.grants }));
}

async function notify(userId: string, n: { kind: string; severity: string; title: string; message: string; link?: string; dedupeKey: string }) {
  await prisma.notification.upsert({
    where: { userId_dedupeKey: { userId, dedupeKey: n.dedupeKey } },
    create: { userId, ...n },
    update: {},
  });
}

/**
 * Genera notificaciones anticipadas (30, 15, 7, 3 y 1 día por defecto) de:
 *  - obligaciones del calendario pendientes
 *  - certificados / credenciales fiscales por vencer
 *  - documentos con vigencia por vencer
 * Es idempotente (dedupeKey por umbral). Se ejecuta por cron (/api/v1/cron/alerts) y al abrir el dashboard.
 */
export async function runAlerts(now = new Date()) {
  const settings = await getSettings();
  const users = await recipients();
  const horizon = new Date(now.getTime() + 31 * 86400000);
  const since = new Date(now.getTime() - 60 * 86400000);
  let created = 0;

  const watchers = (companyId: string | null, module: ModuleKey, responsibleId?: string | null, categoryId?: string | null, sensitive = false) =>
    users.filter(
      (u) =>
        u.id === responsibleId ||
        (["SUPERADMIN", "DIRECCION", `ADMIN_${module === "AUDITORIA" ? "CONTABLE" : module}`].includes(u.roleKey) &&
          can(u, "view", { companyId: companyId ?? undefined, module, categoryId: categoryId ?? undefined, sensitive })),
    );

  const obligations = await prisma.obligation.findMany({
    where: { status: "PENDIENTE", dueDate: { lte: horizon, gte: since } },
    include: { company: true, category: true },
  });
  for (const o of obligations) {
    const days = daysUntil(o.dueDate, now);
    const bucket = alertBucket(days, o.alertDays.length ? o.alertDays : settings.alertDays);
    if (bucket == null) continue;
    const module = o.category?.module ?? (["REUNION", "LEGAL"].includes(o.type) ? "LEGAL" : o.type === "AUDITORIA" ? "AUDITORIA" : o.type === "ENTREGA_CONTABLE" ? "CONTABLE" : "FISCAL");
    for (const u of watchers(o.companyId, module, o.responsibleId, o.categoryId, o.category?.sensitive)) {
      await notify(u.id, {
        kind: "VENCIMIENTO",
        severity: bucket === "vencida" ? "danger" : bucket <= 3 ? "danger" : bucket <= 7 ? "warning" : "info",
        title: bucket === "vencida" ? `Vencida: ${o.title}` : `Vence en ${days} día(s): ${o.title}`,
        message: `${o.company?.shortName ?? "General"} · Fecha límite ${fmtDate(o.dueDate)}`,
        link: `/calendario?fecha=${o.dueDate.toISOString().slice(0, 10)}&obligacion=${o.id}`,
        dedupeKey: `obl:${o.id}:${bucket}`,
      });
      created++;
    }
  }

  const creds = await prisma.fiscalCredential.findMany({ where: { validTo: { lte: horizon, gte: since } }, include: { company: true } });
  const certCat = await prisma.category.findUnique({ where: { code: "certificados" } });
  for (const c of creds) {
    const days = daysUntil(c.validTo!, now);
    const bucket = alertBucket(days, settings.alertDays);
    if (bucket == null) continue;
    for (const u of watchers(c.companyId, "FISCAL", null, certCat?.id, true)) {
      await notify(u.id, {
        kind: "VENCIMIENTO",
        severity: bucket === "vencida" || bucket <= 7 ? "danger" : "warning",
        title: bucket === "vencida" ? `Certificado vencido: ${c.label}` : `Certificado ${c.type} vence en ${days} día(s)`,
        message: `${c.company.shortName} · ${c.label} · vigencia ${fmtDate(c.validTo)}`,
        link: `/modulos/fiscal?empresa=${c.companyId}#certificados`,
        dedupeKey: `cred:${c.id}:${bucket}`,
      });
      created++;
    }
  }

  const docs = await prisma.document.findMany({
    where: { deletedAt: null, status: "VALIDADO", expiresAt: { lte: horizon, gte: since } },
    include: { company: true, category: true },
  });
  for (const d of docs) {
    const days = daysUntil(d.expiresAt!, now);
    const bucket = alertBucket(days, settings.alertDays);
    if (bucket == null) continue;
    for (const u of watchers(d.companyId, d.category.module, d.responsibleId, d.categoryId, d.category.sensitive)) {
      await notify(u.id, {
        kind: "VENCIMIENTO",
        severity: bucket === "vencida" || bucket <= 7 ? "danger" : "warning",
        title: bucket === "vencida" ? `Documento vencido: ${d.title}` : `Documento vence en ${days} día(s)`,
        message: `${d.company.shortName} · ${d.category.name} · ${d.title}`,
        link: `/documentos/${d.id}`,
        dedupeKey: `doc:${d.id}:${bucket}`,
      });
      created++;
    }
  }

  await prisma.setting.upsert({ where: { key: "alerts.lastRun" }, create: { key: "alerts.lastRun", value: now.toISOString() }, update: { value: now.toISOString() } });
  return { processed: obligations.length + creds.length + docs.length, notifications: created };
}

/** Ejecuta alertas si la última corrida fue hace más de 1 hora (para entornos sin cron). */
export async function runAlertsIfStale() {
  const row = await prisma.setting.findUnique({ where: { key: "alerts.lastRun" } });
  const last = row ? new Date(row.value as string) : new Date(0);
  if (Date.now() - last.getTime() > 3600_000) await runAlerts();
}

/** Notificación de flujo de trabajo a usuarios que pueden validar el alcance */
export async function notifyReviewers(scope: { companyId: string; module: ModuleKey; categoryId: string; sensitive: boolean }, n: { title: string; message: string; link: string; dedupeKey: string }, excludeUserId?: string) {
  const users = await recipients();
  for (const u of users) {
    if (u.id === excludeUserId) continue;
    if (u.roleKey === "SUPERADMIN" || u.roleKey === "DIRECCION") {
      // Dirección y superadmin reciben sólo si tienen permiso de validar explícito en el alcance
    }
    if (!can(u, "validate", scope)) continue;
    await notify(u.id, { kind: "REVISION", severity: "info", ...n });
  }
}

export async function notifyUser(userId: string | null | undefined, n: { kind: string; severity: string; title: string; message: string; link?: string; dedupeKey: string }) {
  if (!userId) return;
  await notify(userId, n);
}
