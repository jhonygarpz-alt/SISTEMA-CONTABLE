import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ClipboardCheck, FileText, ListChecks } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, scopeWhere } from "@/lib/permissions";
import { sp, type SP } from "@/lib/context";
import { toDocRows, DOC_INCLUDE } from "@/lib/view";
import { companyScope, visibleCompanies } from "@/lib/context";
import { CompanySelect } from "@/components/company-select";
import { Card, CardPlainHead, DemoBadge, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { FilterSelect } from "@/components/client-ui";
import { DocumentTable, ReviewActions } from "@/components/documents/document-table";
import { fmtDate, fmtMoney, periodLabel } from "@/lib/format";
import { toNumber } from "@/lib/utils";

export const metadata = { title: "Validaciones" };

export default async function ReviewPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const q = await searchParams;
  const scope = await companyScope(p, sp(q, "empresa"));
  const companyId = scope.all ? undefined : scope.company?.id;
  const view = sp(q, "vista") ?? "pendientes";
  const status = view === "rechazados" ? "RECHAZADO" : "EN_REVISION";
  const action = view === "rechazados" ? "edit" : "validate";
  const [companies, docs, records] = await Promise.all([
    visibleCompanies(p),
    prisma.document.findMany({ where: { AND: [scopeWhere(p, action) as Prisma.DocumentWhereInput], status, deletedAt: null, ...(companyId ? { companyId } : {}) }, include: DOC_INCLUDE, orderBy: { updatedAt: "asc" }, take: 200 }),
    prisma.record.findMany({ where: { AND: [scopeWhere(p, action) as Prisma.RecordWhereInput], status, deletedAt: null, ...(companyId ? { companyId } : {}) }, include: { company: true, category: true, createdBy: true }, orderBy: { updatedAt: "asc" }, take: 200 }),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bandeja de validación"
        subtitle="Información enviada a revisión: valide o rechace. Lo rechazado regresa al responsable para corrección."
        icon={<ClipboardCheck size={26} />}
        actions={
          <>
            <FilterSelect name="vista" value={view} options={[{ value: "pendientes", label: "Pendientes de validar" }, { value: "rechazados", label: "Rechazados por corregir" }]} />
            <CompanySelect companies={companies} value={scope.value} allowAll />
          </>
        }
      />
      <Card>
        <CardPlainHead title={`Documentos (${docs.length})`} icon={<FileText size={18} />} />
        <DocumentTable rows={toDocRows(p, docs)} />
      </Card>
      <Card>
        <CardPlainHead title={`Registros y movimientos (${records.length})`} icon={<ListChecks size={18} />} />
        {records.length ? (
          <div className="scroll-thin overflow-x-auto">
            <table className="table min-w-[900px]">
              <thead><tr><th>Empresa</th><th>Categoría</th><th>Periodo</th><th>Concepto</th><th className="text-right">Importe</th><th>Capturó</th><th>Fecha</th><th>Estatus</th><th className="text-right">Acciones</th></tr></thead>
              <tbody>
                {records.map((r) => {
                  const scope = { companyId: r.companyId, module: r.category.module, categoryId: r.categoryId, sensitive: r.category.sensitive };
                  return (
                    <tr key={r.id}>
                      <td>{r.company.shortName}</td>
                      <td><Link className="hover:underline" href={`/modulos/${r.category.module.toLowerCase()}/${r.category.code}?empresa=${r.companyId}&anio=${r.fiscalYear}&tab=registros`}>{r.category.name}</Link></td>
                      <td className="whitespace-nowrap">{periodLabel(r.fiscalYear, r.month)}</td>
                      <td className="max-w-[240px] truncate">{r.concept} {r.isDemo && <DemoBadge />}{r.reviewComment && <span className="block text-xs text-red-600">{r.reviewComment}</span>}</td>
                      <td className="text-right">{r.amount == null ? "—" : fmtMoney(toNumber(r.amount), true)}</td>
                      <td>{r.createdBy.name}</td>
                      <td className="whitespace-nowrap text-xs">{fmtDate(r.updatedAt)}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td><div className="flex justify-end"><ReviewActions id={r.id} status={r.status} kind="records" perms={{ edit: can(p, "edit", scope), validate: can(p, "validate", scope) }} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Sin registros en esta bandeja" />
        )}
      </Card>
    </div>
  );
}
