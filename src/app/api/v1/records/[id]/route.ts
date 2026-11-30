import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { deleteRecord, updateRecord } from "@/lib/services/records";
import { recordSchema } from "@/lib/validation";

export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = recordSchema.partial().parse(await readJson(req));
  return updateRecord(p, id, b, ipOf(req));
});

export const DELETE = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  await deleteRecord(p, id, ipOf(req));
  return { ok: true };
});
