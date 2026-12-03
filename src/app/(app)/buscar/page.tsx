import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Search, Building2, FileText, CalendarDays, FolderClosed } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { obligationScopeWhere, visibleCompanyIds } from "@/lib/permissions";
import { companyScope, sp, type SP } from "@/lib/context";
import { CompanySelect } from "@/components/company-select";
import { docWhere } from "@/lib/services/documents";
import { Card, CardPlainHead, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { FilterSearch } from "@/components/client-ui";
import { fmtDate, periodLabel } from "@/lib/format";

export const metadata = { title: "Búsqueda" };

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const params = await searchParams;
  const q = (sp(params, "q") ?? "").trim();
  const scope = await companyScope(p, sp(params, "empresa"));
  const only = scope.all ? undefined : scope.company?.id;
  const visible = visibleCompanyIds(p);
  const ids = only ? [only] : visible;
  const [companies, docs, categories, obligations] = q
    ? await Promise.all([
        prisma.company.findMany({ where: { ...(ids === "all" ? {} : { id: { in: ids } }), OR: [{ name: { contains: q, mode: "insensitive" } }, { rfc: { contains: q, mode: "insensitive" } }, { legalRep: { contains: q, mode: "insensitive" } }] }, take: 12 }),
        prisma.document.findMany({ where: docWhere(p, { q, companyId: only }), include: { company: true, category: true }, orderBy: { updatedAt: "desc" }, take: 30 }),
        prisma.category.findMany({ where: { OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] } }),
        prisma.obligation.findMany({ where: { AND: [obligationScopeWhere(p) as Prisma.ObligationWhereInput], ...(only ? { companyId: only } : {}), title: { contains: q, mode: "insensitive" } }, include: { company: true }, orderBy: { dueDate: "desc" }, take: 15 }),
      ])
    : [[], [], [], []];
  const total = companies.length + docs.length + categories.length + obligations.length;
  return (
    <div className="space-y-5">
      <PageHeader title="Búsqueda general" subtitle={`${q ? `${total} resultado(s) para "${q}"` : "Busque documentos, empresas, categorías y obligaciones"} · ${scope.all ? "todas las empresas" : scope.company?.name ?? ""}`}
        actions={<CompanySelect companies={scope.companies} value={scope.value} allowAll />} icon={<Search size={26} />} />
      <Card className="p-3"><FilterSearch value={q} placeholder="Buscar documentos, empresas, cuentas…" /></Card>
      {q && total === 0 && <Card><Empty title="Sin resultados" text="Intente con otro término." /></Card>}
      {companies.length > 0 && (
        <Card>
          <CardPlainHead title="Empresas" icon={<Building2 size={18} />} />
          <ul className="divide-y divide-slate-100">{companies.map((c) => <li key={c.id}><Link href={`/empresas/${c.id}`} className="block px-4 py-2.5 hover:bg-slate-50"><b className="text-marino">{c.name}</b> <span className="text-xs text-slate-500">{c.rfc ?? ""}</span></Link></li>)}</ul>
        </Card>
      )}
      {categories.length > 0 && (
        <Card>
          <CardPlainHead title="Categorías" icon={<FolderClosed size={18} />} />
          <ul className="divide-y divide-slate-100">{categories.map((c) => <li key={c.id}><Link href={`/modulos/${c.module.toLowerCase()}/${c.code}`} className="block px-4 py-2.5 hover:bg-slate-50"><b className="text-marino">{c.name}</b> <span className="text-xs text-slate-500">{c.module}</span></Link></li>)}</ul>
        </Card>
      )}
      {docs.length > 0 && (
        <Card>
          <CardPlainHead title="Documentos" icon={<FileText size={18} />} right={<Link className="btn btn-outline btn-sm" href={`/documentos?q=${encodeURIComponent(q)}`}>Ver todos en el explorador</Link>} />
          <ul className="divide-y divide-slate-100">{docs.map((d) => <li key={d.id}><Link href={`/documentos/${d.id}`} className="flex flex-wrap items-center gap-3 px-4 py-2.5 hover:bg-slate-50"><span className="flex-1 font-medium text-marino">{d.title}</span><span className="text-xs text-slate-500">{d.company.shortName} · {d.category.name} · {periodLabel(d.fiscalYear, d.month)}</span><StatusBadge status={d.status} /></Link></li>)}</ul>
        </Card>
      )}
      {obligations.length > 0 && (
        <Card>
          <CardPlainHead title="Obligaciones" icon={<CalendarDays size={18} />} />
          <ul className="divide-y divide-slate-100">{obligations.map((o) => <li key={o.id}><Link href={`/calendario?fecha=${o.dueDate.toISOString().slice(0, 10)}&obligacion=${o.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50"><span className="flex-1 text-marino">{o.title}</span><span className="text-xs text-slate-500">{o.company?.shortName ?? "General"} · {fmtDate(o.dueDate)}</span><StatusBadge status={o.status} /></Link></li>)}</ul>
        </Card>
      )}
    </div>
  );
}
