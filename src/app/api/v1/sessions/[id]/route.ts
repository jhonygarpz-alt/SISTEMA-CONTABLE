import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { forbidden, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";

/** Revoca una sesión (propia o, para superadmin, de cualquier usuario) */
export const DELETE = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const s = await prisma.session.findUnique({ where: { id }, include: { user: true } });
  if (!s) throw notFound();
  if (s.userId !== p.id && !systemPerms.manageUsers(p)) throw forbidden();
  await prisma.session.update({ where: { id }, data: { revokedAt: new Date() } });
  await audit({ userId: p.id, action: "SESION_REVOCADA", entity: "Sesión", entityId: id, summary: `Revocó una sesión de ${s.user.email}`, ip: ipOf(req) });
  return { ok: true };
});
