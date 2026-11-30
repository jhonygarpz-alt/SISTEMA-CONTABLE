import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, systemPerms } from "@/lib/permissions";
import { forbidden, notFound } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { companySchema } from "@/lib/validation";

export const GET = handler(async (_req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  if (!can(p, "view", { companyId: id })) throw forbidden();
  const c = await prisma.company.findUnique({ where: { id } });
  if (!c) throw notFound();
  return c;
});

const patch = companySchema.partial().extend({ status: z.enum(["ACTIVA", "INACTIVA"]).optional() });

export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  if (!systemPerms.manageCompanies(p)) throw forbidden();
  const before = await prisma.company.findUnique({ where: { id } });
  if (!before) throw notFound();
  const b = patch.parse(await readJson(req));
  const c = await prisma.company.update({ where: { id }, data: b });
  const statusChange = b.status && b.status !== before.status;
  await audit({
    userId: p.id,
    action: "EDITAR",
    entity: "Empresa",
    entityId: id,
    companyId: id,
    summary: statusChange ? `${b.status === "INACTIVA" ? "Desactivó" : "Reactivó"} la empresa ${c.name}` : `Actualizó datos de ${c.name}`,
    details: JSON.parse(JSON.stringify(b)),
    ip: ipOf(req),
  });
  return c;
});
