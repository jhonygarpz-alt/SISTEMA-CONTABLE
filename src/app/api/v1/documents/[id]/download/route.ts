import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { readVersionFile } from "@/lib/services/documents";

/** GET ?v=N&inline=1 — descarga o vista previa (inline) con validación de permisos */
export const GET = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const s = new URL(req.url).searchParams;
  const inline = s.get("inline") === "1";
  const { version, data } = await readVersionFile(p, id, s.get("v") ? Number(s.get("v")) : undefined, ipOf(req), !inline);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": version.mimeType,
      "Content-Length": String(data.length),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(version.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(version.mimeType === "application/pdf" || version.mimeType.startsWith("image/") ? {} : { "Content-Security-Policy": "sandbox" }),
    },
  });
});
