import { AppShell } from "@/components/shell/app-shell";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { scopeWhere, systemPerms } from "@/lib/permissions";
import type { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const p = await requirePage();
  const [notifications, pendingDocs, pendingRecs] = await Promise.all([
    prisma.notification.count({ where: { userId: p.id, readAt: null } }),
    prisma.document.count({ where: { AND: [scopeWhere(p, "validate") as Prisma.DocumentWhereInput], status: "EN_REVISION", deletedAt: null } }),
    prisma.record.count({ where: { AND: [scopeWhere(p, "validate") as Prisma.RecordWhereInput], status: "EN_REVISION", deletedAt: null } }),
  ]);
  return (
    <AppShell
      user={{ name: p.name, email: p.email, roleName: p.roleName }}
      flags={{ admin: systemPerms.manageUsers(p), audit: systemPerms.viewAudit(p), notifications, pendingReview: pendingDocs + pendingRecs }}
    >
      {children}
    </AppShell>
  );
}
