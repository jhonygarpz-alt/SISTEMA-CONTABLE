import Link from "next/link";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { Building2, Download, Grid3x3, History, FileText, CalendarClock, Info } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, scopeWhere, systemPerms } from "@/lib/permissions";
import { sp, spInt, type SP } from "@/lib/context";
import { computeCompliance } from "@/lib/services/compliance";
import { toDocRows, DOC_INCLUDE } from "@/lib/view";
import { Card, CardPlainHead, Empty, LightDot, LightLegend, LightPill, PageHeader, Progress, StatusBadge } from "@/components/ui";
import { FilterSelect } from "@/components/client-ui";
import { DocumentTable } from "@/components/documents/document-table";
import { MODULES, MONTHS_SHORT } from "@/lib/constants";
import { daysUntil, fmtDate, fmtPct } from "@/lib/format";
import { AUDIT_ACTION_LABELS } from "@/lib/audit";
import { cn } from "@/lib/utils";
import { CompanyForm } from "../company-form";
import { CompanyAvatar, CompanyLogoField } from "@/components/company-logo";

export default async function CompanyFilePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const p = await requirePage();
  const { id } = await params;
  if (!can(p, "view", { companyId: id })) notFound();
  const q = await searchParams;
  const year = spInt(q, "anio") ?? new Date().getFullYear();
  const tab = sp(q, "tab") ?? "cumplimiento";
  const company = await prisma.company.findUnique({ where: { id }, include: { accountant: true } });
  if (!company) notFound();
  const [comp, docs, logs, obligations, users, docCount] = await Promise.all([
    computeCompliance(p, { year, companyIds: [id], includeInactive: true }),
    tab === "documentos" ? prisma.document.findMany({ where: { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], companyId: id, deletedAt: null }, include: DOC_INCLUDE, orderBy: { updatedAt: "desc" }, take: 50 }) : Promise.resolve([]),
    tab === "historial" ? prisma.auditLog.findMany({ where: { companyId: id }, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true } } } }) : Promise.resolve([]),
    tab === "obligaciones" ? prisma.obligation.findMany({ where: { companyId: id, fiscalYear: year }, orderBy: { dueDate: "asc" }, include: { responsible: true } }) : Promise.resolve([]),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.document.count({ where: { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], companyId: id, deletedAt: null } }),
  ]);
  const c = comp.companies[0];
  const base = `/empresas/${id}?anio=${year}`;
  const tabs = [
    { key: "cumplimiento", label: "Semáforo de cumplimiento", icon: Grid3x3 },
    { key: "documentos", label: `Documentos (${docCount})`, icon: FileText },
    { key: "obligaciones", label: "Obligaciones", icon: CalendarClock },
    { key: "historial", label: "Historial de movimientos", icon: History },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={company.name}
        subtitle={`Expediente digital · Empresa ${company.number}`}
        icon={company.logoUpdatedAt ? <CompanyAvatar id={company.id} name={company.name} logoUpdatedAt={company.logoUpdatedAt.toISOString()} size={40} /> : <Building2 size={26} />}
        breadcrumb={[{ label: "Empresas", href: "/empresas" }, { label: company.shortName }]}
        actions={
          <>
            <FilterSelect name="anio" value={year} options={Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i).map((y) => ({ value: y, label: `Ejercicio ${y}` }))} />
            {can(p, "export", { companyId: id }) && <a className="btn btn-dark" href={`/api/v1/companies/${id}/export?anio=${year}`}><Download size={16} /> Exportar expediente {year}</a>}
            {systemPerms.manageCompanies(p) && <CompanyForm users={users} company={{ id: company.id, name: company.name, shortName: company.shortName, rfc: company.rfc, fiscalAddress: company.fiscalAddress, legalRep: company.legalRep, accountantId: company.accountantId, accountantName: company.accountantName, contactEmail: company.contactEmail, contactPhone: company.contactPhone }} />}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardPlainHead title="Datos generales" icon={<Info size={18} />} right={<StatusBadge status={company.status} />} />
          <div className="border-b border-slate-100 px-4 py-4">
            <p className="label">Logotipo de la empresa</p>
            <CompanyLogoField id={company.id} name={company.name} logoUpdatedAt={company.logoUpdatedAt?.toISOString() ?? null} canEdit={systemPerms.manageCompanies(p) || can(p, "authorize", { companyId: id })} />
          </div>
          <dl className="space-y-2.5 p-4 text-sm">
            {[
              ["Razón social", company.name],
              ["RFC", company.rfc ?? "Por capturar"],
              ["Domicilio fiscal", company.fiscalAddress ?? "Por capturar"],
              ["Representante legal", company.legalRep ?? "—"],
              ["Responsable contable", company.accountant?.name ?? company.accountantName ?? "—"],
              ["Contacto", [company.contactEmail, company.contactPhone].filter(Boolean).join(" · ") || "—"],
              ["Alta en el sistema", fmtDate(company.createdAt)],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[140px_1fr] gap-2"><dt className="text-slate-400">{k}</dt><dd className="text-slate-700">{v}</dd></div>
            ))}
          </dl>
        </Card>
        <Card>
          <CardPlainHead title={`Cumplimiento documental ${year}`} icon={<Grid3x3 size={18} />} right={c && <LightPill light={c.light}>{fmtPct(c.pct)}</LightPill>} />
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
            {MODULES.map((m) => (
              <Link key={m.key} href={`/modulos/${m.slug}?empresa=${id}&anio=${year}`} className="rounded-xl border border-slate-200 p-4 transition hover:border-institucional hover:shadow-card">
                <p className="text-sm font-semibold text-marino">{m.name}</p>
                <p className="mt-1 text-2xl font-bold text-marino">{fmtPct(c?.byModule[m.key].pct ?? null)}</p>
                <Progress value={c?.byModule[m.key].pct ?? null} light={c?.byModule[m.key].light} />
                <p className="mt-1.5 text-xs text-slate-500">{c?.byModule[m.key].fulfilled} de {c?.byModule[m.key].required} validados</p>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Link key={t.key} href={`${base}&tab=${t.key}`} scroll={false} className={cn("chip py-1.5", tab === t.key && "chip-active")}><t.icon size={14} /> {t.label}</Link>
        ))}
      </div>

      {tab === "cumplimiento" && c && (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-marino">Semáforo por categoría y periodo · {year}</p>
            <LightLegend />
          </div>
          <div className="scroll-thin overflow-x-auto">
            <table className="table text-xs">
              <thead>
                <tr><th>Módulo</th><th>Categoría</th>{MONTHS_SHORT.map((m) => <th key={m} className="text-center">{m}</th>)}<th className="text-center">Anual / Vigencia</th><th className="text-right">%</th></tr>
              </thead>
              <tbody>
                {comp.categories.map((cat) => {
                  const r = c.categories[cat.id];
                  if (!r) return null;
                  const mod = MODULES.find((m) => m.key === cat.module)!;
                  return (
                    <tr key={cat.id} className={cn(!r.applies && "opacity-40")}>
                      <td className="text-slate-400">{mod.name}</td>
                      <td><Link className="font-medium text-marino hover:underline" href={`/modulos/${mod.slug}/${cat.code}?empresa=${id}&anio=${year}`}>{cat.name}</Link></td>
                      {Array.from({ length: 12 }, (_, i) => {
                        const per = cat.periodicity === "MENSUAL" || cat.periodicity === "TRIMESTRAL" ? r.periods.find((x) => x.month === i + 1) : null;
                        return <td key={i} className="text-center">{per ? <LightDot light={per.light} title={`${MONTHS_SHORT[i]}: ${per.reason}`} /> : <span className="text-slate-200">·</span>}</td>;
                      })}
                      <td className="text-center">{cat.periodicity !== "MENSUAL" && cat.periodicity !== "TRIMESTRAL" && r.periods[0] ? <LightPill light={r.periods[0].light}>{r.periods[0].reason}</LightPill> : ""}</td>
                      <td className="text-right font-semibold">{r.applies ? fmtPct(r.pct) : "N/A"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {tab === "documentos" && (
        <Card>
          <CardPlainHead title="Documentos recientes" icon={<FileText size={18} />} right={<Link className="btn btn-outline btn-sm" href={`/documentos?empresa=${id}`}>Abrir en explorador</Link>} />
          <DocumentTable rows={toDocRows(p, docs)} showCompany={false} />
        </Card>
      )}
      {tab === "obligaciones" && (
        <Card>
          <CardPlainHead title={`Obligaciones ${year}`} icon={<CalendarClock size={18} />} right={<Link className="btn btn-outline btn-sm" href="/calendario">Calendario</Link>} />
          {obligations.length ? (
            <table className="table">
              <thead><tr><th>Fecha límite</th><th>Obligación</th><th>Responsable</th><th>Presentada</th><th>Estatus</th></tr></thead>
              <tbody>
                {obligations.map((o) => {
                  const d = daysUntil(o.dueDate);
                  return (
                    <tr key={o.id}>
                      <td>{fmtDate(o.dueDate)}</td>
                      <td>{o.title}</td>
                      <td>{o.responsible?.name ?? "—"}</td>
                      <td>{fmtDate(o.presentedAt)}</td>
                      <td>{o.status === "PENDIENTE" ? <LightPill light={d < 0 ? "ROJO" : d <= 7 ? "AMARILLO" : "GRIS"}>{d < 0 ? "Atrasada" : "Pendiente"}</LightPill> : <StatusBadge status={o.status} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <Empty title="Sin obligaciones registradas" text="Genérelas desde el módulo Fiscal." />
          )}
        </Card>
      )}
      {tab === "historial" && (
        <Card>
          <CardPlainHead title="Historial de movimientos" icon={<History size={18} />} />
          {logs.length ? (
            <table className="table">
              <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}><td className="whitespace-nowrap text-xs">{fmtDate(l.createdAt, true)}</td><td>{l.user?.name ?? "Sistema"}</td><td>{AUDIT_ACTION_LABELS[l.action] ?? l.action}</td><td className="text-slate-600">{l.summary}</td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="Sin movimientos" />
          )}
        </Card>
      )}
    </div>
  );
}
