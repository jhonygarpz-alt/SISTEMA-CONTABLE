"use client";

import { useState } from "react";
import { Plus, Trash2, Save, ListPlus, Settings2 } from "lucide-react";
import { apiFetch, ConfirmButton, Modal, useMutation } from "@/components/client-ui";
import { CardPlainHead, DemoBadge, Empty, StatusBadge } from "@/components/ui";
import { ReviewActions } from "@/components/documents/document-table";
import { MONTHS } from "@/lib/constants";
import { fmtMoney } from "@/lib/format";

type Row = { id: string; month: number; concept: string; reference: string | null; amount: number | null; status: string; responsible: string | null; createdBy: string; reviewComment: string | null; observations: string | null; isDemo: boolean; perms: { edit: boolean; validate: boolean; delete: boolean } };

export function RecordsPanel({ companyId, categoryId, hasAmounts, year, defaultMonth, canCreate, users, rows }: { companyId: string; categoryId: string; hasAmounts: boolean; year: number; defaultMonth: number; canCreate: boolean; users: { id: string; name: string }[]; rows: Row[] }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ month: defaultMonth, concept: "", reference: "", amount: "", responsibleId: "", observations: "", submit: true });
  const { run, busy } = useMutation();
  const total = rows.filter((r) => r.status === "VALIDADO").reduce((s, r) => s + (r.amount ?? 0), 0);

  return (
    <section className="card">
      <CardPlainHead
        title="Registros y movimientos"
        icon={<ListPlus size={18} />}
        subtitle={hasAmounts ? `Total validado: ${fmtMoney(total, true)} · cargos (+) y abonos (−)` : "Registro de información y seguimiento"}
        right={canCreate && <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Plus size={14} /> Nuevo registro</button>}
      />
      {rows.length ? (
        <div className="scroll-thin overflow-x-auto">
          <table className="table min-w-[860px]">
            <thead><tr><th>Mes</th><th>Concepto</th><th>Referencia</th>{hasAmounts && <th className="text-right">Importe</th>}<th>Estatus</th><th>Responsable</th><th>Capturó</th><th className="text-right">Acciones</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="whitespace-nowrap">{MONTHS[r.month - 1]}</td>
                  <td className="max-w-[260px]">
                    <span className="block truncate font-medium text-marino">{r.concept}</span>
                    {r.status === "RECHAZADO" && r.reviewComment && <span className="block text-xs text-red-600">Rechazo: {r.reviewComment}</span>}
                    {r.isDemo && <DemoBadge />}
                  </td>
                  <td className="text-slate-500">{r.reference ?? "—"}</td>
                  {hasAmounts && <td className={`whitespace-nowrap text-right font-semibold ${r.amount != null && r.amount < 0 ? "text-red-600" : ""}`}>{fmtMoney(r.amount, true)}</td>}
                  <td><StatusBadge status={r.status} /></td>
                  <td className="text-slate-600">{r.responsible ?? "—"}</td>
                  <td className="text-slate-600">{r.createdBy}</td>
                  <td>
                    <div className="flex justify-end gap-1">
                      <ReviewActions id={r.id} status={r.status} perms={r.perms} kind="records" compact />
                      {r.perms.delete && (
                        <ConfirmButton className="btn btn-ghost btn-icon text-slate-400 hover:text-red-600" message={`¿Eliminar el registro "${r.concept}"?`} onConfirm={() => run(() => apiFetch(`/api/v1/records/${r.id}`, { method: "DELETE" }), "Registro eliminado")}>
                          <Trash2 size={16} />
                        </ConfirmButton>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty title="Sin registros" text="Capture movimientos e información de la categoría. Sólo los registros validados alimentan los indicadores." />
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Nuevo registro"
        footer={
          <>
            <label className="mr-auto flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 accent-[#80BF42]" checked={f.submit} onChange={(e) => setF({ ...f, submit: e.target.checked })} /> Enviar a revisión</label>
            <button className="btn btn-outline" onClick={() => setOpen(false)}>Cancelar</button>
            <button
              className="btn btn-primary"
              disabled={busy || f.concept.trim().length < 2 || (hasAmounts && f.amount !== "" && isNaN(Number(f.amount)))}
              onClick={async () => {
                const ok = await run(() => apiFetch("/api/v1/records", { body: { companyId, categoryId, fiscalYear: year, month: Number(f.month), concept: f.concept, reference: f.reference || null, amount: hasAmounts && f.amount !== "" ? Number(f.amount) : null, responsibleId: f.responsibleId || null, observations: f.observations || null, submit: f.submit } }), "Registro guardado");
                if (ok) {
                  setOpen(false);
                  setF({ ...f, concept: "", reference: "", amount: "", observations: "" });
                }
              }}
            >
              Guardar
            </button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Mes</label><select className="input" value={f.month} onChange={(e) => setF({ ...f, month: Number(e.target.value) })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m} {year}</option>)}</select></div>
          <div><label className="label">Referencia</label><input className="input" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} placeholder="Póliza, factura, folio…" /></div>
          <div className="sm:col-span-2"><label className="label">Concepto</label><input className="input" value={f.concept} onChange={(e) => setF({ ...f, concept: e.target.value })} /></div>
          {hasAmounts && <div><label className="label">Importe (MXN)</label><input className="input" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="Negativo para abonos" /></div>}
          <div><label className="label">Responsable</label><select className="input" value={f.responsibleId} onChange={(e) => setF({ ...f, responsibleId: e.target.value })}><option value="">— Sin asignar —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
          <div className="sm:col-span-2"><label className="label">Observaciones</label><textarea className="input" value={f.observations} onChange={(e) => setF({ ...f, observations: e.target.value })} /></div>
        </div>
      </Modal>
    </section>
  );
}

export function CategoryConfigForm({ companyId, categoryId, canEdit, users, initial, periodicity, defaultDueDay }: { companyId: string; categoryId: string; canEdit: boolean; users: { id: string; name: string }[]; initial: { applies: boolean; responsibleId: string; dueDay: number | null; notes: string }; periodicity: string; defaultDueDay: number }) {
  const [f, setF] = useState(initial);
  const { run, busy } = useMutation();
  return (
    <section className="card max-w-2xl">
      <CardPlainHead title="Requisito documental de la empresa" icon={<Settings2 size={18} />} subtitle="Define si la categoría es exigible, su responsable y fecha límite" />
      <div className="space-y-4 p-4">
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" disabled={!canEdit} className="h-4 w-4 accent-[#80BF42]" checked={f.applies} onChange={(e) => setF({ ...f, applies: e.target.checked })} />
          <span><b>Aplica a esta empresa</b> — si se desactiva no se considera en el % de cumplimiento</span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Responsable</label><select disabled={!canEdit} className="input" value={f.responsibleId} onChange={(e) => setF({ ...f, responsibleId: e.target.value })}><option value="">— Sin asignar —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
          {(periodicity === "MENSUAL" || periodicity === "TRIMESTRAL") && <div><label className="label">{periodicity === "TRIMESTRAL" ? "Día límite del mes siguiente al trimestre" : "Día límite del mes siguiente"}</label><input disabled={!canEdit} type="number" min={1} max={28} className="input" value={f.dueDay ?? ""} placeholder={`General: ${defaultDueDay}`} onChange={(e) => setF({ ...f, dueDay: e.target.value ? Number(e.target.value) : null })} /></div>}
        </div>
        <div><label className="label">Notas</label><textarea disabled={!canEdit} className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
        {canEdit ? (
          <button className="btn btn-dark" disabled={busy} onClick={() => run(() => apiFetch(`/api/v1/companies/${companyId}/categories`, { method: "PATCH", body: { categoryId, applies: f.applies, responsibleId: f.responsibleId || null, dueDay: f.dueDay, notes: f.notes || null } }), "Configuración guardada")}><Save size={16} /> Guardar</button>
        ) : (
          <p className="text-xs text-slate-500">Se requiere permiso de Autorizar para modificar los requisitos.</p>
        )}
      </div>
    </section>
  );
}
