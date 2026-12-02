import Link from "next/link";
import { Building2, FolderArchive } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, systemPerms, visibleCompanyIds } from "@/lib/permissions";
import { sp, type SP } from "@/lib/context";
import { computeCompliance } from "@/lib/services/compliance";
import { Card, LightDot, PageHeader, Progress, StatusBadge, Empty } from "@/components/ui";
import { FilterSearch, FilterSelect } from "@/components/client-ui";
import { fmtPct } from "@/lib/format";
import { CompanyForm, CompanyOrderButtons, CompanyStatusButton } from "./company-form";
import { CompanyAvatar } from "@/components/company-logo";

export const metadata = { title: "Empresas" };

export default async function CompaniesPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const q = await searchParams;
  const text = sp(q, "q")?.toLowerCase();
  const status = sp(q, "estatus");
  const ids = visibleCompanyIds(p);
  const [companies, users, comp] = await Promise.all([
    prisma.company.findMany({ where: { ...(ids === "all" ? {} : { id: { in: ids } }), ...(status ? { status: status as "ACTIVA" } : {}) }, orderBy: { number: "asc" }, include: { accountant: true, _count: { select: { documents: { where: { deletedAt: null } } } } } }),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    computeCompliance(p, { year: new Date().getFullYear(), includeInactive: true }),
  ]);
  const rows = companies.filter((c) => !text || [c.name, c.rfc, c.legalRep, c.accountantName, c.accountant?.name].some((v) => v?.toLowerCase().includes(text)));
  const manage = systemPerms.manageCompanies(p);

  return (
    <div>
      <PageHeader title="Catálogo de empresas" subtitle={`${companies.length} empresas administradas · expedientes digitales independientes`} icon={<Building2 size={26} />} actions={manage && <CompanyForm users={users} />} />
      <Card>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 p-3">
          <FilterSearch value={sp(q, "q")} placeholder="Buscar por razón social, RFC o responsable…" />
          <FilterSelect name="estatus" value={status} placeholder="Todos los estatus" options={[{ value: "ACTIVA", label: "Activas" }, { value: "INACTIVA", label: "Inactivas" }]} />
        </div>
        {rows.length ? (
          <div className="scroll-thin overflow-x-auto">
            <table className="table min-w-[1000px]">
              <thead>
                <tr><th>#</th><th>Razón social</th><th>RFC</th><th>Representante legal</th><th>Responsable contable</th><th>Documentos</th><th className="w-44">Cumplimiento {new Date().getFullYear()}</th><th>Estatus</th><th className="text-right">Acciones</th></tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const cc = comp.companies.find((x) => x.id === c.id);
                  return (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          {manage && !text && !status && <CompanyOrderButtons ids={companies.map((x) => x.id)} index={companies.findIndex((x) => x.id === c.id)} />}
                          {c.number}
                        </span>
                      </td>
                      <td>
                        <Link href={`/empresas/${c.id}`} className="flex items-center gap-2.5 font-semibold text-marino hover:underline">
                          <CompanyAvatar id={c.id} name={c.name} logoUpdatedAt={c.logoUpdatedAt?.toISOString() ?? null} size={32} />
                          {c.name}
                        </Link>
                      </td>
                      <td className="font-mono text-xs">{c.rfc ?? <span className="font-sans text-amber-600">Por capturar</span>}</td>
                      <td className="text-slate-600">{c.legalRep ?? "—"}</td>
                      <td className="text-slate-600">{c.accountant?.name ?? c.accountantName ?? "—"}</td>
                      <td>{c._count.documents}</td>
                      <td>
                        <div className="flex items-center gap-2">
                          {cc && <LightDot light={cc.light} />}
                          <div className="flex-1"><Progress value={cc?.pct ?? null} light={cc?.light} /></div>
                          <span className="w-10 text-right text-xs font-semibold">{fmtPct(cc?.pct ?? null)}</span>
                        </div>
                      </td>
                      <td><StatusBadge status={c.status} /></td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Link href={`/empresas/${c.id}`} className="btn btn-outline btn-sm"><FolderArchive size={14} /> Expediente</Link>
                          {manage && <CompanyForm users={users} company={{ id: c.id, name: c.name, shortName: c.shortName, rfc: c.rfc, fiscalAddress: c.fiscalAddress, legalRep: c.legalRep, accountantId: c.accountantId, accountantName: c.accountantName, contactEmail: c.contactEmail, contactPhone: c.contactPhone }} />}
                          {manage && <CompanyStatusButton id={c.id} name={c.name} status={c.status} />}
                          {!manage && can(p, "export", { companyId: c.id }) && null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Sin empresas" />
        )}
      </Card>
    </div>
  );
}
