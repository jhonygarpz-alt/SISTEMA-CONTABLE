import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { deleteObligation, updateObligation } from "@/lib/services/obligations";

const schema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  dueDate: z.string().optional(),
  responsibleId: z.string().nullable().optional(),
  alertDays: z.array(z.number().int().min(0).max(365)).optional(),
  amountDeclared: z.number().nullable().optional(),
  amountPaid: z.number().nullable().optional(),
  status: z.enum(["PENDIENTE", "CUMPLIDA", "CANCELADA"]).optional(),
  presentedAt: z.string().nullable().optional(),
  acuseDocumentId: z.string().nullable().optional(),
  paymentDocumentId: z.string().nullable().optional(),
});

export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = schema.parse(await readJson(req));
  return updateObligation(
    p,
    id,
    {
      ...b,
      dueDate: b.dueDate ? new Date(`${b.dueDate.slice(0, 10)}T12:00:00`) : undefined,
      presentedAt: b.presentedAt === undefined ? undefined : b.presentedAt ? new Date(b.presentedAt) : null,
    },
    ipOf(req),
  );
});

export const DELETE = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  await deleteObligation(p, id, ipOf(req));
  return { ok: true };
});
