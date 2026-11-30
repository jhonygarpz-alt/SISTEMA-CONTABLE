import { Settings } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { sp, type SP } from "@/lib/context";
import { getSettings } from "@/lib/settings";
import { storageDriverName } from "@/lib/storage";
import { PageHeader } from "@/components/ui";
import { SettingsPanels } from "./panels";

export const metadata = { title: "Configuración general" };

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const q = await searchParams;
  const admin = systemPerms.manageSettings(p);
  const [settings, sessions, demo, lastAlerts] = await Promise.all([
    getSettings(),
    prisma.session.findMany({ where: { revokedAt: null, expiresAt: { gt: new Date() }, ...(admin && sp(q, "todas") === "1" ? {} : { userId: p.id }) }, include: { user: { select: { name: true, email: true } } }, orderBy: { lastSeenAt: "desc" }, take: 100 }),
    prisma.document.count({ where: { isDemo: true } }),
    prisma.setting.findUnique({ where: { key: "alerts.lastRun" } }),
  ]);
  return (
    <div>
      <PageHeader title="Configuración" subtitle="Parámetros generales, seguridad, sesiones y respaldos" icon={<Settings size={26} />} />
      <SettingsPanels
        tab={sp(q, "tab") ?? (admin ? "general" : "sesiones")}
        admin={admin}
        selfId={p.id}
        currentSessionId={(p as { sessionId?: string }).sessionId ?? ""}
        settings={settings}
        info={{ storage: storageDriverName(), demoDocs: demo, lastAlerts: (lastAlerts?.value as string) ?? null, encryption: !!process.env.ENCRYPTION_KEY, secureCookies: process.env.COOKIE_SECURE === "true", sessionHours: Number(process.env.SESSION_TTL_HOURS || 8) }}
        sessions={sessions.map((s) => ({ id: s.id, user: s.user.name, email: s.user.email, ip: s.ip, userAgent: s.userAgent, createdAt: s.createdAt.toISOString(), lastSeenAt: s.lastSeenAt.toISOString(), expiresAt: s.expiresAt.toISOString() }))}
      />
    </div>
  );
}
