import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { assertCan, loadDocument, purge, scopeOf, softDelete, updateDocument } from "@/lib/services/documents";

export const GET = handler(async (_req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const doc = await loadDocument(id, { includeDeleted: true });
  await assertCan(p, "view", scopeOf(doc));
  return doc;
});

const schema = z.object({
  title: z.string().min(2).max(200).optional(),
  description: z.string().max(2000).nullable().optional(),
  responsibleId: z.string().nullable().optional(),
  observations: z.string().max(4000).nullable().optional(),
  issuedAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
  fiscalYear: z.number().int().min(2000).max(2100).optional(),
  month: z.number().int().min(1).max(12).nullable().optional(),
});

export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = schema.parse(await readJson(req));
  const toDate = (v?: string | null) => (v === undefined ? undefined : v ? new Date(v) : null);
  return updateDocument(p, id, { ...b, description: b.description ?? undefined, observations: b.observations ?? undefined, issuedAt: toDate(b.issuedAt), expiresAt: toDate(b.expiresAt) }, ipOf(req));
});

/** DELETE → papelera; DELETE ?permanent=1 → eliminación definitiva (requiere Autorizar) */
export const DELETE = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  if (new URL(req.url).searchParams.get("permanent") === "1") await purge(p, id, ipOf(req));
  else await softDelete(p, id, ipOf(req));
  return { ok: true };
});
