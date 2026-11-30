import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { createObligation, listObligations } from "@/lib/services/obligations";

export const GET = handler(async (req) => {
  const p = await requireApi();
  const s = new URL(req.url).searchParams;
  const from = s.get("from") ? new Date(s.get("from")!) : new Date(new Date().getFullYear(), 0, 1);
  const to = s.get("to") ? new Date(`${s.get("to")}T23:59:59`) : new Date(new Date().getFullYear(), 11, 31, 23, 59);
  return listObligations(p, { from, to, companyId: s.get("companyId") ?? undefined, type: s.get("type") ?? undefined, status: s.get("status") ?? undefined });
});

const schema = z.object({
  companyId: z.string().nullable(),
  categoryId: z.string().nullable().optional(),
  type: z.enum(["FISCAL", "CERTIFICADO", "ENTREGA_CONTABLE", "DECLARACION_MENSUAL", "DECLARACION_ANUAL", "RENOVACION", "REUNION", "LEGAL", "ACTIVIDAD", "AUDITORIA"]),
  title: z.string().trim().min(3, "Capture un título").max(200),
  description: z.string().max(2000).nullable().optional(),
  dueDate: z.string().min(8, "Fecha obligatoria"),
  responsibleId: z.string().nullable().optional(),
  alertDays: z.array(z.number().int().min(0).max(365)).optional(),
  amountDeclared: z.number().nullable().optional(),
  amountPaid: z.number().nullable().optional(),
});

export const POST = handler(async (req) => {
  const p = await requireApi();
  const b = schema.parse(await readJson(req));
  return createObligation(p, { ...b, dueDate: new Date(`${b.dueDate.slice(0, 10)}T12:00:00`) }, ipOf(req));
});
