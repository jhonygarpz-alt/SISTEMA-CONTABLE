import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { forbidden, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";

const schema = z.object({
  categoryId: z.string(),
  applies: z.boolean().optional(),
  responsibleId: z.string().nullable().optional(),
  dueDay: z.number().int().min(1).max(31).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

/** Configuración de requisitos documentales por empresa y categoría (aplica / responsable / día límite) */
export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = schema.parse(await readJson(req));
  const cat = await prisma.category.findUnique({ where: { id: b.categoryId } });
  if (!cat) throw notFound();
  if (!can(p, "authorize", { companyId: id, module: cat.module, categoryId: cat.id, sensitive: cat.sensitive }) && p.roleKey !== "SUPERADMIN") throw forbidden("Se requiere permiso de Autorizar para configurar requisitos");
  const { categoryId, ...data } = b;
  const cc = await prisma.companyCategory.upsert({ where: { companyId_categoryId: { companyId: id, categoryId } }, create: { companyId: id, categoryId, ...data }, update: data });
  await audit({ userId: p.id, action: "CONFIGURACION", entity: "Carpeta", entityId: cc.id, companyId: id, summary: `Configuró la categoría ${cat.name}`, details: JSON.parse(JSON.stringify(data)), ip: ipOf(req) });
  return cc;
});
