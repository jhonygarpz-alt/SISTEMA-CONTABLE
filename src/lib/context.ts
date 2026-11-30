import "server-only";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { COMPANY_COOKIE } from "./constants";
import { visibleCompanyIds, type Principal } from "./permissions";

export async function visibleCompanies(p: Principal, opts: { includeInactive?: boolean } = {}) {
  const ids = visibleCompanyIds(p);
  return prisma.company.findMany({
    where: { ...(ids === "all" ? {} : { id: { in: ids } }), ...(opts.includeInactive ? {} : { status: "ACTIVA" }) },
    orderBy: { number: "asc" },
  });
}

/** Empresa activa: ?empresa= → cookie → primera visible */
export async function activeCompany(p: Principal, requested?: string | null) {
  const companies = await visibleCompanies(p);
  const jar = await cookies();
  const id = requested || jar.get(COMPANY_COOKIE)?.value;
  const company = companies.find((c) => c.id === id) ?? companies[0] ?? null;
  return { company, companies };
}

export type SP = Promise<Record<string, string | string[] | undefined>>;
export function sp(params: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v || undefined;
}
export function spInt(params: Record<string, string | string[] | undefined>, key: string): number | undefined {
  const v = sp(params, key);
  const n = v ? parseInt(v, 10) : NaN;
  return isNaN(n) ? undefined : n;
}

/** Alcance para vistas que admiten consolidado: "todas" o una empresa. */
export async function companyScope(p: Principal, requested?: string | null) {
  const jar = await cookies();
  const raw = requested ?? jar.get(COMPANY_COOKIE)?.value ?? null;
  const { company, companies } = await activeCompany(p, raw === "todas" ? null : raw);
  const all = raw === "todas" || (!raw && companies.length > 1);
  return { all, company: all ? null : company, companies, companyIds: all ? undefined : company ? [company.id] : [], value: all ? "todas" : company?.id ?? "" };
}
