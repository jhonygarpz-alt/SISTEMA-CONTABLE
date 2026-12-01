import type { ModuleKey, Prisma } from "@prisma/client";
import { prisma } from "../db";
import { can, obligationScopeWhere, scopeWhere, type Principal } from "../permissions";
import { computeCompliance } from "./compliance";
import { getFinancials } from "./finance";
import { MODULES, MONTHS, OBLIGATION_TYPE_LABELS } from "../constants";
import { daysUntil, fmtDate, fmtMoney, fmtPct, periodLabel } from "../format";
import { AUDIT_ACTION_LABELS } from "../audit";

export type ReportSection = { title: string; columns: { key: string; label: string; width?: number; align?: "left" | "right" | "center"; money?: boolean }[]; rows: Record<string, string | number | null>[] };
export type ReportData = { title: string; subtitle: string; kpis?: { label: string; value: string }[]; sections: ReportSection[]; notes?: string[] };

export const REPORTS: { key: string; title: string; description: string; icon: string }[] = [
  { key: "cumplimiento-empresa", title: "Cumplimiento por empresa", description: "Porcentaje y semáforo por módulo de cada empresa", icon: "building" },
  { key: "cumplimiento-contable", title: "Cumplimiento contable", description: "Detalle de las 18 categorías contables por empresa", icon: "calculator" },
  { key: "cumplimiento-fiscal", title: "Cumplimiento fiscal", description: "Certificados, constancias, opiniones y declaraciones", icon: "fiscal" },
  { key: "cumplimiento-legal", title: "Cumplimiento legal", description: "Volumétricos, actas y confirmaciones", icon: "scale" },
  { key: "cumplimiento-auditoria", title: "Auditoría externa", description: "Informes, requerimientos y observaciones de auditoría por empresa", icon: "audit" },
  { key: "documentacion-faltante", title: "Documentación faltante", description: "Entregables exigibles sin documento validado", icon: "missing" },
  { key: "documentacion-vencida", title: "Documentación vencida", description: "Documentos y certificados con vigencia expirada o por vencer", icon: "expired" },
  { key: "obligaciones-proximas", title: "Obligaciones próximas", description: "Obligaciones pendientes en los próximos 60 días y atrasadas", icon: "calendar" },
  { key: "actividades-responsable", title: "Actividades por responsable", description: "Cargas, validaciones, rechazos y pendientes por usuario", icon: "users" },
  { key: "resumen-financiero", title: "Resumen financiero", description: "Ventas, cuentas por cobrar y por pagar con registros validados", icon: "money" },
  { key: "ejecutivo-consolidado", title: "Reporte ejecutivo consolidado", description: "Indicadores clave, cumplimiento y finanzas para Dirección", icon: "executive" },
  { key: "historial-movimientos", title: "Historial de movimientos", description: "Bitácora de operaciones por empresa y periodo", icon: "history" },
];

export type ReportFilters = { companyId?: string; year: number; month?: number; module?: ModuleKey };

const LIGHT_LABEL: Record<string, string> = { VERDE: "Verde", AMARILLO: "Amarillo", ROJO: "Rojo", GRIS: "Gris" };

export async function buildReport(p: Principal, key: string, f: ReportFilters): Promise<ReportData> {
  const companyIds = f.companyId ? [f.companyId] : undefined;
  const scopeLabel = f.companyId ? (await prisma.company.findUnique({ where: { id: f.companyId } }))?.name ?? "" : "Todas las empresas";
  const subtitle = `${scopeLabel} · Ejercicio ${f.year}${f.month ? ` · ${MONTHS[f.month - 1]}` : ""}${f.module ? ` · ${MODULES.find((m) => m.key === f.module)?.name}` : ""}`;
  const def = REPORTS.find((r) => r.key === key);
  if (!def) throw new Error("Reporte no encontrado");

  const complianceBy = async (module?: ModuleKey) => computeCompliance(p, { year: f.year, month: f.month, companyIds, module: module ?? f.module });

  switch (key) {
    case "cumplimiento-empresa": {
      const c = await complianceBy();
      return {
        title: def.title,
        subtitle,
        kpis: [
          { label: "Cumplimiento global", value: fmtPct(c.pct) },
          { label: "Entregables validados", value: `${c.fulfilled} / ${c.required}` },
          { label: "Empresas", value: String(c.companies.length) },
        ],
        sections: [
          {
            title: "Cumplimiento por empresa",
            columns: [
              { key: "n", label: "#", width: 25, align: "center" },
              { key: "empresa", label: "Empresa", width: 200 },
              { key: "contable", label: "Contable", align: "right" },
              { key: "fiscal", label: "Fiscal", align: "right" },
              { key: "legal", label: "Legal", align: "right" },
              { key: "auditoria", label: "Auditoría", align: "right" },
              { key: "validados", label: "Validados", align: "right" },
              { key: "exigibles", label: "Exigibles", align: "right" },
              { key: "total", label: "Total", align: "right" },
              { key: "semaforo", label: "Semáforo", align: "center" },
            ],
            rows: c.companies.map((x) => ({ n: x.number, empresa: x.name, contable: fmtPct(x.byModule.CONTABLE.pct), fiscal: fmtPct(x.byModule.FISCAL.pct), legal: fmtPct(x.byModule.LEGAL.pct), auditoria: fmtPct(x.byModule.AUDITORIA.pct), validados: x.fulfilled, exigibles: x.required, total: fmtPct(x.pct), semaforo: LIGHT_LABEL[x.light] })),
          },
        ],
        notes: ["% = entregables con documento VALIDADO ÷ entregables exigibles (plazo vencido o con información).", "Semáforo agregado: Verde: 95% o más sin atrasos · Amarillo: 80% o más · Rojo: menos de 80%."],
      };
    }
    case "cumplimiento-contable":
    case "cumplimiento-fiscal":
    case "cumplimiento-legal":
    case "cumplimiento-auditoria": {
      const module = key.split("-")[1].toUpperCase() as ModuleKey;
      const c = await complianceBy(module);
      const rows: ReportSection["rows"] = [];
      for (const co of c.companies)
        for (const cat of c.categories) {
          const r = co.categories[cat.id];
          if (!r) continue;
          const red = r.periods.filter((x) => x.light === "ROJO").map((x) => (x.month ? MONTHS[x.month - 1].slice(0, 3) : x.reason));
          rows.push({ empresa: co.shortName, categoria: cat.name, aplica: r.applies ? "Sí" : "No", validados: r.fulfilled, exigibles: r.required, pct: r.applies ? fmtPct(r.pct) : "N/A", semaforo: r.applies ? LIGHT_LABEL[r.light] : "—", atrasos: red.join(", ") || "—" });
        }
      return {
        title: def.title,
        subtitle,
        kpis: [{ label: `Cumplimiento ${module.toLowerCase()}`, value: fmtPct(c.byModule[module].pct) }, { label: "Validados / exigibles", value: `${c.byModule[module].fulfilled} / ${c.byModule[module].required}` }],
        sections: [
          {
            title: `Detalle por empresa y categoría`,
            columns: [
              { key: "empresa", label: "Empresa", width: 130 },
              { key: "categoria", label: "Categoría", width: 160 },
              { key: "aplica", label: "Aplica", align: "center" },
              { key: "validados", label: "Validados", align: "right" },
              { key: "exigibles", label: "Exigibles", align: "right" },
              { key: "pct", label: "%", align: "right" },
              { key: "semaforo", label: "Semáforo", align: "center" },
              { key: "atrasos", label: "Periodos fuera de plazo", width: 160 },
            ],
            rows,
          },
        ],
      };
    }
    case "documentacion-faltante": {
      const c = await complianceBy();
      const rows: ReportSection["rows"] = [];
      for (const co of c.companies)
        for (const cat of c.categories) {
          const r = co.categories[cat.id];
          if (!r?.applies) continue;
          for (const per of r.periods)
            if (per.light === "ROJO" || (per.light === "GRIS" && per.required) || per.light === "AMARILLO")
              rows.push({ empresa: co.shortName, modulo: MODULES.find((m) => m.key === cat.module)!.name, categoria: cat.name, periodo: per.month ? periodLabel(f.year, per.month) : cat.periodicity === "VIGENCIA" ? "Vigente" : `Ejercicio ${f.year}`, limite: per.deadline ? fmtDate(per.deadline) : "—", estatus: per.reason, semaforo: LIGHT_LABEL[per.light] });
        }
      return {
        title: def.title,
        subtitle,
        kpis: [{ label: "Entregables faltantes / pendientes", value: String(rows.length) }, { label: "Fuera de plazo", value: String(rows.filter((r) => r.semaforo === "Rojo").length) }],
        sections: [{ title: "Entregables sin documento validado", columns: [{ key: "empresa", label: "Empresa", width: 120 }, { key: "modulo", label: "Módulo" }, { key: "categoria", label: "Categoría", width: 150 }, { key: "periodo", label: "Periodo" }, { key: "limite", label: "Fecha límite" }, { key: "estatus", label: "Situación", width: 150 }, { key: "semaforo", label: "Semáforo", align: "center" }], rows }],
      };
    }
    case "documentacion-vencida": {
      const now = new Date();
      const horizon = new Date(now.getTime() + 30 * 86400000);
      const docs = await prisma.document.findMany({
        where: { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], deletedAt: null, status: "VALIDADO", expiresAt: { lte: horizon }, ...(companyIds ? { companyId: { in: companyIds } } : {}), company: { status: "ACTIVA" } },
        include: { company: true, category: true },
        orderBy: { expiresAt: "asc" },
      });
      // sólo el más reciente por empresa/categoría (si ya fue renovado no se reporta)
      const latest = await prisma.document.groupBy({ by: ["companyId", "categoryId"], where: { deletedAt: null, status: "VALIDADO", expiresAt: { not: null } }, _max: { expiresAt: true } });
      const isLatest = (d: (typeof docs)[number]) => latest.find((l) => l.companyId === d.companyId && l.categoryId === d.categoryId)?._max.expiresAt?.getTime() === d.expiresAt?.getTime();
      const certCat = await prisma.category.findUnique({ where: { code: "certificados" } });
      const creds = await prisma.fiscalCredential.findMany({ where: { validTo: { lte: horizon }, ...(companyIds ? { companyId: { in: companyIds } } : {}), company: { status: "ACTIVA" } }, include: { company: true }, orderBy: { validTo: "asc" } });
      const rows = [
        ...docs.filter(isLatest).map((d) => ({ empresa: d.company.shortName, tipo: d.category.name, documento: d.title, vigencia: fmtDate(d.expiresAt), dias: daysUntil(d.expiresAt!), estatus: d.expiresAt! < now ? "Vencido" : "Por vencer" })),
        ...creds.filter((c) => certCat && can(p, "view", { companyId: c.companyId, module: "FISCAL", categoryId: certCat.id, sensitive: true })).map((c) => ({ empresa: c.company.shortName, tipo: `Certificado ${c.type}`, documento: c.label, vigencia: fmtDate(c.validTo), dias: daysUntil(c.validTo!), estatus: c.validTo! < now ? "Vencido" : "Por vencer" })),
      ].sort((a, b) => a.dias - b.dias);
      return {
        title: def.title,
        subtitle: `${scopeLabel} · Corte ${fmtDate(now)}`,
        kpis: [{ label: "Vencidos", value: String(rows.filter((r) => r.estatus === "Vencido").length) }, { label: "Por vencer (30 días)", value: String(rows.filter((r) => r.estatus !== "Vencido").length) }],
        sections: [{ title: "Documentos con vigencia", columns: [{ key: "empresa", label: "Empresa", width: 120 }, { key: "tipo", label: "Tipo", width: 160 }, { key: "documento", label: "Documento", width: 200 }, { key: "vigencia", label: "Vigencia" }, { key: "dias", label: "Días", align: "right" }, { key: "estatus", label: "Estatus", align: "center" }], rows }],
      };
    }
    case "obligaciones-proximas": {
      const now = new Date();
      const obs = await prisma.obligation.findMany({
        where: { AND: [obligationScopeWhere(p)], status: "PENDIENTE", dueDate: { lte: new Date(now.getTime() + 60 * 86400000) }, ...(companyIds ? { companyId: { in: companyIds } } : {}) },
        include: { company: true, responsible: true },
        orderBy: { dueDate: "asc" },
      });
      const rows = obs.map((o) => ({ fecha: fmtDate(o.dueDate), dias: daysUntil(o.dueDate), empresa: o.company?.shortName ?? "General", obligacion: o.title, tipo: OBLIGATION_TYPE_LABELS[o.type], responsable: o.responsible?.name ?? "—", estatus: daysUntil(o.dueDate) < 0 ? "Atrasada" : "Pendiente" }));
      return {
        title: def.title,
        subtitle: `${scopeLabel} · Próximos 60 días al ${fmtDate(now)}`,
        kpis: [{ label: "Atrasadas", value: String(rows.filter((r) => r.dias < 0).length) }, { label: "Próximos 7 días", value: String(rows.filter((r) => r.dias >= 0 && r.dias <= 7).length) }, { label: "Total pendientes", value: String(rows.length) }],
        sections: [{ title: "Obligaciones pendientes", columns: [{ key: "fecha", label: "Fecha límite" }, { key: "dias", label: "Días", align: "right" }, { key: "empresa", label: "Empresa", width: 110 }, { key: "obligacion", label: "Obligación", width: 220 }, { key: "tipo", label: "Tipo", width: 130 }, { key: "responsable", label: "Responsable", width: 120 }, { key: "estatus", label: "Estatus", align: "center" }], rows }],
      };
    }
    case "actividades-responsable": {
      const from = new Date(f.year, f.month ? f.month - 1 : 0, 1);
      const to = new Date(f.year, f.month ? f.month : 12, 1);
      const users = await prisma.user.findMany({ where: { active: true }, include: { role: true } });
      const logs = await prisma.auditLog.groupBy({ by: ["userId", "action"], where: { createdAt: { gte: from, lt: to }, ...(companyIds ? { companyId: { in: companyIds } } : {}) }, _count: true });
      const docWhere: Prisma.DocumentWhereInput = { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], deletedAt: null, ...(companyIds ? { companyId: { in: companyIds } } : {}) };
      const assigned = await prisma.document.groupBy({ by: ["responsibleId", "status"], where: docWhere, _count: true });
      const obs = await prisma.obligation.groupBy({ by: ["responsibleId"], where: { status: "PENDIENTE", ...(companyIds ? { companyId: { in: companyIds } } : {}) }, _count: true });
      const cnt = (uid: string, actions: string[]) => logs.filter((l) => l.userId === uid && actions.includes(l.action)).reduce((s, l) => s + l._count, 0);
      const asg = (uid: string, st: string[]) => assigned.filter((a) => a.responsibleId === uid && st.includes(a.status)).reduce((s, a) => s + a._count, 0);
      const rows = users.map((u) => ({ usuario: u.name, rol: u.role.name, cargas: cnt(u.id, ["CARGAR", "NUEVA_VERSION", "CREAR"]), validaciones: cnt(u.id, ["VALIDAR"]), rechazos: cnt(u.id, ["RECHAZAR"]), asignados: asg(u.id, ["BORRADOR", "EN_REVISION", "VALIDADO", "RECHAZADO"]), pendientes: asg(u.id, ["BORRADOR", "RECHAZADO"]), obligaciones: obs.find((o) => o.responsibleId === u.id)?._count ?? 0 }));
      return {
        title: def.title,
        subtitle,
        sections: [{ title: "Actividad por usuario", columns: [{ key: "usuario", label: "Responsable", width: 160 }, { key: "rol", label: "Rol", width: 130 }, { key: "cargas", label: "Cargas/capturas", align: "right" }, { key: "validaciones", label: "Validaciones", align: "right" }, { key: "rechazos", label: "Rechazos", align: "right" }, { key: "asignados", label: "Docs. asignados", align: "right" }, { key: "pendientes", label: "Pendientes", align: "right" }, { key: "obligaciones", label: "Obligaciones pend.", align: "right" }], rows }],
        notes: ["Cargas, validaciones y rechazos se obtienen de la bitácora en el periodo seleccionado."],
      };
    }
    case "resumen-financiero": {
      const fin = await getFinancials(p, { year: f.year, month: f.month, companyIds });
      return {
        title: def.title,
        subtitle: `${scopeLabel} · Ejercicio ${f.year} · Corte ${MONTHS[fin.month - 1]}`,
        kpis: [
          { label: "Ventas del mes", value: fmtMoney(fin.ventasMes) },
          { label: "Ventas acumuladas", value: fmtMoney(fin.ventasAnio) },
          { label: "Cuentas por cobrar", value: fmtMoney(fin.cxc) },
          { label: "Cuentas por pagar", value: fmtMoney(fin.cxp) },
        ],
        sections: [
          { title: "Por empresa", columns: [{ key: "empresa", label: "Empresa", width: 180 }, { key: "ventasMes", label: "Ventas del mes", align: "right", money: true }, { key: "ventasAnio", label: "Ventas acumuladas", align: "right", money: true }, { key: "cxc", label: "Cuentas por cobrar", align: "right", money: true }, { key: "cxp", label: "Cuentas por pagar", align: "right", money: true }], rows: fin.byCompany.map((c) => ({ empresa: c.shortName, ventasMes: c.ventas, ventasAnio: c.ventasAnio, cxc: c.cxc, cxp: c.cxp })) },
          { title: "Por mes", columns: [{ key: "mes", label: "Mes", width: 100 }, { key: "ventas", label: "Ventas", align: "right", money: true }, { key: "anterior", label: `Ventas ${f.year - 1}`, align: "right", money: true }, { key: "cxc", label: "Saldo CxC", align: "right", money: true }, { key: "cxp", label: "Saldo CxP", align: "right", money: true }, { key: "nomina", label: "Nómina", align: "right", money: true }], rows: fin.monthly.filter((m) => m.month <= fin.month).map((m) => ({ mes: MONTHS[m.month - 1], ventas: m.ventas, anterior: m.ventasAnterior, cxc: m.cxc, cxp: m.cxp, nomina: m.nomina })) },
        ],
        notes: ["Cifras calculadas exclusivamente con registros VALIDADOS.", ...(fin.includesDemo ? ["ATENCIÓN: incluye registros de DEMOSTRACIÓN que no corresponden a información real."] : [])],
      };
    }
    case "ejecutivo-consolidado": {
      const [c, fin, obs] = await Promise.all([complianceBy(), getFinancials(p, { year: f.year, month: f.month, companyIds }), prisma.obligation.count({ where: { AND: [obligationScopeWhere(p)], status: "PENDIENTE", dueDate: { lt: new Date() }, ...(companyIds ? { companyId: { in: companyIds } } : {}) } })]);
      const review = await prisma.document.count({ where: { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], status: "EN_REVISION", deletedAt: null, ...(companyIds ? { companyId: { in: companyIds } } : {}) } });
      return {
        title: def.title,
        subtitle,
        kpis: [
          { label: "Cumplimiento global", value: fmtPct(c.pct) },
          { label: "Contable", value: fmtPct(c.byModule.CONTABLE.pct) },
          { label: "Fiscal", value: fmtPct(c.byModule.FISCAL.pct) },
          { label: "Legal", value: fmtPct(c.byModule.LEGAL.pct) },
          { label: "Auditoría externa", value: fmtPct(c.byModule.AUDITORIA.pct) },
          { label: "Ventas acumuladas", value: fmtMoney(fin.ventasAnio) },
          { label: "Cuentas por cobrar", value: fmtMoney(fin.cxc) },
          { label: "Cuentas por pagar", value: fmtMoney(fin.cxp) },
          { label: "Obligaciones atrasadas", value: String(obs) },
          { label: "Pendientes de validación", value: String(review) },
        ],
        sections: [
          { title: "Cumplimiento y finanzas por empresa", columns: [{ key: "empresa", label: "Empresa", width: 160 }, { key: "pct", label: "Cumplimiento", align: "right" }, { key: "semaforo", label: "Semáforo", align: "center" }, { key: "ventas", label: "Ventas acum.", align: "right", money: true }, { key: "cxc", label: "CxC", align: "right", money: true }, { key: "cxp", label: "CxP", align: "right", money: true }], rows: c.companies.map((co) => { const fc = fin.byCompany.find((b) => b.companyId === co.id); return { empresa: co.shortName, pct: fmtPct(co.pct), semaforo: LIGHT_LABEL[co.light], ventas: fc?.ventasAnio ?? 0, cxc: fc?.cxc ?? 0, cxp: fc?.cxp ?? 0 }; }) },
        ],
        notes: ["Indicadores financieros calculados sólo con registros validados.", ...(fin.includesDemo ? ["ATENCIÓN: incluye datos de DEMOSTRACIÓN."] : [])],
      };
    }
    case "historial-movimientos": {
      const from = new Date(f.year, f.month ? f.month - 1 : 0, 1);
      const to = new Date(f.year, f.month ? f.month : 12, 1);
      const visible = (await prisma.company.findMany({ select: { id: true } })).map((c) => c.id).filter((id) => can(p, "view", { companyId: id }));
      const logs = await prisma.auditLog.findMany({ where: { createdAt: { gte: from, lt: to }, ...(companyIds ? { companyId: { in: companyIds } } : p.roleKey === "SUPERADMIN" ? {} : { OR: [{ companyId: { in: visible } }, { companyId: null }] }) }, include: { user: true }, orderBy: { createdAt: "desc" }, take: 5000 });
      const companies = await prisma.company.findMany();
      return {
        title: def.title,
        subtitle,
        sections: [{ title: `Movimientos (${logs.length})`, columns: [{ key: "fecha", label: "Fecha", width: 110 }, { key: "usuario", label: "Usuario", width: 120 }, { key: "accion", label: "Acción", width: 100 }, { key: "empresa", label: "Empresa", width: 100 }, { key: "detalle", label: "Detalle", width: 280 }], rows: logs.map((l) => ({ fecha: fmtDate(l.createdAt, true), usuario: l.user?.name ?? "Sistema", accion: AUDIT_ACTION_LABELS[l.action] ?? l.action, empresa: companies.find((c) => c.id === l.companyId)?.shortName ?? "—", detalle: l.summary })) }],
      };
    }
  }
  throw new Error("Reporte no implementado");
}
