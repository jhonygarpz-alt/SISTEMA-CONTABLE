import { notFound } from "next/navigation";
import { Users } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { PageHeader } from "@/components/ui";
import { UsersTable } from "./users-table";

export const metadata = { title: "Administración de usuarios" };

export default async function UsersPage() {
  const p = await requirePage();
  if (!systemPerms.manageUsers(p)) notFound();
  const [users, roles] = await Promise.all([
    prisma.user.findMany({ include: { role: true, _count: { select: { grants: true, sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } } } } }, orderBy: { name: "asc" } }),
    prisma.role.findMany({ orderBy: { createdAt: "asc" } }),
  ]);
  return (
    <div>
      <PageHeader title="Administración de usuarios" subtitle={`${users.length} usuarios · ${roles.length} perfiles`} icon={<Users size={26} />} />
      <UsersTable
        selfId={p.id}
        roles={roles.map((r) => ({ key: r.key, name: r.name, description: r.description }))}
        users={users.map((u) => ({ id: u.id, name: u.name, email: u.email, roleKey: u.role.key, roleName: u.role.name, active: u.active, locked: !!u.lockedUntil && u.lockedUntil > new Date(), lastLoginAt: u.lastLoginAt?.toISOString() ?? null, grants: u._count.grants, sessions: u._count.sessions }))}
      />
    </div>
  );
}
