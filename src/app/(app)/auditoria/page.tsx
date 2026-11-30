import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { ScrollText } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { sp, spInt, type SP } from "@/lib/context";
import { AUDIT_ACTION_LABELS } from "@/lib/audit";
import { Card, PageHeader, Empty } from "@/components/ui";
import { FilterDate, FilterSearch, FilterSelect, Pager } from "@/components/client-ui";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Bitácora de auditoría" };

export default async function AuditPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  if (!systemPerms.viewAudit(p)) notFound();
  const q = await searchParams;
  const page = spInt(q, "page") ?? 1;
  const pageSize = 50;
  const where: Prisma.AuditLogWhereInput = {
    ...(sp(q, "usuario") ? { userId: sp(q, "usuario") } : {}),
    ...(sp(q, "accion") ? { action: sp(q, "accion") } : {}),
    ...(sp(q, "entidad") ? { entity: sp(q, "entidad") } : {}),
    ...(sp(q, "empresa") ? { companyId: sp(q, "empresa") } : {}),
    ...(sp(q, "q") ? { summary: { contains: sp(q, "q"), mode: "insensitive" } } : {}),
    ...(sp(q, "desde") || sp(q, "hasta") ? { createdAt: { ...(sp(q, "desde") ? { gte: new Date(sp(q, "desde")!) } : {}), ...(sp(q, "hasta") ? { lte: new Date(`${sp(q, "hasta")}T23:59:59`) } : {}) } } : {}),
  };
  const [total, logs, users, companies, entities] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize, include: { user: { select: { name: true, email: true } } } }),
    prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.company.findMany({ select: { id: true, shortName: true }, orderBy: { number: "asc" } }),
    prisma.auditLog.findMany({ distinct: ["entity"], select: { entity: true } }),
  ]);
  return (
    <div>
      <PageHeader title="Bitácora de auditoría" subtitle="Registro inalterable de accesos y operaciones (sólo lectura)" icon={<ScrollText size={26} />} actions={<a className="btn btn-dark" href="/api/v1/reports/historial-movimientos?format=xlsx">Exportar a Excel</a>} />
      <Card>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <FilterSearch value={sp(q, "q")} placeholder="Buscar en el detalle…" />
          <FilterSelect name="usuario" value={sp(q, "usuario")} placeholder="Todos los usuarios" options={users.map((u) => ({ value: u.id, label: u.name }))} />
          <FilterSelect name="accion" value={sp(q, "accion")} placeholder="Todas las acciones" options={Object.entries(AUDIT_ACTION_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
          <FilterSelect name="entidad" value={sp(q, "entidad")} placeholder="Todas las entidades" options={entities.map((e) => ({ value: e.entity, label: e.entity }))} />
          <FilterSelect name="empresa" value={sp(q, "empresa")} placeholder="Todas las empresas" options={companies.map((c) => ({ value: c.id, label: c.shortName }))} />
          <FilterDate name="desde" label="Desde" value={sp(q, "desde")} />
          <FilterDate name="hasta" label="Hasta" value={sp(q, "hasta")} />
        </div>
        {logs.length ? (
          <div className="scroll-thin overflow-x-auto">
            <table className="table min-w-[1000px]">
              <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Empresa</th><th>Detalle</th><th>IP</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap text-xs">{fmtDate(l.createdAt, true)}</td>
                    <td><p className="text-sm">{l.user?.name ?? "Sistema"}</p><p className="text-[11px] text-slate-400">{l.user?.email}</p></td>
                    <td><span className={`badge ${["LOGIN_FALLIDO", "ELIMINAR", "PURGAR", "RECHAZAR", "VER_SECRETO"].includes(l.action) ? "bg-red-100 text-red-700" : l.action === "VALIDAR" ? "bg-institucional-100 text-institucional-700" : "bg-petroleo-50 text-petroleo"}`}>{AUDIT_ACTION_LABELS[l.action] ?? l.action}</span></td>
                    <td className="text-slate-600">{l.entity}</td>
                    <td className="text-slate-600">{companies.find((c) => c.id === l.companyId)?.shortName ?? "—"}</td>
                    <td className="max-w-[420px] text-slate-700">{l.summary}</td>
                    <td className="font-mono text-[11px] text-slate-400">{l.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="Sin registros" />
        )}
        <Pager page={page} pageSize={pageSize} total={total} />
      </Card>
    </div>
  );
}
