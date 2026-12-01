import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { badRequest, forbidden } from "@/lib/errors";
import { audit } from "@/lib/audit";

/** Define el orden (número) de las empresas en el catálogo. Body: { ids: [id en el orden deseado] } */
export const POST = handler(async (req) => {
  const p = await requireApi();
  if (!systemPerms.manageCompanies(p)) throw forbidden();
  const { ids } = z.object({ ids: z.array(z.string()).min(1) }).parse(await readJson(req));
  const all = await prisma.company.findMany({ select: { id: true } });
  if (ids.length !== all.length || new Set(ids).size !== ids.length || !all.every((c) => ids.includes(c.id))) throw badRequest("La lista debe incluir todas las empresas una sola vez");
  await prisma.$transaction([
    ...ids.map((id, i) => prisma.company.update({ where: { id }, data: { number: -(i + 1) } })),
    ...ids.map((id, i) => prisma.company.update({ where: { id }, data: { number: i + 1 } })),
  ]);
  await audit({ userId: p.id, action: "CONFIGURACION", entity: "Empresa", summary: "Actualizó el orden del catálogo de empresas", details: { ids }, ip: ipOf(req) });
  return { ok: true };
});
