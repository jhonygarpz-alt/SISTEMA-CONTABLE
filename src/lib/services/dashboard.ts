import type { ModuleKey, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { can, obligationScopeWhere, scopeWhere, type Principal } from "../permissions";
import { computeCompliance } from "./compliance";
import { getFinancials } from "./finance";

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function getDashboard(p: Principal, opts: { companyIds?: string[]; year: number; month?: number | null; module?: ModuleKey | null }) {
  const now = new Date();
  const docBase: Prisma.DocumentWhereInput = {
    AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput],
    deletedAt: null,
    company: { status: "ACTIVA" },
    ...(opts.companyIds ? { companyId: { in: opts.companyIds } } : {}),
    ...(opts.module ? { category: { module: opts.module } } : {}),
  };
  const periodFilter: Prisma.DocumentWhereInput = { fiscalYear: opts.year, ...(opts.month ? { month: opts.month } : {}) };

  const [compliance, financial, totalDocs, pendingDocs, reviewDocs, upcoming, activity, credentials, companiesCount] = await Promise.all([
    computeCompliance(p, { year: opts.year, month: opts.month, module: opts.module, companyIds: opts.companyIds }),
    getFinancials(p, { year: opts.year, month: opts.month, companyIds: opts.companyIds }),
    prisma.document.count({ where: { ...docBase, ...periodFilter } }),
    prisma.document.count({ where: { ...docBase, ...periodFilter, status: { in: ["BORRADOR", "RECHAZADO"] } } }),
    prisma.document.count({ where: { ...docBase, status: "EN_REVISION" } }),
    Promise.all([
      prisma.obligation.findMany({
        where: { AND: [obligationScopeWhere(p)], status: "PENDIENTE", dueDate: { lt: startOfToday(), gte: new Date(now.getTime() - 120 * 86400000) }, ...(opts.companyIds ? { companyId: { in: opts.companyIds } } : {}) },
        orderBy: { dueDate: "desc" },
        take: 3,
        include: { company: { select: { shortName: true } } },
      }),
      prisma.obligation.findMany({
        where: { AND: [obligationScopeWhere(p)], status: "PENDIENTE", dueDate: { gte: startOfToday() }, ...(opts.companyIds ? { companyId: { in: opts.companyIds } } : {}) },
        orderBy: { dueDate: "asc" },
        take: 6,
        include: { company: { select: { shortName: true } } },
      }),
    ]).then(([a, b]) => [...a, ...b]),
    prisma.auditLog.findMany({
      where: {
        action: { in: ["CARGAR", "VALIDAR", "RECHAZAR", "NUEVA_VERSION", "CREAR", "ENVIAR_REVISION", "EDITAR"] },
        ...(opts.companyIds ? { companyId: { in: opts.companyIds } } : {}),
        ...(p.roleKey === "SUPERADMIN" ? {} : { OR: [{ companyId: null }, { companyId: { in: (await prisma.company.findMany({ select: { id: true } })).map((c) => c.id).filter((id) => can(p, "view", { companyId: id })) } }] }),
      },
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { user: { select: { name: true } } },
    }),
    prisma.fiscalCredential.findMany({
      where: { validTo: { lte: new Date(now.getTime() + 60 * 86400000) }, company: { status: "ACTIVA" }, ...(opts.companyIds ? { companyId: { in: opts.companyIds } } : {}) },
      orderBy: { validTo: "asc" },
      include: { company: { select: { shortName: true, id: true } } },
      take: 10,
    }),
    prisma.company.count({ where: { status: "ACTIVA", ...(opts.companyIds ? { id: { in: opts.companyIds } } : {}) } }),
  ]);

  // Certificados: categoría sensible – sólo se muestran a quien tenga acceso explícito
  const certCat = compliance.categories.find((c) => c.code === "certificados") ?? (await prisma.category.findUnique({ where: { code: "certificados" } }));
  const visibleCreds = credentials.filter((c) => certCat && can(p, "view", { companyId: c.companyId, module: "FISCAL", categoryId: certCat.id, sensitive: true }));

  let redPeriods = 0;
  for (const c of compliance.companies) for (const r of Object.values(c.categories)) if (r.applies) redPeriods += r.periods.filter((x) => x.light === "ROJO").length;

  return { compliance, financial, totalDocs, pendingDocs, reviewDocs, redPeriods, upcoming, activity, credentials: visibleCreds, companiesCount };
}
