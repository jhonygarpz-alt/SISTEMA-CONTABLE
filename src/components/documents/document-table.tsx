"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, Eye, Send, CheckCircle2, XCircle, Trash2, RotateCcw, FileText, FileSpreadsheet, FileImage, FileCode2, Archive, Flame } from "lucide-react";
import { Modal, apiFetch, useMutation, ConfirmButton } from "../client-ui";
import { StatusBadge, DemoBadge, Empty } from "../ui";
import { fmtBytes, fmtDate, periodLabel } from "@/lib/format";
import { cn } from "@/lib/utils";

export type DocRow = {
  id: string;
  title: string;
  company: string;
  category: string;
  module: string;
  fiscalYear: number;
  month: number | null;
  status: string;
  fileName?: string;
  mimeType?: string;
  size?: number;
  version?: number;
  responsible?: string | null;
  uploadedBy?: string;
  updatedAt: string;
  expiresAt?: string | null;
  isDemo?: boolean;
  deleted?: boolean;
  perms: { edit: boolean; validate: boolean; delete: boolean; download: boolean; authorize: boolean };
};

export function fileIcon(mime?: string) {
  if (!mime) return FileText;
  if (mime.includes("sheet") || mime.includes("excel") || mime.includes("csv")) return FileSpreadsheet;
  if (mime.startsWith("image/")) return FileImage;
  if (mime.includes("xml")) return FileCode2;
  return FileText;
}

export function PreviewModal({ doc, onClose }: { doc: { id: string; title: string; mimeType?: string; fileName?: string; version?: number } | null; onClose: () => void }) {
  if (!doc) return null;
  const url = `/api/v1/documents/${doc.id}/download?inline=1${doc.version ? `&v=${doc.version}` : ""}`;
  const m = doc.mimeType ?? "";
  const previewable = m === "application/pdf" || m.startsWith("image/") || m.includes("xml") || m === "text/csv";
  return (
    <Modal open onClose={onClose} title={doc.title} size="xl" footer={<a className="btn btn-primary" href={url.replace("inline=1", "inline=0")}><Download size={16} /> Descargar</a>}>
      {previewable ? (
        m.startsWith("image/") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={doc.title} className="mx-auto max-h-[70vh] rounded-lg" />
        ) : (
          <iframe src={url} title={doc.title} className="h-[70vh] w-full rounded-lg border" />
        )
      ) : (
        <Empty title="Vista previa no disponible" text={`Los archivos ${doc.fileName?.split(".").pop()?.toUpperCase()} (Word/Excel) se consultan descargándolos.`} />
      )}
    </Modal>
  );
}

export function ReviewActions({ id, status, perms, kind = "documents", compact = false }: { id: string; status: string; perms: { edit: boolean; validate: boolean }; kind?: "documents" | "records"; compact?: boolean }) {
  const { run, busy } = useMutation();
  const [reject, setReject] = useState(false);
  const [comment, setComment] = useState("");
  const go = (action: string, c?: string) => run(() => apiFetch(`/api/v1/${kind}/${id}/transition`, { body: { action, comment: c } }), action === "submit" ? "Enviado a revisión" : action === "validate" ? "Información validada" : "Información rechazada y devuelta al responsable");
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {perms.edit && ["BORRADOR", "RECHAZADO"].includes(status) && (
        <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => go("submit")} title="Enviar a revisión">
          <Send size={14} /> {!compact && "Enviar a revisión"}
        </button>
      )}
      {perms.validate && status === "EN_REVISION" && (
        <>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => go("validate")} title="Validar">
            <CheckCircle2 size={14} /> {!compact && "Validar"}
          </button>
          <button className="btn btn-sm border border-red-200 bg-white text-red-600 hover:bg-red-50" disabled={busy} onClick={() => setReject(true)} title="Rechazar">
            <XCircle size={14} /> {!compact && "Rechazar"}
          </button>
        </>
      )}
      <Modal
        open={reject}
        onClose={() => setReject(false)}
        title="Rechazar información"
        size="sm"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setReject(false)}>Cancelar</button>
            <button className="btn btn-danger" disabled={!comment.trim() || busy} onClick={async () => { await go("reject", comment); setReject(false); setComment(""); }}>Rechazar y devolver</button>
          </>
        }
      >
        <label className="label">Motivo del rechazo (se notifica al responsable)</label>
        <textarea className="input min-h-[100px]" value={comment} onChange={(e) => setComment(e.target.value)} autoFocus placeholder="Describa las correcciones requeridas…" />
      </Modal>
    </div>
  );
}

export function DocumentTable({ rows, showCompany = true, showCategory = true, trash = false }: { rows: DocRow[]; showCompany?: boolean; showCategory?: boolean; trash?: boolean }) {
  const [sel, setSel] = useState<string[]>([]);
  const [preview, setPreview] = useState<DocRow | null>(null);
  const { run, busy } = useMutation();
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  async function bulkDownload() {
    const res = await fetch("/api/v1/documents/bulk-download", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: sel }) });
    if (!res.ok) return alert((await res.json()).error);
    const blob = await res.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `documentos-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  if (!rows.length) return <Empty title={trash ? "La papelera está vacía" : "Sin documentos"} text={trash ? undefined : "No hay documentos para los filtros seleccionados."} />;

  return (
    <div>
      {sel.length > 0 && !trash && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-petroleo-50/60 px-4 py-2 text-sm">
          <span className="font-semibold text-marino">{sel.length} seleccionado(s)</span>
          <button className="btn btn-dark btn-sm" onClick={bulkDownload}><Archive size={14} /> Descargar ZIP</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setSel([])}>Limpiar selección</button>
        </div>
      )}
      <div className="scroll-thin overflow-x-auto">
        <table className="table min-w-[900px]">
          <thead>
            <tr>
              {!trash && (
                <th className="w-8">
                  <input type="checkbox" aria-label="Seleccionar todo" className="accent-[#084461]" checked={sel.length === rows.length} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} />
                </th>
              )}
              <th>Documento</th>
              {showCompany && <th>Empresa</th>}
              {showCategory && <th>Categoría</th>}
              <th>Periodo</th>
              <th>Estatus</th>
              <th>Responsable</th>
              <th>Actualizado</th>
              <th className="text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const Icon = fileIcon(r.mimeType);
              return (
                <tr key={r.id} className={cn(sel.includes(r.id) && "bg-petroleo-50/60")}>
                  {!trash && (
                    <td>
                      <input type="checkbox" aria-label={`Seleccionar ${r.title}`} className="accent-[#084461]" checked={sel.includes(r.id)} onChange={() => toggle(r.id)} />
                    </td>
                  )}
                  <td className="max-w-[320px]">
                    <div className="flex items-center gap-2.5">
                      <Icon size={20} className="shrink-0 text-petroleo" />
                      <div className="min-w-0">
                        <Link href={`/documentos/${r.id}`} className="block truncate font-medium text-marino hover:underline">{r.title}</Link>
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-400">
                          <span className="max-w-[180px] truncate">{r.fileName}</span> {r.size ? `· ${fmtBytes(r.size)}` : ""} {r.version && r.version > 1 ? `· v${r.version}` : ""} {r.isDemo && <DemoBadge />}
                        </span>
                      </div>
                    </div>
                  </td>
                  {showCompany && <td className="whitespace-nowrap text-slate-600">{r.company}</td>}
                  {showCategory && <td className="text-slate-600">{r.category}</td>}
                  <td className="whitespace-nowrap text-slate-600">{periodLabel(r.fiscalYear, r.month)}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="whitespace-nowrap text-slate-600">{r.responsible ?? "—"}</td>
                  <td className="whitespace-nowrap text-xs text-slate-500">{fmtDate(r.updatedAt)}</td>
                  <td>
                    <div className="flex items-center justify-end gap-1">
                      {trash ? (
                        <>
                          {r.perms.delete && <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => run(() => apiFetch(`/api/v1/documents/${r.id}/restore`, { method: "POST" }), "Documento restaurado")}><RotateCcw size={14} /> Restaurar</button>}
                          {r.perms.authorize && (
                            <ConfirmButton className="btn btn-sm text-red-600 hover:bg-red-50" message={`"${r.title}" y todas sus versiones se eliminarán de forma permanente. Esta acción no se puede deshacer.`} onConfirm={() => run(() => apiFetch(`/api/v1/documents/${r.id}?permanent=1`, { method: "DELETE" }), "Eliminado definitivamente")}>
                              <Flame size={14} /> Eliminar
                            </ConfirmButton>
                          )}
                        </>
                      ) : (
                        <>
                          <ReviewActions id={r.id} status={r.status} perms={r.perms} compact />
                          {r.perms.download && (
                            <>
                              <button className="btn btn-ghost btn-icon" title="Vista previa" onClick={() => setPreview(r)}><Eye size={16} /></button>
                              <a className="btn btn-ghost btn-icon" title="Descargar" href={`/api/v1/documents/${r.id}/download`}><Download size={16} /></a>
                            </>
                          )}
                          {r.perms.delete && (
                            <ConfirmButton className="btn btn-ghost btn-icon text-slate-400 hover:text-red-600" message={`¿Enviar "${r.title}" a la papelera? Podrá recuperarlo después.`} onConfirm={() => run(() => apiFetch(`/api/v1/documents/${r.id}`, { method: "DELETE" }), "Enviado a la papelera")}>
                              <Trash2 size={16} />
                            </ConfirmButton>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <PreviewModal doc={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
