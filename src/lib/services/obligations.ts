import type { ModuleKey } from "@prisma/client";
import type { ObligationType, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { can, obligationScopeWhere, type Principal } from "../permissions";
import { forbidden, notFound } from "../errors";
import { audit } from "../audit";
import { CATEGORY_DEFS, MONTHS } from "../constants";
import { getSettings } from "../settings";

function moduleForType(t: ObligationType): ModuleKey {
  if (t === "ENTREGA_CONTABLE") return "CONTABLE";
  if (t === "LEGAL" || t === "REUNION") return "LEGAL";
  if (t === "AUDITORIA") return "AUDITORIA";
  return "FISCAL";
}

export function assertObligationPerm(p: Principal, action: "view" | "create" | "edit" | "delete", o: { companyId: string | null; type: ObligationType; categoryId?: string | null }) {
  const ok = o.companyId
    ? can(p, action, { companyId: o.companyId, module: moduleForType(o.type) })
    : p.roleKey === "SUPERADMIN" || p.roleKey === "DIRECCION" || (action === "view");
  if (!ok) throw forbidden();
}

export async function listObligations(p: Principal, f: { from: Date; to: Date; companyId?: string; type?: string; status?: string }) {
  return prisma.obligation.findMany({
    where: {
      AND: [obligationScopeWhere(p)],
      dueDate: { gte: f.from, lte: f.to },
      ...(f.companyId ? { companyId: f.companyId } : {}),
      ...(f.type ? { type: f.type as ObligationType } : {}),
      ...(f.status ? { status: f.status as never } : {}),
    },
    orderBy: { dueDate: "asc" },
    include: { company: { select: { id: true, shortName: true } }, responsible: { select: { id: true, name: true } }, category: { select: { id: true, name: true, code: true } } },
  });
}

export type ObligationInput = {
  companyId: string | null;
  categoryId?: string | null;
  type: ObligationType;
  title: string;
  description?: string | null;
  dueDate: Date;
  responsibleId?: string | null;
  alertDays?: number[];
  amountDeclared?: number | null;
  amountPaid?: number | null;
};

export async function createObligation(p: Principal, input: ObligationInput, ip?: string | null) {
  assertObligationPerm(p, "create", input);
  const settings = await getSettings();
  const o = await prisma.obligation.create({
    data: {
      ...input,
      fiscalYear: input.dueDate.getFullYear(),
      month: input.dueDate.getMonth() + 1,
      alertDays: input.alertDays?.length ? input.alertDays : settings.alertDays,
    },
  });
  await audit({ userId: p.id, action: "CREAR", entity: "Obligación", entityId: o.id, companyId: o.companyId, summary: `Registró "${o.title}" con vencimiento ${o.dueDate.toISOString().slice(0, 10)}`, ip });
  return o;
}

export async function updateObligation(p: Principal, id: string, data: Partial<ObligationInput> & { status?: "PENDIENTE" | "CUMPLIDA" | "CANCELADA"; presentedAt?: Date | null; acuseDocumentId?: string | null; paymentDocumentId?: string | null }, ip?: string | null) {
  const o = await prisma.obligation.findUnique({ where: { id } });
  if (!o) throw notFound();
  assertObligationPerm(p, "edit", o);
  const upd: Prisma.ObligationUncheckedUpdateInput = { ...data };
  if (data.status === "CUMPLIDA" && !data.presentedAt && !o.presentedAt) upd.presentedAt = new Date();
  const res = await prisma.obligation.update({ where: { id }, data: upd });
  await audit({ userId: p.id, action: "EDITAR", entity: "Obligación", entityId: id, companyId: o.companyId, summary: data.status && data.status !== o.status ? `Marcó "${o.title}" como ${data.status.toLowerCase()}` : `Editó "${o.title}"`, details: JSON.parse(JSON.stringify(data)), ip });
  return res;
}

export async function deleteObligation(p: Principal, id: string, ip?: string | null) {
  const o = await prisma.obligation.findUnique({ where: { id } });
  if (!o) throw notFound();
  assertObligationPerm(p, "delete", o);
  await prisma.obligation.delete({ where: { id } });
  await audit({ userId: p.id, action: "ELIMINAR", entity: "Obligación", entityId: id, companyId: o.companyId, summary: `Eliminó "${o.title}"`, ip });
}

/**
 * Genera el calendario fiscal base de un ejercicio para una empresa (idempotente).
 * Fechas configurables: el día límite proviene de la configuración de la categoría o del valor general.
 */
export async function generateFiscalCalendar(companyId: string, year: number, opts: { isDemo?: boolean; responsibleId?: string | null; onlyUpcoming?: boolean } = {}) {
  const settings = await getSettings();
  const cats = await prisma.category.findMany({ where: { code: { in: ["declaraciones-provisionales", "imss-sar-infonavit-isn", "declaracion-anual", "balanzas-mensuales", "diot-contabilidad-electronica", "volumetricos", "dictamen-calidad-volumetricos"] } } });
  const ccs = await prisma.companyCategory.findMany({ where: { companyId, categoryId: { in: cats.map((c) => c.id) } } });
  const catBy = (code: string) => cats.find((c) => c.code === code)!;
  const has = (code: string) => cats.some((c) => c.code === code);
  const dueDayOf = (code: string) => ccs.find((x) => x.categoryId === catBy(code).id)?.dueDay ?? CATEGORY_DEFS.find((c) => c.code === code)?.defaultDueDay ?? settings.defaultDueDay;
  const applies = (code: string) => has(code) && (ccs.find((x) => x.categoryId === catBy(code).id)?.applies ?? true);

  const items: Prisma.ObligationCreateManyInput[] = [];
  for (let m = 1; m <= 12; m++) {
    const label = `${MONTHS[m - 1]} ${year}`;
    const due = (code: string) => new Date(year, m, dueDayOf(code), 12);
    if (applies("declaraciones-provisionales"))
      items.push({ companyId, categoryId: catBy("declaraciones-provisionales").id, type: "DECLARACION_MENSUAL", title: `Declaración provisional ISR/IVA – ${label}`, dueDate: due("declaraciones-provisionales"), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
    if (applies("imss-sar-infonavit-isn")) {
      items.push({ companyId, categoryId: catBy("imss-sar-infonavit-isn").id, type: "FISCAL", title: `IMSS / SAR / INFONAVIT – ${label}`, dueDate: due("imss-sar-infonavit-isn"), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
      items.push({ companyId, categoryId: catBy("imss-sar-infonavit-isn").id, type: "FISCAL", title: `3% ISN – ${label}`, dueDate: due("imss-sar-infonavit-isn"), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
    }
    if (applies("volumetricos"))
      items.push({ companyId, categoryId: catBy("volumetricos").id, type: "LEGAL", title: `Reporte mensual de volumétricos – ${label}`, dueDate: due("volumetricos"), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
    if (applies("dictamen-calidad-volumetricos") && m % 3 === 0)
      items.push({ companyId, categoryId: catBy("dictamen-calidad-volumetricos").id, type: "LEGAL", title: `Dictamen de calidad (volumétricos) – T${m / 3} ${year}`, dueDate: due("dictamen-calidad-volumetricos"), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
    if (applies("diot-contabilidad-electronica")) {
      const cat = catBy("diot-contabilidad-electronica").id;
      // DIOT: último día del mes inmediato posterior · Contabilidad electrónica (balanza XML, PM): día 3 del segundo mes posterior
      items.push({ companyId, categoryId: cat, type: "FISCAL", title: `DIOT – ${label}`, dueDate: new Date(year, m + 1, 0, 12), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
      items.push({ companyId, categoryId: cat, type: "FISCAL", title: `Contabilidad electrónica (balanza XML) – ${label}`, dueDate: new Date(year, m + 1, 3, 12), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
    }
    if (applies("balanzas-mensuales"))
      items.push({ companyId, categoryId: catBy("balanzas-mensuales").id, type: "ENTREGA_CONTABLE", title: `Entrega de información contable – ${label}`, dueDate: new Date(year, m, Math.min(dueDayOf("balanzas-mensuales"), 28), 12), fiscalYear: year, month: m, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });
  }
  if (applies("declaracion-anual"))
    items.push({ companyId, categoryId: catBy("declaracion-anual").id, type: "DECLARACION_ANUAL", title: `Declaración anual ${year}`, dueDate: new Date(year + 1, 2, 31, 12), fiscalYear: year, month: null, alertDays: settings.alertDays, isDemo: !!opts.isDemo, responsibleId: opts.responsibleId });

  const existing = await prisma.obligation.findMany({ where: { companyId, fiscalYear: year }, select: { title: true } });
  const have = new Set(existing.map((e) => e.title));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const toCreate = items.filter((i) => !have.has(i.title) && (!opts.onlyUpcoming || new Date(i.dueDate as Date) >= today));
  if (toCreate.length) await prisma.obligation.createMany({ data: toCreate });
  return toCreate.length;
}
