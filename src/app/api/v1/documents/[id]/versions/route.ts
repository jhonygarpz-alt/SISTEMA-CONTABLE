import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { addVersion } from "@/lib/services/documents";
import { badRequest } from "@/lib/errors";

/** POST multipart: file + comment → nueva versión (el documento regresa a borrador) */
export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) throw badRequest("Seleccione un archivo");
  const comment = (form.get("comment") as string) || undefined;
  await addVersion(p, id, file, comment, ipOf(req));
  return { ok: true };
});
