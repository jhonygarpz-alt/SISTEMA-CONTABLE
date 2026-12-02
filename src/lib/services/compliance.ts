import type { Category, ModuleKey } from "@prisma/client";
import { prisma } from "../db";
import { can, visibleCompanyIds, type Principal } from "../permissions";
import { aggregateLight, evaluateCategory, pct, type CategoryResult, type Light } from "../compliance-core";
import { CATEGORY_DEFS } from "../constants";
import { getSettings } from "../settings";

export type ModuleAgg = { required: number; fulfilled: number; pct: number | null; light: Light };
export type CompanyCompliance = {
  id: string;
  number: number;
  name: string;
  shortName: string;
  status: string;
  logoUpdatedAt: string | null;
  required: number;
  fulfilled: number;
  pct: number | null;
  light: Light;
  byModule: Record<ModuleKey, ModuleAgg>;
  categories: Record<string, CategoryResult & { applies: boolean }>;
};

const emptyAgg = (): ModuleAgg => ({ required: 0, fulfilled: 0, pct: null, light: "GRIS" });

export async function getCategories() {
  return prisma.category.findMany({ orderBy: [{ module: "asc" }, { order: "asc" }] });
}

export function defaultDueDayOf(code: string) {
  return CATEGORY_DEFS.find((c) => c.code === code)?.defaultDueDay;
}

export function annualDueMonth(code: string) {
  return CATEGORY_DEFS.find((c) => c.code === code)?.annualDueMonth;
}

export async function computeCompliance(
  p: Principal,
  opts: { year: number; month?: number | null; module?: ModuleKey | null; companyIds?: string[]; includeInactive?: boolean },
) {
  const settings = await getSettings();
  const visible = visibleCompanyIds(p);
  const companies = await prisma.company.findMany({
    where: {
      ...(opts.companyIds ? { id: { in: opts.companyIds } } : {}),
      ...(visible === "all" ? {} : { id: { in: visible } }),
      ...(opts.includeInactive ? {} : { status: "ACTIVA" }),
    },
    orderBy: { number: "asc" },
    include: { categories: true },
  });
  const categories = (await getCategories()).filter((c) => !opts.module || c.module === opts.module);
  const companyIds = companies.map((c) => c.id);
  const vigenciaIds = categories.filter((c) => c.periodicity === "VIGENCIA").map((c) => c.id);

  const docs = await prisma.document.findMany({
    where: {
      companyId: { in: companyIds },
      categoryId: { in: categories.map((c) => c.id) },
      deletedAt: null,
      OR: [{ fiscalYear: opts.year }, { categoryId: { in: vigenciaIds } }],
    },
    select: { companyId: true, categoryId: true, fiscalYear: true, month: true, status: true, expiresAt: true },
  });
  const docIndex = new Map<string, typeof docs>();
  for (const d of docs) {
    const k = `${d.companyId}|${d.categoryId}`;
    if (!docIndex.has(k)) docIndex.set(k, []);
    docIndex.get(k)!.push(d);
  }

  const results: CompanyCompliance[] = companies.map((co) => {
    const byModule = { CONTABLE: emptyAgg(), FISCAL: emptyAgg(), LEGAL: emptyAgg(), AUDITORIA: emptyAgg() } as Record<ModuleKey, ModuleAgg>;
    const lightsByModule: Record<string, Light[]> = { CONTABLE: [], FISCAL: [], LEGAL: [], AUDITORIA: [] };
    const cats: CompanyCompliance["categories"] = {};
    for (const cat of categories) {
      if (!can(p, "view", { companyId: co.id, module: cat.module, categoryId: cat.id, sensitive: cat.sensitive })) continue;
      const cc = co.categories.find((x) => x.categoryId === cat.id);
      const applies = cc?.applies ?? true;
      const r = evaluateCategory(docIndex.get(`${co.id}|${cat.id}`) || [], {
        periodicity: cat.periodicity,
        year: opts.year,
        months: opts.month ? [opts.month] : undefined,
        dueDay: cc?.dueDay ?? defaultDueDayOf(cat.code) ?? settings.defaultDueDay,
        annualDueMonth: annualDueMonth(cat.code),
        warnDays: settings.warnDays,
        expiringDays: settings.expiringDays,
      });
      cats[cat.id] = { ...r, applies };
      if (!applies) continue;
      const agg = byModule[cat.module];
      agg.required += r.required;
      agg.fulfilled += r.fulfilled;
      lightsByModule[cat.module].push(r.light);
    }
    let required = 0;
    let fulfilled = 0;
    for (const m of Object.keys(byModule) as ModuleKey[]) {
      const a = byModule[m];
      a.pct = pct(a.fulfilled, a.required);
      a.light = aggregateLight(a.pct, lightsByModule[m].includes("ROJO") && (a.pct ?? 0) < 95);
      required += a.required;
      fulfilled += a.fulfilled;
    }
    const allLights = Object.values(lightsByModule).flat();
    return {
      id: co.id,
      number: co.number,
      name: co.name,
      shortName: co.shortName,
      status: co.status,
      logoUpdatedAt: co.logoUpdatedAt?.toISOString() ?? null,
      required,
      fulfilled,
      pct: pct(fulfilled, required),
      light: aggregateLight(pct(fulfilled, required), allLights.includes("ROJO") && (pct(fulfilled, required) ?? 0) < 95),
      byModule,
      categories: cats,
    };
  });

  const consolidated = { CONTABLE: emptyAgg(), FISCAL: emptyAgg(), LEGAL: emptyAgg(), AUDITORIA: emptyAgg() } as Record<ModuleKey, ModuleAgg>;
  for (const r of results)
    for (const m of Object.keys(consolidated) as ModuleKey[]) {
      consolidated[m].required += r.byModule[m].required;
      consolidated[m].fulfilled += r.byModule[m].fulfilled;
    }
  for (const m of Object.keys(consolidated) as ModuleKey[]) {
    consolidated[m].pct = pct(consolidated[m].fulfilled, consolidated[m].required);
    consolidated[m].light = aggregateLight(consolidated[m].pct);
  }
  const totalReq = results.reduce((s, r) => s + r.required, 0);
  const totalFul = results.reduce((s, r) => s + r.fulfilled, 0);

  return { companies: results, categories: categories as Category[], byModule: consolidated, pct: pct(totalFul, totalReq), required: totalReq, fulfilled: totalFul };
}
