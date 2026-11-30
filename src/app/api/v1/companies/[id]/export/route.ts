import JSZip from "jszip";
import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, scopeWhere } from "@/lib/permissions";
import { forbidden, notFound } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { audit } from "@/lib/audit";
import { MONTHS, STATUS_LABELS } from "@/lib/constants";
import type { Prisma } from "@prisma/client";

/** Exporta el expediente digital (ZIP con estructura Ejercicio/Módulo/Categoría/Periodo + índice CSV) */
export const GET = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  if (!can(p, "export", { companyId: id })) throw forbidden("No cuenta con permiso de exportación para esta empresa");
  const company = await prisma.company.findUnique({ where: { id } });
  if (!company) throw notFound();
  const year = new URL(req.url).searchParams.get("anio");
  const docs = await prisma.document.findMany({
    where: { AND: [scopeWhere(p, "download") as Prisma.DocumentWhereInput], companyId: id, deletedAt: null, ...(year ? { fiscalYear: Number(year) } : {}) },
    include: { category: true, versions: { orderBy: { version: "desc" }, take: 1 } },
    orderBy: [{ fiscalYear: "asc" }, { month: "asc" }],
  });
  const zip = new JSZip();
  const root = zip.folder(company.shortName.replace(/[^\w\- ]+/g, ""))!;
  const cache = new Map<string, Buffer>();
  const rows = [["Ejercicio", "Mes", "Módulo", "Categoría", "Título", "Estatus", "Versión", "Archivo", "SHA-256", "Vigencia"].join(",")];
  for (const d of docs) {
    const v = d.versions[0];
    if (!v) continue;
    if (!cache.has(v.storageKey)) cache.set(v.storageKey, await storage().get(v.storageKey).catch(() => Buffer.from("")));
    const period = d.month ? `${String(d.month).padStart(2, "0")}-${MONTHS[d.month - 1]}` : "Anual";
    const path = `${d.fiscalYear}/${d.category.module}/${d.category.name}/${period}/${d.id.slice(-6)}-${v.fileName}`;
    root.file(path, cache.get(v.storageKey)!);
    rows.push([d.fiscalYear, d.month ?? "", d.category.module, `"${d.category.name}"`, `"${d.title.replace(/"/g, "'")}"`, STATUS_LABELS[d.status], v.version, `"${path}"`, v.sha256, d.expiresAt?.toISOString().slice(0, 10) ?? ""].join(","));
  }
  root.file("indice.csv", "﻿" + rows.join("\n"));
  root.file("LEEME.txt", `Expediente digital – ${company.name}\nGenerado: ${new Date().toLocaleString("es-MX")}\nDocumentos: ${docs.length}\nOptima Dual Solutions – Sistema Contable, Fiscal y Legal\n`);
  await audit({ userId: p.id, action: "EXPORTAR", entity: "Empresa", entityId: id, companyId: id, summary: `Exportó expediente digital de ${company.name}${year ? ` (${year})` : ""} con ${docs.length} documentos`, ip: ipOf(req) });
  const buf = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
  return new Response(buf, { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="expediente-${company.shortName.replace(/[^\w]+/g, "_")}${year ? `-${year}` : ""}.zip"`, "Cache-Control": "no-store" } });
});
