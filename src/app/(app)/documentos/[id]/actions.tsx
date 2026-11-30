"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Eye, Upload, Save, Trash2, RotateCcw, Workflow } from "lucide-react";
import { apiFetch, ConfirmButton, useMutation } from "@/components/client-ui";
import { PreviewModal, ReviewActions } from "@/components/documents/document-table";
import { toDateInput } from "@/lib/format";

type Props = {
  doc: { id: string; title: string; status: string; deleted: boolean; responsibleId: string | null; observations: string | null; issuedAt: string | null; expiresAt: string | null; mimeType?: string; fileName?: string; version: number };
  perms: { edit: boolean; validate: boolean; delete: boolean; download: boolean; authorize: boolean };
  users: { id: string; name: string }[];
};

export function DocumentDetailActions({ doc, perms, users }: Props) {
  const { run, busy } = useMutation();
  const router = useRouter();
  const [preview, setPreview] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [comment, setComment] = useState("");
  const [form, setForm] = useState({ title: doc.title, responsibleId: doc.responsibleId ?? "", observations: doc.observations ?? "", issuedAt: toDateInput(doc.issuedAt), expiresAt: toDateInput(doc.expiresAt) });
  const editable = perms.edit && (doc.status !== "VALIDADO" || perms.authorize) && !doc.deleted;

  return (
    <div className="space-y-5">
      <section className="card p-4">
        <h3 className="mb-3 flex items-center gap-2 font-semibold text-marino"><Workflow size={18} className="text-petroleo" /> Flujo de revisión</h3>
        <ol className="mb-4 grid grid-cols-4 gap-1 text-center text-[10px] font-semibold uppercase">
          {["BORRADOR", "EN_REVISION", "VALIDADO"].map((s, i) => {
            const order = { BORRADOR: 0, RECHAZADO: 0, EN_REVISION: 1, VALIDADO: 2 } as Record<string, number>;
            const done = order[doc.status] >= i;
            return <li key={s} className={`col-span-1 rounded-md px-1 py-1.5 ${done ? "bg-institucional text-white" : "bg-slate-100 text-slate-400"}`}>{s === "EN_REVISION" ? "Revisión" : s === "BORRADOR" ? "Captura" : "Validado"}</li>;
          })}
          <li className={`rounded-md px-1 py-1.5 ${doc.status === "RECHAZADO" ? "bg-red-500 text-white" : "bg-slate-100 text-slate-400"}`}>Rechazo</li>
        </ol>
        {!doc.deleted && <ReviewActions id={doc.id} status={doc.status} perms={perms} />}
        {perms.download && (
          <div className="mt-3 flex gap-2">
            <button className="btn btn-outline btn-sm" onClick={() => setPreview(true)}><Eye size={14} /> Vista previa</button>
            <a className="btn btn-outline btn-sm" href={`/api/v1/documents/${doc.id}/download`}><Download size={14} /> Descargar</a>
          </div>
        )}
      </section>

      {editable && (
        <section className="card p-4">
          <h3 className="mb-3 font-semibold text-marino">Datos y asignación</h3>
          <div className="space-y-3">
            <div><label className="label">Título</label><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div>
              <label className="label">Responsable</label>
              <select className="input" value={form.responsibleId} onChange={(e) => setForm({ ...form, responsibleId: e.target.value })}>
                <option value="">— Sin asignar —</option>
                {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="label">Emisión</label><input type="date" className="input" value={form.issuedAt} onChange={(e) => setForm({ ...form, issuedAt: e.target.value })} /></div>
              <div><label className="label">Vigencia</label><input type="date" className="input" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></div>
            </div>
            <div><label className="label">Observaciones</label><textarea className="input min-h-[80px]" value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} /></div>
            <button className="btn btn-dark w-full" disabled={busy} onClick={() => run(() => apiFetch(`/api/v1/documents/${doc.id}`, { method: "PATCH", body: { ...form, responsibleId: form.responsibleId || null, issuedAt: form.issuedAt || null, expiresAt: form.expiresAt || null } }), "Cambios guardados")}>
              <Save size={16} /> Guardar cambios
            </button>
          </div>
        </section>
      )}

      {perms.edit && !doc.deleted && (
        <section className="card p-4">
          <h3 className="mb-1 font-semibold text-marino">Nueva versión</h3>
          <p className="mb-3 text-xs text-slate-500">Al cargar una nueva versión el documento regresa a captura y debe enviarse nuevamente a revisión.</p>
          <input type="file" className="input" accept=".pdf,.xls,.xlsx,.csv,.xml,.doc,.docx,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <input className="input mt-2" placeholder="Comentario de la versión" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button
            className="btn btn-primary mt-2 w-full"
            disabled={!file || busy}
            onClick={async () => {
              const fd = new FormData();
              fd.set("file", file!);
              fd.set("comment", comment);
              const ok = await run(() => apiFetch(`/api/v1/documents/${doc.id}/versions`, { form: fd }), `Versión v${doc.version + 1} cargada`);
              if (ok) {
                setFile(null);
                setComment("");
              }
            }}
          >
            <Upload size={16} /> Cargar versión v{doc.version + 1}
          </button>
        </section>
      )}

      {perms.delete && (
        <section className="card p-4">
          {doc.deleted ? (
            <button className="btn btn-outline w-full" onClick={() => run(() => apiFetch(`/api/v1/documents/${doc.id}/restore`, { method: "POST" }), "Documento restaurado")}><RotateCcw size={16} /> Restaurar desde papelera</button>
          ) : (
            <ConfirmButton className="btn w-full border border-red-200 text-red-600 hover:bg-red-50" message="El documento se enviará a la papelera y podrá recuperarse." onConfirm={async () => { await run(() => apiFetch(`/api/v1/documents/${doc.id}`, { method: "DELETE" }), "Enviado a la papelera"); router.push("/documentos"); }}>
              <Trash2 size={16} /> Enviar a papelera
            </ConfirmButton>
          )}
        </section>
      )}
      {preview && <PreviewModal doc={{ id: doc.id, title: doc.title, mimeType: doc.mimeType, fileName: doc.fileName }} onClose={() => setPreview(false)} />}
    </div>
  );
}
