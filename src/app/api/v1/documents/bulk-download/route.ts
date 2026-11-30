import JSZip from "jszip";
import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { readVersionFile } from "@/lib/services/documents";
import { audit } from "@/lib/audit";
import { badRequest } from "@/lib/errors";
import { MONTHS } from "@/lib/constants";

const schema = z.object({ ids: z.array(z.string()).min(1).max(200) });

/** Descarga múltiple en ZIP respetando la jerarquía Empresa/Ejercicio/Módulo/Categoría/Periodo */
export const POST = handler(async (req) => {
  const p = await requireApi();
  const { ids } = schema.parse(await readJson(req));
  const zip = new JSZip();
  let n = 0;
  for (const id of ids) {
    try {
      const { doc, version, data } = await readVersionFile(p, id, undefined, null, false);
      const period = doc.month ? `${String(doc.month).padStart(2, "0")}-${MONTHS[doc.month - 1]}` : "Anual";
      zip.file(`${doc.company.shortName}/${doc.fiscalYear}/${doc.category.module}/${doc.category.name}/${period}/${version.fileName}`, data);
      n++;
    } catch {
      /* se omiten documentos sin permiso */
    }
  }
  if (!n) throw badRequest("No tiene permiso de descarga sobre los documentos seleccionados");
  await audit({ userId: p.id, action: "DESCARGAR", entity: "Documento", summary: `Descarga múltiple de ${n} documento(s)`, ip: ipOf(req) });
  const buf = await zip.generateAsync({ type: "arraybuffer" });
  return new Response(buf, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="documentos-${new Date().toISOString().slice(0, 10)}.zip"`, "Cache-Control": "no-store" } });
});
