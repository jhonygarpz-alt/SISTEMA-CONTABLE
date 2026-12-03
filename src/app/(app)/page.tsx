import Link from "next/link";
import type { ModuleKey } from "@prisma/client";
import {
  Coins, Files, BarChart3, Gauge, CalendarDays, Clock3, CheckCircle2, AlertTriangle, Info, Building2, FileClock, FileWarning,
  FileCheck2, ChevronRight, Star, ShieldAlert, Upload, PencilLine, XCircle, Send,
} from "lucide-react";
import { requirePage } from "@/lib/auth";
import { companyScope, spInt, sp, type SP } from "@/lib/context";
import { getDashboard } from "@/lib/services/dashboard";
import { runAlertsIfStale } from "@/lib/services/alerts";
import { Card, CardHead, CardPlainHead, Delta, DemoBadge, Kpi, LightDot, LightLegend, LightPill, Progress, Empty } from "@/components/ui";
import { CompanySelect } from "@/components/company-select";
import { CompanyAvatar } from "@/components/company-logo";
import { FilterSelect } from "@/components/client-ui";
import { ComplianceBars, ModuleBars, SalesChart, BalanceTrend, CompanyCompare } from "@/components/charts";
import { MODULE_ICON, categoryIcon } from "@/components/icons";
import { MODULES, MONTHS, MONTHS_SHORT } from "@/lib/constants";
import { daysUntil, fmtDate, fmtMoney, fmtNumber, fmtPct, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { aggregateLight } from "@/lib/compliance-core";

export const metadata = { title: "Inicio" };

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const params = await searchParams;
  await runAlertsIfStale();
  const scope = await companyScope(p, sp(params, "empresa"));
  const year = spInt(params, "anio") ?? new Date().getFullYear();
  const month = spInt(params, "mes") ?? null;
  const tab = (sp(params, "modulo") ?? "contable").toLowerCase();
  const tabModule = MODULES.find((m) => m.slug === tab)?.key ?? "CONTABLE";
  const filterModule = (sp(params, "filtro_modulo")?.toUpperCase() as ModuleKey | undefined) || null;

  const d = await getDashboard(p, { companyIds: scope.companyIds, year, month, module: filterModule });
  const f = d.financial;
  const tabCats = d.compliance.categories.filter((c) => c.module === tabModule);
  const focus = scope.company ? d.compliance.companies.find((c) => c.id === scope.company!.id) : null;
  const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i);
  const companyParam = scope.value ? `&empresa=${scope.value}` : "";

  // Agregado por categoría para la vista consolidada
  const catAgg = (catId: string) => {
    const rows = d.compliance.companies.map((c) => c.categories[catId]).filter((r) => r && r.applies);
    const req = rows.reduce((s, r) => s + r.required, 0);
    const ful = rows.reduce((s, r) => s + r.fulfilled, 0);
    const pctv = req ? (ful / req) * 100 : null;
    return { pct: pctv, light: aggregateLight(pctv), applies: rows.length > 0 };
  };

  return (
    <div className="space-y-5">
      {/* --------------------------------------------------------------- Encabezado */}
      <section className="relative overflow-hidden rounded-xl border-2 border-[#39FF14] bg-white shadow-[0_0_10px_rgba(57,255,20,.55),0_0_22px_rgba(57,255,20,.25)]">
        <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[30%] bg-gradient-to-l from-petroleo-50 to-transparent md:block" />
        <div className="pointer-events-none absolute -right-4 top-0 hidden h-full w-5 skew-x-[-16deg] bg-institucional md:block" />
        <div className="relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:pr-10 min-[1380px]:flex-nowrap">
          <div className="min-w-[200px] flex-1">
            <h1 className="truncate text-base font-bold leading-tight tracking-tight text-marino xl:text-lg">Gestión Contable, Fiscal y Legal</h1>
            <p className="flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-500">
              Administración multiempresa ·
              {scope.company ? (
                <span className="inline-flex items-center gap-1 font-medium text-institucional-700"><CheckCircle2 size={12} /> Empresa activa</span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-petroleo"><Building2 size={12} /> Vista consolidada · {d.companiesCount} empresas</span>
              )}
            </p>
          </div>
          <CompanySelect companies={scope.companies} value={scope.value} allowAll className="w-full min-w-0 py-1.5 text-sm sm:w-[240px] min-[1380px]:shrink-0" />
          <FilterSelect className="min-w-[120px] min-[1380px]:shrink-0" name="anio" value={year} options={years.map((y) => ({ value: y, label: `Ejercicio ${y}` }))} />
          <FilterSelect className="min-w-[120px] min-[1380px]:shrink-0" name="mes" value={month ?? ""} placeholder="Todos los meses" options={MONTHS.map((m, i) => ({ value: i + 1, label: m }))} />
          <FilterSelect className="min-w-[120px] min-[1380px]:shrink-0" name="filtro_modulo" value={filterModule ?? ""} placeholder="Todos los módulos" options={MODULES.map((m) => ({ value: m.key, label: m.name }))} />
        </div>
      </section>

      {/* --------------------------------------------------------------- KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Cuentas por cobrar" icon={<Coins size={26} />} value={f.hasData ? fmtMoney(f.cxc) : "Sin datos"} hint={<Delta value={f.deltaCxc} />} footer={f.hasData ? <>Saldo validado a {MONTHS[f.month - 1].toLowerCase()} {f.includesDemo && <DemoBadge className="ml-1" />}</> : "Capture y valide registros de CxC"} />
        <Kpi label="Cuentas por pagar" icon={<Files size={26} />} value={f.hasData ? fmtMoney(f.cxp) : "Sin datos"} hint={<Delta value={f.deltaCxp} inverse />} footer={f.hasData ? <>Saldo validado a {MONTHS[f.month - 1].toLowerCase()} {f.includesDemo && <DemoBadge className="ml-1" />}</> : "Capture y valide registros de CxP"} />
        <Kpi label="Ventas del mes" icon={<BarChart3 size={26} />} value={f.hasData ? fmtMoney(f.ventasMes) : "Sin datos"} hint={<Delta value={f.deltaVentas} />} footer={f.hasData ? <>{MONTHS[f.month - 1]} · acumulado {fmtMoney(f.ventasAnio)} {f.includesDemo && <DemoBadge className="ml-1" />}</> : "Capture y valide registros de ventas"} />
        <Kpi label="Cumplimiento documental" icon={<Gauge size={26} />} tone={d.compliance.pct != null && d.compliance.pct >= 90 ? "verde" : d.compliance.pct != null && d.compliance.pct >= 70 ? "ambar" : "rojo"} value={fmtPct(d.compliance.pct)} footer={`${fmtNumber(d.compliance.fulfilled)} de ${fmtNumber(d.compliance.required)} entregables validados`} />
      </div>
      {f.includesDemo && (
        <p className="-mt-2 flex items-center gap-2 text-xs text-orange-700"><Info size={14} /> Los importes provienen de registros <b>de demostración</b> validados. Se calculan sólo con información capturada y validada; elimínelos con <code className="rounded bg-orange-50 px-1">npm run db:purge-demo</code> al iniciar la operación real.</p>
      )}

      {/* --------------------------------------------------------------- Pestañas de módulo */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {MODULES.map((m) => {
          const Icon = MODULE_ICON[m.key];
          const active = m.key === tabModule;
          return (
            <Link key={m.key} href={`/?modulo=${m.slug}${companyParam}&anio=${year}${month ? `&mes=${month}` : ""}`} scroll={false} className={cn("flex items-center justify-center gap-2.5 rounded-xl border px-3 py-4 text-center text-[17px] font-bold leading-tight transition-all", active ? "border-institucional bg-gradient-to-b from-institucional to-institucional-600 text-marino shadow-[0_6px_18px_rgba(128,191,66,.35)]" : "border-slate-200 bg-white text-marino hover:-translate-y-0.5 hover:shadow-card")}>
              <Icon size={26} strokeWidth={1.6} className="shrink-0" /> {m.key === "AUDITORIA" ? "Auditoría" : m.name}
            </Link>
          );
        })}
        <Link href="/reportes" className="flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-4 text-[17px] font-bold text-marino transition-all hover:-translate-y-0.5 hover:shadow-card">
          <BarChart3 size={26} strokeWidth={1.6} /> Reportes
        </Link>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* --------------------------------------------------------------- Módulos */}
        <Card className="lg:col-span-1 xl:col-span-1">
          <CardHead title={{ CONTABLE: "Módulos Contables", FISCAL: "Módulos Fiscales", LEGAL: "Módulos Legales", AUDITORIA: "Auditoría externa" }[tabModule]} icon={(() => { const I = MODULE_ICON[tabModule]; return <I size={20} />; })()} right={<Link href={`/modulos/${tab}`} className="hover:underline">Abrir módulo ›</Link>} />
          <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-3 lg:grid-cols-2 2xl:grid-cols-3">
            {tabCats.map((c, i) => {
              const r = focus ? focus.categories[c.id] : null;
              const agg = r ? { pct: r.pct, light: r.light, applies: r.applies } : catAgg(c.id);
              const Icon = categoryIcon(c.code);
              return (
                <Link key={c.id} href={`/modulos/${tab}/${c.code}?anio=${year}${scope.company ? `&empresa=${scope.company.id}` : ""}`} className={cn("group relative flex min-h-[64px] items-center gap-2.5 rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-2.5 transition hover:-translate-y-0.5 hover:border-institucional hover:shadow-card", !agg.applies && "opacity-50")}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-institucional-50 text-institucional-700 group-hover:bg-institucional group-hover:text-white"><Icon size={19} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[13px] font-semibold leading-tight text-marino">{c.name}</span>
                    <span className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500"><LightDot light={agg.light} /> {agg.applies ? fmtPct(agg.pct) : "No aplica"}</span>
                  </span>
                  {i === 0 && tabModule === "CONTABLE" && <Star size={14} className="absolute right-1.5 top-1.5 text-amber-400" fill="currentColor" />}
                </Link>
              );
            })}
          </div>
        </Card>

        {/* --------------------------------------------------------------- Empresas */}
        <Card>
          <CardHead title={`Empresas (${d.compliance.companies.length})`} icon={<Building2 size={20} />} right={<Link href="/empresas" className="hover:underline">Catálogo ›</Link>} />
          <ul className="divide-y divide-slate-100 p-2">
            {d.compliance.companies.map((c) => (
              <li key={c.id}>
                <Link href={`/empresas/${c.id}`} className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm transition hover:bg-slate-50", scope.company?.id === c.id && "bg-institucional-100/70 font-semibold")}>
                  <span className="w-5 shrink-0 text-right text-xs font-semibold text-slate-400">{c.number}</span>
                  <CompanyAvatar id={c.id} name={c.name} logoUpdatedAt={c.logoUpdatedAt} size={26} />
                  <span className="min-w-0 flex-1 truncate text-marino">{c.name}</span>
                  <span className="w-20"><Progress value={c.pct} light={c.light} /></span>
                  <span className="w-10 text-right text-xs font-semibold text-slate-600">{fmtPct(c.pct)}</span>
                  {scope.company?.id === c.id ? <CheckCircle2 size={18} className="text-institucional" /> : <LightDot light={c.light} />}
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {/* --------------------------------------------------------------- Columna derecha */}
        <div className="space-y-5">
          <Card>
            <CardHead title="Vencimientos próximos" icon={<CalendarDays size={20} />} right={<Link href="/calendario" className="hover:underline">Ver calendario ›</Link>} />
            <ul className="space-y-1.5 p-2.5">
              {d.upcoming.length === 0 && <Empty title="Sin vencimientos pendientes" />}
              {d.upcoming.map((o) => {
                const days = daysUntil(o.dueDate);
                const tone = days < 0 ? "bg-red-50 text-red-700" : days <= 7 ? "bg-red-50/70" : days <= 15 ? "bg-amber-50" : "bg-petroleo-50/60";
                const Icon = days <= 7 ? AlertTriangle : days <= 15 ? AlertTriangle : Info;
                return (
                  <li key={o.id}>
                    <Link href={`/calendario?fecha=${o.dueDate.toISOString().slice(0, 10)}&obligacion=${o.id}`} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition hover:brightness-95", tone)}>
                      <Icon size={16} className={days <= 7 ? "text-red-500" : days <= 15 ? "text-amber-500" : "text-petroleo"} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-marino">{o.title}</span>
                        <span className="block truncate text-[11px] text-slate-500">{o.company?.shortName ?? "General"}</span>
                      </span>
                      <span className={cn("shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold", days < 0 ? "bg-red-600 text-white" : days <= 7 ? "bg-red-100 text-red-700" : days <= 15 ? "bg-amber-100 text-amber-800" : "bg-white text-petroleo")}>
                        {days < 0 ? `Vencida ${-days}d` : `${o.dueDate.getDate()} ${MONTHS_SHORT[o.dueDate.getMonth()].toLowerCase()}`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
          <Card>
            <CardHead title="Actividad reciente" icon={<Clock3 size={20} />} right={<Link href="/auditoria" className="hover:underline">Ver todo ›</Link>} />
            <ul className="divide-y divide-slate-100 px-3 py-1">
              {d.activity.length === 0 && <Empty title="Sin actividad registrada" text="Las cargas, validaciones y rechazos aparecerán aquí." />}
              {d.activity.map((a) => {
                const Icon = a.action === "VALIDAR" ? CheckCircle2 : a.action === "RECHAZAR" ? XCircle : a.action === "CARGAR" || a.action === "NUEVA_VERSION" ? Upload : a.action === "ENVIAR_REVISION" ? Send : PencilLine;
                return (
                  <li key={a.id} className="flex items-start gap-3 py-2.5 text-[13px]">
                    <Icon size={20} className={a.action === "VALIDAR" ? "text-institucional" : a.action === "RECHAZAR" ? "text-red-500" : "text-petroleo"} />
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-slate-700">{a.summary}</span>
                      <span className="text-[11px] text-slate-400">{a.user?.name ?? "Sistema"}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-slate-400">{fmtRelative(a.createdAt)}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
      </div>

      {/* --------------------------------------------------------------- Panel ejecutivo */}
      <div className="flex flex-wrap items-end justify-between gap-3 pt-3">
        <div>
          <h2 className="text-xl font-bold text-marino">Panel ejecutivo</h2>
          <p className="text-sm text-slate-500">
            {scope.company ? scope.company.name : "Consolidado de empresas"} · Ejercicio {year}
            {month ? ` · ${MONTHS[month - 1]}` : ""}
            {filterModule ? ` · Módulo ${MODULES.find((m) => m.key === filterModule)!.name}` : ""}
          </p>
        </div>
        <LightLegend />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { l: "Empresas administradas", v: d.companiesCount, i: Building2, href: "/empresas" },
          { l: "Documentos registrados", v: d.totalDocs, i: Files, href: `/documentos?anio=${year}` },
          { l: "Documentos pendientes", v: d.pendingDocs, i: FileClock, href: `/documentos?anio=${year}&estatus=BORRADOR`, tone: "text-amber-600" },
          { l: "Pendientes de validación", v: d.reviewDocs, i: FileCheck2, href: "/validaciones", tone: "text-petroleo" },
          { l: "Vencidos / fuera de plazo", v: d.redPeriods, i: FileWarning, href: `/reportes`, tone: "text-red-600" },
          { l: "Certificados por vencer", v: d.credentials.filter((c) => c.validTo && daysUntil(c.validTo) >= 0).length, i: ShieldAlert, href: "/modulos/fiscal#certificados", tone: "text-amber-600" },
        ].map((k) => (
          <Link key={k.l} href={k.href} className="card p-4 transition hover:-translate-y-0.5 hover:shadow-elevated">
            <k.i size={20} className={k.tone ?? "text-institucional-700"} />
            <p className="mt-2 text-2xl font-bold text-marino">{fmtNumber(k.v)}</p>
            <p className="text-xs text-slate-500">{k.l}</p>
          </Link>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardPlainHead title="Cumplimiento por empresa" icon={<Gauge size={18} />} subtitle="Entregables validados / exigibles al periodo" />
          <div className="p-3">
            {d.compliance.companies.length ? <ComplianceBars data={d.compliance.companies.map((c) => ({ name: c.shortName, pct: c.pct, light: c.light }))} height={Math.max(180, d.compliance.companies.length * 30)} /> : <Empty />}
          </div>
        </Card>
        <Card>
          <CardPlainHead title="Cumplimiento por módulo" icon={<Gauge size={18} />} />
          <div className="p-3">
            <ModuleBars data={MODULES.map((m) => ({ name: m.name, pct: d.compliance.byModule[m.key].pct, light: d.compliance.byModule[m.key].light }))} />
            <table className="table mt-2">
              <thead><tr><th>Módulo</th><th className="text-right">Validados</th><th className="text-right">Exigibles</th><th className="text-right">%</th></tr></thead>
              <tbody>
                {MODULES.map((m) => (
                  <tr key={m.key}><td>{m.name}</td><td className="text-right">{d.compliance.byModule[m.key].fulfilled}</td><td className="text-right">{d.compliance.byModule[m.key].required}</td><td className="text-right font-semibold">{fmtPct(d.compliance.byModule[m.key].pct)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardPlainHead title="Ventas mensuales" icon={<BarChart3 size={18} />} subtitle={`Comparativo anual ${year - 1} vs ${year} · sólo registros validados`} right={f.includesDemo ? <DemoBadge /> : undefined} />
          <div className="p-3">{f.hasData ? <SalesChart year={year} data={f.monthly.map((m) => ({ label: MONTHS_SHORT[m.month - 1], actual: m.ventas, anterior: m.ventasAnterior }))} /> : <Empty title="Sin ventas validadas" text="Capture registros en la categoría Ventas y envíelos a validación." />}</div>
        </Card>
        <Card>
          <CardPlainHead title="Cuentas por cobrar vs. por pagar" icon={<Coins size={18} />} subtitle="Saldo acumulado mensual" right={f.includesDemo ? <DemoBadge /> : undefined} />
          <div className="p-3">{f.hasData ? <BalanceTrend data={f.monthly.filter((m) => m.month <= f.month).map((m) => ({ label: MONTHS_SHORT[m.month - 1], cxc: m.cxc, cxp: m.cxp }))} /> : <Empty />}</div>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardPlainHead title="Comparativo entre empresas" icon={<Building2 size={18} />} subtitle={`Acumulado a ${MONTHS[f.month - 1].toLowerCase()} ${year}`} right={f.includesDemo ? <DemoBadge /> : undefined} />
          <div className="p-3">{f.byCompany.length ? <CompanyCompare data={f.byCompany.map((c) => ({ name: c.shortName, ventas: c.ventasAnio, cxc: c.cxc, cxp: c.cxp }))} /> : <Empty />}</div>
        </Card>
        <Card>
          <CardPlainHead title="Certificados próximos a vencer" icon={<ShieldAlert size={18} />} subtitle="Ventana de 60 días" />
          <ul className="divide-y divide-slate-100 px-4 py-1">
            {d.credentials.length === 0 && <Empty title="Sin certificados por vencer" />}
            {d.credentials.map((c) => {
              const days = daysUntil(c.validTo!);
              return (
                <li key={c.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <LightDot light={days < 0 ? "ROJO" : days <= 30 ? "AMARILLO" : "VERDE"} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-marino">{c.company.shortName} · {c.type}</span>
                    <span className="text-xs text-slate-500">{c.label} · {fmtDate(c.validTo)}</span>
                  </span>
                  <LightPill light={days < 0 ? "ROJO" : "AMARILLO"}>{days < 0 ? "Vencido" : `${days} días`}</LightPill>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}
