import { prisma } from "../db";
import { scopeWhere, type Principal } from "../permissions";
import { toNumber } from "../utils";

/**
 * Indicadores financieros calculados EXCLUSIVAMENTE con registros VALIDADOS.
 * - Ventas: suma de registros del periodo.
 * - CxC / CxP / Bancos: saldo = suma acumulada de movimientos (cargos +, abonos −) del ejercicio al mes.
 */
export async function getFinancials(p: Principal, opts: { year: number; month?: number | null; companyIds?: string[] }) {
  const records = await prisma.record.findMany({
    where: {
      AND: [scopeWhere(p, "view")],
      status: "VALIDADO",
      deletedAt: null,
      fiscalYear: { in: [opts.year, opts.year - 1] },
      ...(opts.companyIds ? { companyId: { in: opts.companyIds } } : {}),
      category: { financialKey: { not: null } },
    },
    select: { companyId: true, fiscalYear: true, month: true, amount: true, isDemo: true, category: { select: { financialKey: true } }, company: { select: { shortName: true, status: true } } },
  });

  const cur = records.filter((r) => r.fiscalYear === opts.year && r.company.status === "ACTIVA");
  const prevYear = records.filter((r) => r.fiscalYear === opts.year - 1);
  const lastMonthWithData = cur.reduce((m, r) => Math.max(m, r.month), 0);
  const month = opts.month ?? (lastMonthWithData || new Date().getMonth() + 1);

  const sum = (rs: typeof records, key: string, pred: (m: number) => boolean) =>
    rs.filter((r) => r.category.financialKey === key && pred(r.month)).reduce((s, r) => s + toNumber(r.amount), 0);

  const monthly = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    return {
      month: m,
      ventas: sum(cur, "VENTAS", (x) => x === m),
      ventasAnterior: sum(prevYear, "VENTAS", (x) => x === m),
      cxc: sum(cur, "CXC", (x) => x <= m),
      cxp: sum(cur, "CXP", (x) => x <= m),
      nomina: sum(cur, "NOMINA", (x) => x === m),
      impuestos: sum(cur, "IMPUESTOS", (x) => x === m),
    };
  });

  const companies = new Map<string, { companyId: string; shortName: string; ventas: number; ventasAnio: number; cxc: number; cxp: number }>();
  for (const r of cur) {
    if (!companies.has(r.companyId)) companies.set(r.companyId, { companyId: r.companyId, shortName: r.company.shortName, ventas: 0, ventasAnio: 0, cxc: 0, cxp: 0 });
    const c = companies.get(r.companyId)!;
    const k = r.category.financialKey;
    const a = toNumber(r.amount);
    if (k === "VENTAS" && r.month === month) c.ventas += a;
    if (k === "VENTAS" && r.month <= month) c.ventasAnio += a;
    if (k === "CXC" && r.month <= month) c.cxc += a;
    if (k === "CXP" && r.month <= month) c.cxp += a;
  }

  const cm = monthly[month - 1];
  const pm = month > 1 ? monthly[month - 2] : null;
  const delta = (a: number, b: number | undefined | null) => (b ? ((a - b) / Math.abs(b)) * 100 : null);

  return {
    hasData: cur.length > 0,
    includesDemo: cur.some((r) => r.isDemo),
    year: opts.year,
    month,
    cxc: cm.cxc,
    cxp: cm.cxp,
    ventasMes: cm.ventas,
    ventasAnio: monthly.filter((m) => m.month <= month).reduce((s, m) => s + m.ventas, 0),
    deltaCxc: delta(cm.cxc, pm?.cxc),
    deltaCxp: delta(cm.cxp, pm?.cxp),
    deltaVentas: delta(cm.ventas, pm?.ventas),
    monthly,
    byCompany: [...companies.values()].sort((a, b) => b.ventasAnio - a.ventasAnio),
  };
}
