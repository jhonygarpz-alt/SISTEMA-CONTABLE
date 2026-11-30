import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { transitionDocument } from "@/lib/services/documents";

const schema = z.object({ action: z.enum(["submit", "validate", "reject"]), comment: z.string().max(2000).optional() });

export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = schema.parse(await readJson(req));
  await transitionDocument(p, id, b.action, b.comment, ipOf(req));
  return { ok: true };
});
