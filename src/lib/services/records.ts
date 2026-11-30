import { prisma } from "../db";
import { can, scopeWhere, type Principal } from "../permissions";
import { badRequest, forbidden, notFound } from "../errors";
import { audit } from "../audit";
import { getSettings } from "../settings";
import { notifyReviewers, notifyUser } from "./alerts";
import { periodLabel } from "../format";
import type { Prisma } from "@prisma/client";

async function load(id: string) {
  const r = await prisma.record.findUnique({ where: { id }, include: { category: true, company: true } });
  if (!r || r.deletedAt) throw notFound("Registro no encontrado");
  return r;
}
const scopeOf = (r: Awaited<ReturnType<typeof load>>) => ({ companyId: r.companyId, module: r.category.module, categoryId: r.categoryId, sensitive: r.category.sensitive });

export type RecordInput = {
  companyId: string;
  categoryId: string;
  fiscalYear: number;
  month: number;
  concept: string;
  reference?: string | null;
  amount?: number | null;
  responsibleId?: string | null;
  observations?: string | null;
  submit?: boolean;
};

export async function createRecord(p: Principal, input: RecordInput, ip?: string | null) {
  const category = await prisma.category.findUnique({ where: { id: input.categoryId } });
  const company = await prisma.company.findUnique({ where: { id: input.companyId } });
  if (!category || !company) throw notFound("Empresa o categoría no encontrada");
  if (company.status !== "ACTIVA") throw badRequest("La empresa está desactivada");
  const scope = { companyId: company.id, module: category.module, categoryId: category.id, sensitive: category.sensitive };
  if (!can(p, "create", scope)) throw forbidden();
  if (!category.hasAmounts && input.amount != null) input.amount = null;
  const r = await prisma.record.create({
    data: {
      companyId: company.id,
      categoryId: category.id,
      fiscalYear: input.fiscalYear,
      month: input.month,
      concept: input.concept,
      reference: input.reference || null,
      amount: input.amount ?? null,
      responsibleId: input.responsibleId || null,
      observations: input.observations || null,
      createdById: p.id,
      status: input.submit ? "EN_REVISION" : "BORRADOR",
    },
  });
  await audit({ userId: p.id, action: "CREAR", entity: "Registro", entityId: r.id, companyId: company.id, summary: `Registró "${input.concept}" en ${category.name} (${periodLabel(input.fiscalYear, input.month)})`, details: { amount: input.amount ?? null }, ip });
  if (input.submit)
    await notifyReviewers(scope, { title: `Registro por validar: ${input.concept}`, message: `${company.shortName} · ${category.name}`, link: `/validaciones`, dedupeKey: `rev:rec:${r.id}:${Date.now()}` }, p.id);
  return r;
}

export async function updateRecord(p: Principal, id: string, data: Partial<RecordInput>, ip?: string | null) {
  const r = await load(id);
  if (!can(p, "edit", scopeOf(r))) throw forbidden();
  if (r.status === "VALIDADO" && !can(p, "authorize", scopeOf(r))) throw forbidden("Un registro validado sólo puede modificarse con permiso de autorización");
  const { submit: _s, companyId: _c, categoryId: _k, ...rest } = data;
  void _s; void _c; void _k;
  const upd: Prisma.RecordUpdateInput = { ...rest, amount: rest.amount ?? undefined, status: r.status === "VALIDADO" ? "VALIDADO" : "BORRADOR" } as Prisma.RecordUpdateInput;
  const res = await prisma.record.update({ where: { id }, data: upd });
  await audit({ userId: p.id, action: "EDITAR", entity: "Registro", entityId: id, companyId: r.companyId, summary: `Editó registro "${r.concept}"`, details: JSON.parse(JSON.stringify(rest)), ip });
  return res;
}

export async function transitionRecord(p: Principal, id: string, action: "submit" | "validate" | "reject", comment: string | undefined, ip?: string | null) {
  const r = await load(id);
  const scope = scopeOf(r);
  if (action === "submit") {
    if (!can(p, "edit", scope)) throw forbidden();
    if (!["BORRADOR", "RECHAZADO"].includes(r.status)) throw badRequest("Sólo se pueden enviar registros en borrador o rechazados");
    await prisma.record.update({ where: { id }, data: { status: "EN_REVISION", reviewComment: null } });
    await audit({ userId: p.id, action: "ENVIAR_REVISION", entity: "Registro", entityId: id, companyId: r.companyId, summary: `Envió a revisión registro "${r.concept}"`, ip });
    await notifyReviewers(scope, { title: `Registro por validar: ${r.concept}`, message: `${r.company.shortName} · ${r.category.name}`, link: `/validaciones`, dedupeKey: `rev:rec:${id}:${Date.now()}` }, p.id);
    return;
  }
  if (!can(p, "validate", scope)) throw forbidden();
  if (r.status !== "EN_REVISION") throw badRequest("El registro no está en revisión");
  const settings = await getSettings();
  if (settings.segregationOfDuties && p.roleKey !== "SUPERADMIN" && r.createdById === p.id) throw forbidden("Segregación de funciones: no puede validar un registro que usted capturó");
  if (action === "reject" && !comment?.trim()) throw badRequest("Indique el motivo del rechazo");
  await prisma.record.update({ where: { id }, data: { status: action === "validate" ? "VALIDADO" : "RECHAZADO", reviewedById: p.id, reviewedAt: new Date(), reviewComment: comment || null } });
  await audit({ userId: p.id, action: action === "validate" ? "VALIDAR" : "RECHAZAR", entity: "Registro", entityId: id, companyId: r.companyId, summary: `${action === "validate" ? "Validó" : "Rechazó"} registro "${r.concept}"${comment ? `: ${comment}` : ""}`, ip });
  await notifyUser(r.responsibleId || r.createdById, {
    kind: action === "validate" ? "VALIDACION" : "RECHAZO",
    severity: action === "validate" ? "success" : "danger",
    title: action === "validate" ? `Registro validado: ${r.concept}` : `Registro rechazado: ${r.concept}`,
    message: comment || `${r.company.shortName} · ${r.category.name}`,
    link: `/modulos/${r.category.module.toLowerCase()}/${r.category.code}?empresa=${r.companyId}&anio=${r.fiscalYear}&tab=registros`,
    dedupeKey: `res:rec:${id}:${Date.now()}`,
  });
}

export async function deleteRecord(p: Principal, id: string, ip?: string | null) {
  const r = await load(id);
  if (!can(p, "delete", scopeOf(r))) throw forbidden();
  await prisma.record.update({ where: { id }, data: { deletedAt: new Date() } });
  await audit({ userId: p.id, action: "ELIMINAR", entity: "Registro", entityId: id, companyId: r.companyId, summary: `Eliminó registro "${r.concept}"`, ip });
}

export async function listRecords(p: Principal, f: { companyId?: string; categoryId?: string; year?: number; month?: number; status?: string }) {
  return prisma.record.findMany({
    where: {
      AND: [scopeWhere(p, "view")],
      deletedAt: null,
      ...(f.companyId ? { companyId: f.companyId } : {}),
      ...(f.categoryId ? { categoryId: f.categoryId } : {}),
      ...(f.year ? { fiscalYear: f.year } : {}),
      ...(f.month ? { month: f.month } : {}),
      ...(f.status ? { status: f.status as never } : {}),
    },
    orderBy: [{ fiscalYear: "desc" }, { month: "desc" }, { createdAt: "desc" }],
    include: { responsible: { select: { name: true } }, createdBy: { select: { name: true } }, reviewedBy: { select: { name: true } }, category: { select: { name: true, hasAmounts: true } }, company: { select: { shortName: true } } },
    take: 500,
  });
}
