import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { hashPassword, requireApi, validatePasswordStrength } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roleTemplate, systemPerms } from "@/lib/permissions";
import { badRequest, forbidden } from "@/lib/errors";
import { audit } from "@/lib/audit";
import type { RoleKey } from "@/lib/constants";

export const GET = handler(async () => {
  const p = await requireApi();
  if (!systemPerms.manageUsers(p)) throw forbidden();
  return prisma.user.findMany({ select: { id: true, name: true, email: true, active: true, lastLoginAt: true, role: true }, orderBy: { name: "asc" } });
});

const schema = z.object({
  name: z.string().trim().min(3).max(120),
  email: z.string().trim().toLowerCase().email(),
  roleKey: z.string(),
  password: z.string().min(1),
  applyTemplate: z.boolean().default(true),
});

export const POST = handler(async (req) => {
  const p = await requireApi();
  if (!systemPerms.manageUsers(p)) throw forbidden();
  const b = schema.parse(await readJson(req));
  const err = validatePasswordStrength(b.password);
  if (err) throw badRequest(err);
  if (await prisma.user.findUnique({ where: { email: b.email } })) throw badRequest("Ya existe un usuario con ese correo");
  const role = await prisma.role.findUnique({ where: { key: b.roleKey } });
  if (!role) throw badRequest("Rol inválido");
  const sensitive = (await prisma.category.findMany({ where: { sensitive: true } })).map((c) => c.id);
  const user = await prisma.user.create({ data: { name: b.name, email: b.email, roleId: role.id, passwordHash: await hashPassword(b.password) } });
  if (b.applyTemplate) await prisma.permissionGrant.createMany({ data: roleTemplate(role.key as RoleKey, sensitive).map((g) => ({ ...g, companyId: null, userId: user.id })) });
  await audit({ userId: p.id, action: "CREAR", entity: "Usuario", entityId: user.id, summary: `Creó el usuario ${b.email} con rol ${role.name}`, ip: ipOf(req) });
  return { id: user.id };
});
