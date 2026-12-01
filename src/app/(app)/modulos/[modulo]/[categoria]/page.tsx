import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { Lock, FolderOpen, ListPlus, BarChart3, Settings2, Upload } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, scopeWhere } from "@/lib/permissions";
import { activeCompany, sp, spInt, type SP } from "@/lib/context";
import { computeCompliance } from "@/lib/services/compliance";
import { listRecords } from "@/lib/services/records";
import { toDocRows, DOC_INCLUDE } from "@/lib/view";
import { Card, CardPlainHead, Empty, LightLegend, LightPill, PageHeader, Kpi } from "@/components/ui";
import { CompanySelect } from "@/components/company-select";
import { FilterSelect } from "@/components/client-ui";
import { DocumentTable } from "@/components/documents/document-table";
import { UploadDialog } from "@/components/documents/upload-dialog";
import { SimpleMonthlyBars } from "@/components/charts";
import { categoryIcon } from "@/components/icons";
import { MONTHS, MONTHS_SHORT, moduleBySlug, PERIODICITY_LABELS, QUARTERS } from "@/lib/constants";
import { fmtDate, fmtMoney, fmtPct } from "@/lib/format";
import { cn, toNumber } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { RecordsPanel, CategoryConfigForm } from "./panels";

export default async function CategoryPage({ params, searchParams }: { params: Promise<{ modulo: string; categoria: string }>; searchParams: SP }) {
  const p = await requirePage();
  const { modulo, categoria } = await params;
  const mod = moduleBySlug(modulo);
  const category = await prisma.category.findUnique({ where: { code: categoria } });
  if (!mod || !category || category.module !== mod.key) notFound();
  const q = await searchParams;
  const { company, companies } = await activeCompany(p, sp(q, "empresa"));
  const year = spInt(q, "anio") ?? new Date().getFullYear();
  const month = spInt(q, "mes");
  const tab = sp(q, "tab") ?? "documentos";
  const CIcon = categoryIcon(category.code);
  const header = (
    <PageHeader
      title={category.name}
      subtitle={`${mod.name} · ${PERIODICITY_LABELS[category.periodicity]}${category.description ? ` · ${category.description}` : ""}`}
      icon={<CIcon size={26} />}
      breadcrumb={[{ label: mod.name, href: `/modulos/${mod.slug}` }, { label: category.name }]}
      actions={
        <>
          {company && <CompanySelect companies={companies} value={company.id} />}
          <FilterSelect name="anio" value={year} options={Array.from({ length: 5 }, (_, i) => new Date().getFullYear() + 1 - i).map((y) => ({ value: y, label: `Ejercicio ${y}` }))} />
        </>
      }
    />
  );
  if (!company) return <div>{header}<Card><Empty title="Sin empresas disponibles" /></Card></div>;
  const scope = { companyId: company.id, module: category.module, categoryId: category.id, sensitive: category.sensitive };
  if (!can(p, "view", scope))
    return (
      <div>
        {header}
        <Card><Empty icon={<Lock size={22} />} title="Acceso restringido" text="No cuenta con permiso para consultar esta categoría en la empresa seleccionada." /></Card>
      </div>
    );

  const settings = await getSettings();
  const [comp, cc, docs, records, users] = await Promise.all([
    computeCompliance(p, { year, companyIds: [company.id], module: category.module }),
    prisma.companyCategory.findUnique({ where: { companyId_categoryId: { companyId: company.id, categoryId: category.id } }, include: { responsible: true } }),
    prisma.document.findMany({
      where: { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], companyId: company.id, categoryId: category.id, deletedAt: null, ...(category.periodicity === "VIGENCIA" ? {} : { fiscalYear: year }), ...(month ? { month } : {}) },
      include: DOC_INCLUDE,
      orderBy: [{ fiscalYear: "desc" }, { month: "desc" }, { updatedAt: "desc" }],
      take: 300,
    }),
    listRecords(p, { companyId: company.id, categoryId: category.id, year }),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const r = comp.companies[0]?.categories[category.id];
  const canCreate = can(p, "create", scope);
  const validated = records.filter((x) => x.status === "VALIDADO");
  const monthly = Array.from({ length: 12 }, (_, i) => ({ label: MONTHS_SHORT[i], value: validated.filter((x) => x.month === i + 1).reduce((s, x) => s + toNumber(x.amount), 0) }));
  const base = `/modulos/${mod.slug}/${category.code}?empresa=${company.id}&anio=${year}`;
  const tabs = [
    { key: "documentos", label: `Documentos (${docs.length})`, icon: FolderOpen },
    { key: "registros", label: `Registros y movimientos (${records.length})`, icon: ListPlus },
    { key: "indicadores", label: "Indicadores", icon: BarChart3 },
    { key: "configuracion", label: "Configuración", icon: Settings2 },
  ];

  return (
    <div className="space-y-5">
      {header}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-marino">{company.name}</span>
            {r && (r.applies ? <LightPill light={r.light}>Cumplimiento {fmtPct(r.pct)}</LightPill> : <span className="badge bg-slate-100 text-slate-500">No aplica a esta empresa</span>)}
            <span className="text-xs text-slate-500">Responsable: {cc?.responsible?.name ?? "Sin asignar"}</span>
          </div>
          <LightLegend />
        </div>
        {category.periodicity === "MENSUAL" ? (
          <div className="grid grid-cols-4 gap-2 p-4 sm:grid-cols-6 lg:grid-cols-12">
            {MONTHS.map((m, i) => {
              const per = r?.periods.find((x) => x.month === i + 1);
              const light = per?.light ?? "GRIS";
              return (
                <Link key={m} href={`${base}&tab=${tab}${month === i + 1 ? "" : `&mes=${i + 1}`}`} scroll={false} className={cn("rounded-xl border p-2 text-center transition hover:shadow-card", month === i + 1 ? "border-petroleo ring-2 ring-petroleo/20" : "border-slate-200")} title={per ? `${per.reason}${per.deadline ? ` · límite ${fmtDate(per.deadline)}` : ""}` : "No exigible"}>
                  <p className="text-xs font-semibold text-slate-600">{MONTHS_SHORT[i]}</p>
                  <span className={cn("mx-auto mt-1.5 block h-3 w-3 rounded-full", light === "VERDE" ? "bg-institucional" : light === "AMARILLO" ? "bg-amber-400" : light === "ROJO" ? "bg-red-500" : "bg-slate-300")} />
                  <p className="mt-1 truncate text-[10px] text-slate-400">{per?.reason ?? "—"}</p>
                </Link>
              );
            })}
          </div>
        ) : category.periodicity === "TRIMESTRAL" ? (
          <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-4">
            {QUARTERS.map((q) => {
              const per = r?.periods.find((x) => x.month === q.lastMonth);
              const light = per?.light ?? "GRIS";
              return (
                <div key={q.q} className="rounded-xl border border-slate-200 p-3 text-center" title={per ? `${per.reason}${per.deadline ? ` · límite ${fmtDate(per.deadline)}` : ""}` : "No exigible"}>
                  <p className="text-sm font-semibold text-slate-700">{q.label}</p>
                  <span className={cn("mx-auto mt-2 block h-3 w-3 rounded-full", light === "VERDE" ? "bg-institucional" : light === "AMARILLO" ? "bg-amber-400" : light === "ROJO" ? "bg-red-500" : "bg-slate-300")} />
                  <p className="mt-1 text-[11px] text-slate-500">{per ? `${per.reason}${per.deadline ? ` · límite ${fmtDate(per.deadline)}` : ""}` : "Aún no exigible"}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-4 text-sm text-slate-600">
            {r?.periods[0] ? <><LightPill light={r.periods[0].light}>{r.periods[0].reason}</LightPill> {r.periods[0].deadline && <span className="ml-2 text-xs text-slate-500">{category.periodicity === "VIGENCIA" ? "Vigencia" : "Fecha límite"}: {fmtDate(r.periods[0].deadline)}</span>}</> : category.periodicity === "EVENTUAL" ? "Registro por evento: no genera entregables exigibles. Registre cada asunto y su fecha límite de atención en Vigencia para recibir alertas." : "Sin entregables exigibles para el ejercicio seleccionado."}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link key={t.key} href={`${base}${month ? `&mes=${month}` : ""}&tab=${t.key}`} scroll={false} className={cn("chip py-1.5", tab === t.key && "chip-active")}>
            <t.icon size={14} /> {t.label}
          </Link>
        ))}
        {month && <Link href={`${base}&tab=${tab}`} className="chip py-1.5">✕ Quitar filtro {MONTHS[month - 1]}</Link>}
      </div>

      {tab === "documentos" && (
        <Card>
          <CardPlainHead
            title={`Documentos${month ? ` · ${MONTHS[month - 1]} ${year}` : category.periodicity === "VIGENCIA" ? " (todas las vigencias)" : ` · ${year}`}`}
            icon={<FolderOpen size={18} />}
            right={canCreate && <UploadDialog companies={[{ id: company.id, name: company.name }]} categories={[{ id: category.id, name: category.name, module: category.module, periodicity: category.periodicity }]} users={users} defaults={{ companyId: company.id, categoryId: category.id, year, month: month ?? (category.periodicity === "MENSUAL" ? new Date().getMonth() + 1 : category.periodicity === "TRIMESTRAL" ? Math.ceil((new Date().getMonth() + 1) / 3) * 3 : null) }} trigger={<button className="btn btn-primary btn-sm"><Upload size={14} /> Cargar documentos</button>} />}
          />
          <DocumentTable rows={toDocRows(p, docs)} showCompany={false} showCategory={false} />
        </Card>
      )}

      {tab === "registros" && (
        <RecordsPanel
          companyId={company.id}
          categoryId={category.id}
          hasAmounts={category.hasAmounts}
          year={year}
          defaultMonth={month ?? new Date().getMonth() + 1}
          canCreate={canCreate}
          users={users}
          rows={records
            .filter((x) => !month || x.month === month)
            .map((x) => ({
              id: x.id,
              month: x.month,
              concept: x.concept,
              reference: x.reference,
              amount: x.amount == null ? null : toNumber(x.amount),
              status: x.status,
              responsible: x.responsible?.name ?? null,
              createdBy: x.createdBy.name,
              reviewComment: x.reviewComment,
              observations: x.observations,
              isDemo: x.isDemo,
              perms: { edit: can(p, "edit", scope), validate: can(p, "validate", scope), delete: can(p, "delete", scope) },
            }))}
        />
      )}

      {tab === "indicadores" && (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="space-y-4">
            <Kpi label="Total validado en el ejercicio" icon={<BarChart3 size={24} />} value={category.hasAmounts ? fmtMoney(validated.reduce((s, x) => s + toNumber(x.amount), 0)) : String(validated.length)} footer={category.hasAmounts ? "Suma de registros validados" : "Registros validados"} />
            <Kpi label="Registros por validar" icon={<ListPlus size={24} />} tone="ambar" value={String(records.filter((x) => x.status === "EN_REVISION").length)} />
            <Kpi label="Documentos validados" icon={<FolderOpen size={24} />} tone="verde" value={`${docs.filter((d) => d.status === "VALIDADO").length} / ${docs.length}`} />
          </div>
          <Card className="lg:col-span-2">
            <CardPlainHead title="Importes validados por mes" icon={<BarChart3 size={18} />} subtitle={`Ejercicio ${year}`} />
            <div className="p-3">{category.hasAmounts && validated.length ? <SimpleMonthlyBars data={monthly} label={category.name} /> : <Empty title="Sin importes validados" text={category.hasAmounts ? "Capture registros con importe y envíelos a validación." : "Esta categoría no maneja importes."} />}</div>
          </Card>
        </div>
      )}

      {tab === "configuracion" && (
        <CategoryConfigForm
          companyId={company.id}
          categoryId={category.id}
          canEdit={can(p, "authorize", scope)}
          users={users}
          periodicity={category.periodicity}
          initial={{ applies: cc?.applies ?? true, responsibleId: cc?.responsibleId ?? "", dueDay: cc?.dueDay ?? null, notes: cc?.notes ?? "" }}
          defaultDueDay={settings.defaultDueDay}
        />
      )}
    </div>
  );
}
