import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { hashPassword, requireApi, validatePasswordStrength } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";

const schema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  roleKey: z.string().optional(),
  active: z.boolean().optional(),
  password: z.string().optional(),
  unlock: z.boolean().optional(),
});

/** El superadministrador administra a todos; cualquier usuario puede cambiar su propia contraseña */
export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = schema.parse(await readJson(req));
  const self = id === p.id;
  const admin = systemPerms.manageUsers(p);
  if (!admin && !(self && Object.keys(b).every((k) => k === "password"))) throw forbidden();
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw notFound();
  const data: Record<string, unknown> = {};
  if (b.name) data.name = b.name;
  if (b.roleKey) {
    const role = await prisma.role.findUnique({ where: { key: b.roleKey } });
    if (!role) throw badRequest("Rol inválido");
    data.roleId = role.id;
  }
  if (b.active !== undefined) {
    if (self && !b.active) throw badRequest("No puede desactivar su propio usuario");
    data.active = b.active;
  }
  if (b.unlock) Object.assign(data, { failedAttempts: 0, lockedUntil: null });
  if (b.password) {
    const err = validatePasswordStrength(b.password);
    if (err) throw badRequest(err);
    data.passwordHash = await hashPassword(b.password);
  }
  await prisma.user.update({ where: { id }, data });
  if (b.active === false || b.password) await prisma.session.updateMany({ where: { userId: id, revokedAt: null, ...(self ? { NOT: { id: (p as { sessionId?: string }).sessionId } } : {}) }, data: { revokedAt: new Date() } });
  await audit({ userId: p.id, action: "EDITAR", entity: "Usuario", entityId: id, summary: `Actualizó el usuario ${user.email}${b.password ? " (contraseña)" : ""}${b.active === false ? " (desactivado)" : ""}`, ip: ipOf(req) });
  return { ok: true };
});
