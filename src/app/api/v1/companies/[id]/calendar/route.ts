import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { forbidden } from "@/lib/errors";
import { generateFiscalCalendar } from "@/lib/services/obligations";
import { audit } from "@/lib/audit";

/** Genera las obligaciones fiscales recurrentes del ejercicio para la empresa (idempotente) */
export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const { year, onlyUpcoming } = z.object({ year: z.number().int().min(2000).max(2100), onlyUpcoming: z.boolean().optional() }).parse(await readJson(req));
  if (!can(p, "create", { companyId: id, module: "FISCAL" }) && !can(p, "create", { companyId: id, module: "LEGAL" })) throw forbidden();
  const created = await generateFiscalCalendar(id, year, { onlyUpcoming });
  await audit({ userId: p.id, action: "CREAR", entity: "Obligación", companyId: id, summary: `Generó ${created} obligaciones del calendario fiscal ${year}`, ip: ipOf(req) });
  return { created };
});
