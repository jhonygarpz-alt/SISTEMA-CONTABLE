import type { ModuleKey } from "@prisma/client";
import type { Category, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { can, scopeWhere, type Principal } from "../permissions";
import { badRequest, forbidden, notFound } from "../errors";
import { storage } from "../storage";
import { randomToken, sha256 } from "../crypto";
import { ALLOWED_EXT, ALLOWED_MIME, type Action } from "../constants";
import { fileExt, safeFileName } from "../utils";
import { audit } from "../audit";
import { getSettings } from "../settings";
import { notifyReviewers, notifyUser } from "./alerts";
import { periodLabel } from "../format";
import { readCsf, type CsfData } from "../csf";
import type { Prisma as P } from "@prisma/client";

export function scopeOf(doc: { companyId: string; categoryId: string; category: Category }) {
  return { companyId: doc.companyId, module: doc.category.module, categoryId: doc.categoryId, sensitive: doc.category.sensitive };
}

export async function assertCan(p: Principal, action: Action, scope: ReturnType<typeof scopeOf>) {
  if (!can(p, action, scope)) throw forbidden();
}

export async function loadDocument(id: string, opts: { includeDeleted?: boolean } = {}) {
  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      category: true,
      company: true,
      responsible: { select: { id: true, name: true } },
      uploadedBy: { select: { id: true, name: true } },
      reviewedBy: { select: { id: true, name: true } },
      versions: { orderBy: { version: "desc" }, include: { uploadedBy: { select: { name: true } } } },
    },
  });
  if (!doc || (doc.deletedAt && !opts.includeDeleted)) throw notFound("Documento no encontrado");
  return doc;
}

export async function validateFile(file: File) {
  const settings = await getSettings();
  const ext = fileExt(file.name);
  if (!ALLOWED_EXT.includes(ext)) throw badRequest(`Tipo de archivo no permitido (.${ext}). Permitidos: PDF, Excel, XML, Word, JPG y PNG`);
  if (file.size > settings.maxUploadMb * 1024 * 1024) throw badRequest(`El archivo ${file.name} excede ${settings.maxUploadMb} MB`);
  if (file.size === 0) throw badRequest(`El archivo ${file.name} está vacío`);
  const buf = Buffer.from(await file.arrayBuffer());
  // Verificación básica de firma (magic bytes) para evitar archivos disfrazados
  const sig = buf.subarray(0, 4).toString("hex");
  const okSig =
    (ext === "pdf" && buf.subarray(0, 4).toString() === "%PDF") ||
    (["xlsx", "docx"].includes(ext) && sig === "504b0304") ||
    (["xls", "doc"].includes(ext) && sig === "d0cf11e0") ||
    (["jpg", "jpeg"].includes(ext) && sig.startsWith("ffd8ff")) ||
    (ext === "png" && sig === "89504e47") ||
    (["xml", "csv"].includes(ext) && !buf.subarray(0, 512).includes(0));
  if (!okSig) throw badRequest(`El contenido de ${file.name} no corresponde a su extensión`);
  return { buf, ext, mimeType: ALLOWED_MIME[ext] };
}

async function storeVersion(documentId: string, companyId: string, version: number, file: File, userId: string, comment?: string, tx: Prisma.TransactionClient = prisma) {
  const { buf, mimeType } = await validateFile(file);
  const key = `${companyId}/${documentId}/v${version}-${randomToken(6)}-${safeFileName(file.name)}`;
  await storage().put(key, buf, mimeType);
  return tx.documentVersion.create({
    data: { documentId, version, storageKey: key, fileName: safeFileName(file.name), mimeType, size: buf.length, sha256: sha256(buf), uploadedById: userId, comment },
  });
}

export type NewDocInput = {
  companyId: string;
  categoryId: string;
  fiscalYear: number;
  month: number | null;
  title?: string;
  description?: string;
  responsibleId?: string | null;
  observations?: string;
  issuedAt?: Date | null;
  expiresAt?: Date | null;
  submit?: boolean;
};

/** Carga múltiple: crea un documento por archivo */
export async function createDocuments(p: Principal, input: NewDocInput, files: File[], ip?: string | null) {
  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  const company = await prisma.company.findUnique({ where: { id: input.companyId } });
  if (!category || !company) throw notFound("Empresa o categoría no encontrada");
  if (company.status !== "ACTIVA") throw badRequest("La empresa está desactivada");
  const scope = { companyId: company.id, module: category.module, categoryId: category.id, sensitive: category.sensitive };
  await assertCan(p, "create", scope);
  if (!files.length) throw badRequest("Seleccione al menos un archivo");
  if (category.periodicity === "MENSUAL" && !input.month) throw badRequest("Seleccione el mes del periodo");
  const settings = await getSettings();
  // Constancias de situación fiscal: lectura automática y verificación de RFC
  const csfByFile = new Map<File, CsfData | null>();
  for (const f of files) {
    const { buf, ext } = await validateFile(f);
    if (category.code === "constancias-situacion-fiscal" && ext === "pdf") {
      const csf = await readCsf(buf);
      if (csf && company.rfc && csf.rfc !== company.rfc.toUpperCase())
        throw badRequest(`La constancia "${f.name}" corresponde al RFC ${csf.rfc} (${csf.razonSocial ?? ""}), pero ${company.name} tiene registrado el RFC ${company.rfc}. Verifique la empresa seleccionada.`);
      if (csf) {
        const other = await prisma.company.findFirst({ where: { rfc: csf.rfc, NOT: { id: company.id } } });
        if (other) throw badRequest(`La constancia "${f.name}" (RFC ${csf.rfc}) pertenece a ${other.name}, no a ${company.name}.`);
      }
      csfByFile.set(f, csf);
    }
  }

  const created = [];
  for (const file of files) {
    const csf = csfByFile.get(file) ?? null;
    const csfIssued = csf?.fechaEmision ? new Date(`${csf.fechaEmision}T12:00:00`) : null;
    const title = csf ? `Constancia de situación fiscal – ${csf.rfc} – ${csf.fechaEmision ?? ""}` : files.length === 1 && input.title ? input.title : file.name.replace(/\.[^.]+$/, "");
    const doc = await prisma.document.create({
      data: {
        companyId: company.id,
        categoryId: category.id,
        fiscalYear: csfIssued ? csfIssued.getFullYear() : input.fiscalYear,
        month: csfIssued ? csfIssued.getMonth() + 1 : input.month,
        title,
        description: input.description,
        responsibleId: input.responsibleId || null,
        observations: input.observations,
        issuedAt: input.issuedAt ?? csfIssued,
        expiresAt: input.expiresAt ?? (csfIssued ? new Date(csfIssued.getTime() + settings.csfValidityDays * 86400000) : null),
        metadata: csf ? ({ type: "CSF", csf } as unknown as P.InputJsonValue) : undefined,
        uploadedById: p.id,
        status: input.submit ? "EN_REVISION" : "BORRADOR",
      },
    });
    await storeVersion(doc.id, company.id, 1, file, p.id, "Carga inicial");
    created.push(doc);
    await audit({ userId: p.id, action: "CARGAR", entity: "Documento", entityId: doc.id, companyId: company.id, summary: `Cargó "${title}" en ${category.name} (${periodLabel(doc.fiscalYear, doc.month)})${csf ? ` · constancia leída automáticamente (RFC ${csf.rfc})` : ""}`, ip });
    if (input.submit)
      await notifyReviewers(scope, { title: `Documento por validar: ${title}`, message: `${company.shortName} · ${category.name} · ${periodLabel(input.fiscalYear, input.month)}`, link: `/documentos/${doc.id}`, dedupeKey: `rev:doc:${doc.id}:1` }, p.id);
    if (input.responsibleId && input.responsibleId !== p.id)
      await notifyUser(input.responsibleId, { kind: "ASIGNACION", severity: "info", title: `Se le asignó: ${title}`, message: `${company.shortName} · ${category.name}`, link: `/documentos/${doc.id}`, dedupeKey: `asg:doc:${doc.id}` });
  }
  return created;
}

export async function addVersion(p: Principal, id: string, file: File, comment: string | undefined, ip?: string | null) {
  const doc = await loadDocument(id);
  await assertCan(p, "edit", scopeOf(doc));
  const next = doc.currentVersion + 1;
  await storeVersion(doc.id, doc.companyId, next, file, p.id, comment);
  await prisma.document.update({ where: { id }, data: { currentVersion: next, status: "BORRADOR", reviewedAt: null, reviewedById: null, reviewComment: null } });
  await audit({ userId: p.id, action: "NUEVA_VERSION", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `Nueva versión v${next} de "${doc.title}"`, ip });
}

export async function updateDocument(p: Principal, id: string, data: Partial<Pick<NewDocInput, "title" | "description" | "responsibleId" | "observations" | "issuedAt" | "expiresAt" | "month" | "fiscalYear">>, ip?: string | null) {
  const doc = await loadDocument(id);
  await assertCan(p, "edit", scopeOf(doc));
  if (doc.status === "VALIDADO" && !can(p, "authorize", scopeOf(doc))) throw forbidden("Un documento validado sólo puede modificarse con permiso de autorización");
  const updated = await prisma.document.update({ where: { id }, data });
  await audit({ userId: p.id, action: "EDITAR", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `Editó datos de "${doc.title}"`, details: JSON.parse(JSON.stringify(data)), ip });
  if (data.responsibleId && data.responsibleId !== doc.responsibleId)
    await notifyUser(data.responsibleId, { kind: "ASIGNACION", severity: "info", title: `Se le asignó: ${doc.title}`, message: `${doc.company.shortName} · ${doc.category.name}`, link: `/documentos/${id}`, dedupeKey: `asg:doc:${id}:${Date.now()}` });
  return updated;
}

/** Flujo de trabajo: enviar a revisión → validar / rechazar */
export async function transitionDocument(p: Principal, id: string, action: "submit" | "validate" | "reject", comment: string | undefined, ip?: string | null) {
  const doc = await loadDocument(id);
  const scope = scopeOf(doc);
  const settings = await getSettings();
  if (action === "submit") {
    await assertCan(p, "edit", scope);
    if (!["BORRADOR", "RECHAZADO"].includes(doc.status)) throw badRequest("Sólo se pueden enviar a revisión documentos en borrador o rechazados");
    await prisma.document.update({ where: { id }, data: { status: "EN_REVISION", reviewComment: null } });
    await audit({ userId: p.id, action: "ENVIAR_REVISION", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `Envió a revisión "${doc.title}"`, ip });
    await notifyReviewers(scope, { title: `Documento por validar: ${doc.title}`, message: `${doc.company.shortName} · ${doc.category.name} · ${periodLabel(doc.fiscalYear, doc.month)}`, link: `/documentos/${id}`, dedupeKey: `rev:doc:${id}:${doc.currentVersion}:${Date.now()}` }, p.id);
    return;
  }
  await assertCan(p, "validate", scope);
  if (doc.status !== "EN_REVISION") throw badRequest("El documento no está en revisión");
  if (settings.segregationOfDuties && p.roleKey !== "SUPERADMIN" && doc.versions[0]?.uploadedById === p.id)
    throw forbidden("Segregación de funciones: no puede validar un documento que usted cargó");
  if (action === "reject" && !comment?.trim()) throw badRequest("Indique el motivo del rechazo");
  const status = action === "validate" ? "VALIDADO" : "RECHAZADO";
  await prisma.document.update({ where: { id }, data: { status, reviewedById: p.id, reviewedAt: new Date(), reviewComment: comment || null } });
  await audit({ userId: p.id, action: action === "validate" ? "VALIDAR" : "RECHAZAR", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `${action === "validate" ? "Validó" : "Rechazó"} "${doc.title}"${comment ? `: ${comment}` : ""}`, ip });
  const target = doc.responsibleId || doc.uploadedById;
  await notifyUser(target, {
    kind: action === "validate" ? "VALIDACION" : "RECHAZO",
    severity: action === "validate" ? "success" : "danger",
    title: action === "validate" ? `Validado: ${doc.title}` : `Rechazado – requiere corrección: ${doc.title}`,
    message: comment || `${doc.company.shortName} · ${doc.category.name}`,
    link: `/documentos/${id}`,
    dedupeKey: `res:doc:${id}:${Date.now()}`,
  });
}

export async function softDelete(p: Principal, id: string, ip?: string | null) {
  const doc = await loadDocument(id);
  await assertCan(p, "delete", scopeOf(doc));
  await prisma.document.update({ where: { id }, data: { deletedAt: new Date(), deletedById: p.id } });
  await audit({ userId: p.id, action: "ELIMINAR", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `Envió a papelera "${doc.title}"`, ip });
}

export async function restore(p: Principal, id: string, ip?: string | null) {
  const doc = await loadDocument(id, { includeDeleted: true });
  await assertCan(p, "delete", scopeOf(doc));
  await prisma.document.update({ where: { id }, data: { deletedAt: null, deletedById: null } });
  await audit({ userId: p.id, action: "RESTAURAR", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `Restauró "${doc.title}" desde papelera`, ip });
}

export async function purge(p: Principal, id: string, ip?: string | null) {
  const doc = await loadDocument(id, { includeDeleted: true });
  if (!doc.deletedAt) throw badRequest("Sólo se pueden eliminar definitivamente documentos en papelera");
  await assertCan(p, "authorize", scopeOf(doc));
  for (const v of doc.versions) {
    const shared = await prisma.documentVersion.count({ where: { storageKey: v.storageKey, NOT: { id: v.id } } });
    if (!shared) await storage().remove(v.storageKey).catch(() => undefined);
  }
  await prisma.document.delete({ where: { id } });
  await audit({ userId: p.id, action: "PURGAR", entity: "Documento", entityId: id, companyId: doc.companyId, summary: `Eliminó definitivamente "${doc.title}"`, ip });
}

export async function readVersionFile(p: Principal, docId: string, version?: number, ip?: string | null, logAction = true) {
  const doc = await loadDocument(docId, { includeDeleted: true });
  await assertCan(p, "view", scopeOf(doc));
  await assertCan(p, "download", scopeOf(doc));
  const v = version ? doc.versions.find((x) => x.version === version) : doc.versions[0];
  if (!v) throw notFound("Versión no encontrada");
  const data = await storage().get(v.storageKey);
  if (logAction) await audit({ userId: p.id, action: "DESCARGAR", entity: "Documento", entityId: doc.id, companyId: doc.companyId, summary: `Descargó "${v.fileName}" (v${v.version})`, ip });
  return { doc, version: v, data };
}

// ---------------------------------------------------------------------------
// Búsqueda / listado con filtros avanzados
// ---------------------------------------------------------------------------
export type DocFilters = {
  q?: string;
  companyId?: string;
  module?: ModuleKey;
  categoryId?: string;
  year?: number;
  month?: number | "anual";
  status?: string;
  from?: string;
  to?: string;
  ext?: string;
  trash?: boolean;
  responsibleId?: string;
  page?: number;
  pageSize?: number;
};

export function docWhere(p: Principal, f: DocFilters): Prisma.DocumentWhereInput {
  const and: Prisma.DocumentWhereInput[] = [scopeWhere(p, "view") as Prisma.DocumentWhereInput];
  and.push(f.trash ? { deletedAt: { not: null } } : { deletedAt: null });
  if (f.companyId) and.push({ companyId: f.companyId });
  if (f.module) and.push({ category: { module: f.module } });
  if (f.categoryId) and.push({ categoryId: f.categoryId });
  if (f.year) and.push({ fiscalYear: f.year });
  if (f.month === "anual") and.push({ month: null });
  else if (f.month) and.push({ month: f.month });
  if (f.status) and.push({ status: f.status as never });
  if (f.responsibleId) and.push({ responsibleId: f.responsibleId });
  if (f.from) and.push({ createdAt: { gte: new Date(f.from) } });
  if (f.to) and.push({ createdAt: { lte: new Date(`${f.to}T23:59:59`) } });
  if (f.ext) and.push({ versions: { some: { fileName: { endsWith: `.${f.ext}`, mode: "insensitive" } } } });
  if (f.q?.trim()) {
    const q = f.q.trim();
    and.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { observations: { contains: q, mode: "insensitive" } },
        { company: { name: { contains: q, mode: "insensitive" } } },
        { category: { name: { contains: q, mode: "insensitive" } } },
        { versions: { some: { fileName: { contains: q, mode: "insensitive" } } } },
      ],
    });
  }
  return { AND: and };
}

export async function listDocuments(p: Principal, f: DocFilters) {
  const pageSize = Math.min(f.pageSize || 25, 100);
  const page = Math.max(f.page || 1, 1);
  const where = docWhere(p, f);
  const [total, items] = await Promise.all([
    prisma.document.count({ where }),
    prisma.document.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        company: { select: { id: true, shortName: true } },
        category: { select: { id: true, name: true, module: true, code: true, sensitive: true } },
        responsible: { select: { name: true } },
        uploadedBy: { select: { name: true } },
        versions: { orderBy: { version: "desc" }, take: 1, select: { fileName: true, mimeType: true, size: true, version: true } },
      },
    }),
  ]);
  return { total, page, pageSize, items };
}
