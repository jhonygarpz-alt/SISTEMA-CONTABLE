import type { ModuleKey } from "@prisma/client";
import "server-only";
import { prisma } from "./db";
import { can, type Principal } from "./permissions";
import type { DocRow } from "@/components/documents/document-table";
import { visibleCompanies } from "./context";

type DocItem = {
  id: string;
  title: string;
  companyId: string;
  categoryId: string;
  fiscalYear: number;
  month: number | null;
  status: string;
  updatedAt: Date;
  expiresAt: Date | null;
  isDemo: boolean;
  deletedAt: Date | null;
  currentVersion: number;
  company: { shortName: string };
  category: { name: string; module: ModuleKey; sensitive?: boolean };
  responsible?: { name: string } | null;
  uploadedBy?: { name: string } | null;
  versions?: { fileName: string; mimeType: string; size: number; version: number }[];
};

export function toDocRows(p: Principal, items: DocItem[], sensitiveIds: string[] = []): DocRow[] {
  return items.map((d) => {
    const scope = { companyId: d.companyId, module: d.category.module, categoryId: d.categoryId, sensitive: d.category.sensitive ?? sensitiveIds.includes(d.categoryId) };
    return {
      id: d.id,
      title: d.title,
      company: d.company.shortName,
      category: d.category.name,
      module: d.category.module,
      fiscalYear: d.fiscalYear,
      month: d.month,
      status: d.status,
      fileName: d.versions?.[0]?.fileName,
      mimeType: d.versions?.[0]?.mimeType,
      size: d.versions?.[0]?.size,
      version: d.currentVersion,
      responsible: d.responsible?.name ?? null,
      uploadedBy: d.uploadedBy?.name,
      updatedAt: d.updatedAt.toISOString(),
      expiresAt: d.expiresAt?.toISOString() ?? null,
      isDemo: d.isDemo,
      deleted: !!d.deletedAt,
      perms: { edit: can(p, "edit", scope), validate: can(p, "validate", scope), delete: can(p, "delete", scope), download: can(p, "download", scope), authorize: can(p, "authorize", scope) },
    };
  });
}

/** Opciones para formularios de carga: empresas donde puede crear, categorías permitidas y usuarios activos */
export async function uploadOptions(p: Principal) {
  const [companies, categories, users] = await Promise.all([
    visibleCompanies(p),
    prisma.category.findMany({ orderBy: { order: "asc" } }),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    companies: companies.filter((c) => can(p, "create", { companyId: c.id })).map((c) => ({ id: c.id, name: c.name })),
    categories: categories.filter((c) => can(p, "create", { module: c.module, categoryId: c.id, sensitive: c.sensitive })).map((c) => ({ id: c.id, name: c.name, module: c.module, periodicity: c.periodicity })),
    users,
  };
}

export const DOC_INCLUDE = {
  company: { select: { shortName: true } },
  category: { select: { name: true, module: true, sensitive: true } },
  responsible: { select: { name: true } },
  uploadedBy: { select: { name: true } },
  versions: { orderBy: { version: "desc" as const }, take: 1, select: { fileName: true, mimeType: true, size: true, version: true } },
};
