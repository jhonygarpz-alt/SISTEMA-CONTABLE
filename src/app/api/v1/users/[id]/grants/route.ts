import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roleTemplate, systemPerms } from "@/lib/permissions";
import { forbidden, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import type { RoleKey } from "@/lib/constants";

const grant = z.object({
  companyId: z.string().nullable(),
  module: z.enum(["CONTABLE", "FISCAL", "LEGAL", "AUDITORIA"]).nullable(),
  categoryId: z.string().nullable(),
  canView: z.boolean(),
  canCreate: z.boolean(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
  canDownload: z.boolean(),
  canValidate: z.boolean(),
  canAuthorize: z.boolean(),
  canExport: z.boolean(),
});

export const GET = handler(async (_req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  if (!systemPerms.manageUsers(p)) throw forbidden();
  const { id } = await params;
  return prisma.permissionGrant.findMany({ where: { userId: id }, orderBy: { createdAt: "asc" } });
});

/** PUT reemplaza todas las concesiones. Body: { grants: [...] } o { template: true } */
export const PUT = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  if (!systemPerms.manageUsers(p)) throw forbidden();
  const { id } = await params;
  const user = await prisma.user.findUnique({ where: { id }, include: { role: true } });
  if (!user) throw notFound();
  const body = z.object({ grants: z.array(grant).max(500).optional(), template: z.boolean().optional() }).parse(await readJson(req));
  let grants = body.grants ?? [];
  if (body.template) {
    const sensitive = (await prisma.category.findMany({ where: { sensitive: true } })).map((c) => c.id);
    grants = roleTemplate(user.role.key as RoleKey, sensitive).map((g) => ({ ...g, companyId: g.companyId ?? null }));
  }
  // Coherencia: el módulo de una concesión por categoría se deriva de la categoría
  const cats = await prisma.category.findMany();
  grants = grants.map((g) => (g.categoryId ? { ...g, module: cats.find((c) => c.id === g.categoryId)?.module ?? g.module } : g));
  await prisma.$transaction([prisma.permissionGrant.deleteMany({ where: { userId: id } }), prisma.permissionGrant.createMany({ data: grants.map((g) => ({ ...g, userId: id })) })]);
  await audit({ userId: p.id, action: "PERMISOS", entity: "Usuario", entityId: id, summary: `Actualizó permisos de ${user.email} (${grants.length} concesiones${body.template ? ", plantilla del rol" : ""})`, details: grants as never, ip: ipOf(req) });
  return { ok: true, count: grants.length };
});
