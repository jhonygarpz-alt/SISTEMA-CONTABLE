import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { restore } from "@/lib/services/documents";

export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  await restore(p, id, ipOf(req));
  return { ok: true };
});
