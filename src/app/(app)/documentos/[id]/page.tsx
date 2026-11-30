import { notFound } from "next/navigation";
import { FileText, History, GitBranch, Info } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { loadDocument, scopeOf } from "@/lib/services/documents";
import { Card, CardPlainHead, DemoBadge, PageHeader, StatusBadge } from "@/components/ui";
import { fmtBytes, fmtDate, periodLabel } from "@/lib/format";
import { AUDIT_ACTION_LABELS } from "@/lib/audit";
import { DocumentDetailActions } from "./actions";
import { CsfPanel } from "./csf-panel";
import { razonSocialCompleta, type CsfData } from "@/lib/csf";
import { systemPerms } from "@/lib/permissions";
import { MODULES } from "@/lib/constants";

export const metadata = { title: "Documento" };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const p = await requirePage();
  const { id } = await params;
  const doc = await loadDocument(id, { includeDeleted: true }).catch(() => null);
  if (!doc) notFound();
  const scope = scopeOf(doc);
  if (!can(p, "view", scope)) notFound();
  const [logs, users] = await Promise.all([
    prisma.auditLog.findMany({ where: { entityId: id }, orderBy: { createdAt: "desc" }, include: { user: { select: { name: true } } }, take: 50 }),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const perms = { edit: can(p, "edit", scope), validate: can(p, "validate", scope), delete: can(p, "delete", scope), download: can(p, "download", scope), authorize: can(p, "authorize", scope) };
  const mod = MODULES.find((m) => m.key === doc.category.module)!;
  const v = doc.versions[0];

  return (
    <div>
      <PageHeader
        title={doc.title}
        icon={<FileText size={26} />}
        breadcrumb={[
          { label: "Documentos", href: "/documentos" },
          { label: doc.company.shortName, href: `/documentos?empresa=${doc.companyId}` },
          { label: String(doc.fiscalYear), href: `/documentos?empresa=${doc.companyId}&anio=${doc.fiscalYear}` },
          { label: mod.name, href: `/documentos?empresa=${doc.companyId}&anio=${doc.fiscalYear}&modulo=${mod.slug}` },
          { label: doc.category.name, href: `/documentos?empresa=${doc.companyId}&anio=${doc.fiscalYear}&modulo=${mod.slug}&categoria=${doc.categoryId}` },
        ]}
        subtitle={`${doc.company.name} · ${doc.category.name} · ${periodLabel(doc.fiscalYear, doc.month)}`}
      />
      {doc.deletedAt && <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">Este documento está en la papelera desde {fmtDate(doc.deletedAt, true)}.</p>}
      {doc.status === "RECHAZADO" && doc.reviewComment && (
        <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700"><b>Rechazado por {doc.reviewedBy?.name}:</b> {doc.reviewComment}. Corrija (cargue una nueva versión si aplica) y vuelva a enviar a revisión.</p>
      )}
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Card>
            <CardPlainHead title="Información del documento" icon={<Info size={18} />} right={<div className="flex items-center gap-2"><StatusBadge status={doc.status} />{doc.isDemo && <DemoBadge />}</div>} />
            <dl className="grid gap-x-6 gap-y-3 p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Empresa", doc.company.name],
                ["Módulo / categoría", `${mod.name} · ${doc.category.name}`],
                ["Periodo", periodLabel(doc.fiscalYear, doc.month)],
                ["Responsable", doc.responsible?.name ?? "Sin asignar"],
                ["Cargado por", doc.uploadedBy.name],
                ["Fecha de carga", fmtDate(doc.createdAt, true)],
                ["Última actualización", fmtDate(doc.updatedAt, true)],
                ["Fecha de emisión", fmtDate(doc.issuedAt)],
                ["Vigencia", fmtDate(doc.expiresAt)],
                ["Revisado por", doc.reviewedBy ? `${doc.reviewedBy.name} · ${fmtDate(doc.reviewedAt, true)}` : "—"],
                ["Versión actual", `v${doc.currentVersion}`],
                ["Archivo", v ? `${v.fileName} (${fmtBytes(v.size)})` : "—"],
              ].map(([k, val]) => (
                <div key={k}>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{k}</dt>
                  <dd className="mt-0.5 break-words text-slate-700">{val}</dd>
                </div>
              ))}
              {doc.observations && (
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">Observaciones</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-slate-700">{doc.observations}</dd>
                </div>
              )}
            </dl>
          </Card>
          {(() => {
            const csf = (doc.metadata as { csf?: CsfData } | null)?.csf;
            return csf ? <CsfPanel docId={id} csf={csf} fullName={razonSocialCompleta(csf)} company={{ name: doc.company.name, rfc: doc.company.rfc, fiscalAddress: doc.company.fiscalAddress }} canApply={!doc.deletedAt && (systemPerms.manageCompanies(p) || can(p, "authorize", { companyId: doc.companyId, module: "FISCAL" }))} /> : null;
          })()}
          <Card>
            <CardPlainHead title="Control de versiones" icon={<GitBranch size={18} />} />
            <table className="table">
              <thead><tr><th>Versión</th><th>Archivo</th><th>Cargado por</th><th>Fecha</th><th>Comentario</th><th className="text-right">SHA-256</th><th /></tr></thead>
              <tbody>
                {doc.versions.map((x) => (
                  <tr key={x.id}>
                    <td className="font-semibold">v{x.version}</td>
                    <td className="max-w-[220px] truncate">{x.fileName} <span className="text-xs text-slate-400">· {fmtBytes(x.size)}</span></td>
                    <td>{x.uploadedBy.name}</td>
                    <td className="whitespace-nowrap text-xs">{fmtDate(x.createdAt, true)}</td>
                    <td className="text-xs text-slate-500">{x.comment ?? "—"}</td>
                    <td className="text-right font-mono text-[10px] text-slate-400" title={x.sha256}>{x.sha256.slice(0, 12)}…</td>
                    <td className="text-right">{perms.download && <a className="btn btn-ghost btn-sm" href={`/api/v1/documents/${id}/download?v=${x.version}`}>Descargar</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card>
            <CardPlainHead title="Historial de modificaciones" icon={<History size={18} />} />
            <ol className="relative space-y-4 border-l-2 border-slate-100 py-4 pl-6 pr-4 ml-4">
              {logs.map((l) => (
                <li key={l.id} className="relative">
                  <span className="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-white bg-institucional ring-2 ring-institucional/30" />
                  <p className="text-sm text-slate-700"><b className="text-marino">{AUDIT_ACTION_LABELS[l.action] ?? l.action}</b> · {l.summary}</p>
                  <p className="text-xs text-slate-400">{l.user?.name ?? "Sistema"} · {fmtDate(l.createdAt, true)}</p>
                </li>
              ))}
              {!logs.length && <li className="text-sm text-slate-400">Sin movimientos registrados (documento cargado mediante datos iniciales).</li>}
            </ol>
          </Card>
        </div>
        <DocumentDetailActions
          doc={{ id, title: doc.title, status: doc.status, deleted: !!doc.deletedAt, responsibleId: doc.responsibleId, observations: doc.observations, issuedAt: doc.issuedAt?.toISOString() ?? null, expiresAt: doc.expiresAt?.toISOString() ?? null, mimeType: v?.mimeType, fileName: v?.fileName, version: doc.currentVersion }}
          perms={perms}
          users={users}
        />
      </div>
    </div>
  );
}
