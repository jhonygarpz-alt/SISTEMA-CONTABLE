import type { ModuleKey } from "@prisma/client";
import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { forbidden, notFound } from "@/lib/errors";
import { buildReport, REPORTS } from "@/lib/services/reports";
import { renderPdf, renderXlsx } from "@/lib/services/report-render";
import { audit } from "@/lib/audit";

/** GET /api/v1/reports/{tipo}?format=pdf|xlsx|json&companyId=&year=&month=&module= */
export const GET = handler(async (req, { params }: RouteCtx<{ type: string }>) => {
  const p = await requireApi();
  const { type } = await params;
  const def = REPORTS.find((r) => r.key === type);
  if (!def) throw notFound("Reporte no encontrado");
  const s = new URL(req.url).searchParams;
  const companyId = s.get("companyId") || undefined;
  if (!can(p, "export", companyId ? { companyId } : {})) throw forbidden("No cuenta con permiso de exportación");
  const format = s.get("format") ?? "pdf";
  const data = await buildReport(p, type, {
    companyId,
    year: Number(s.get("year")) || new Date().getFullYear(),
    month: s.get("month") ? Number(s.get("month")) : undefined,
    module: (s.get("module") as ModuleKey) || undefined,
  });
  if (format === "json") return data;
  await audit({ userId: p.id, action: "EXPORTAR", entity: "Reporte", companyId: companyId ?? null, summary: `Exportó "${def.title}" en ${format.toUpperCase()}`, ip: ipOf(req) });
  const file = `${type}-${new Date().toISOString().slice(0, 10)}`;
  if (format === "xlsx") {
    const buf = await renderXlsx(data, p.name);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${file}.xlsx"`, "Cache-Control": "no-store" } });
  }
  const buf = await renderPdf(data, p.name);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${s.get("inline") === "1" ? "inline" : "attachment"}; filename="${file}.pdf"`, "Cache-Control": "no-store" } });
});
