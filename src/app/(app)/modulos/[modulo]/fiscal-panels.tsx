"use client";

import { useState } from "react";
import { CalendarPlus, KeyRound, Lock, Plus, ShieldCheck, Trash2, Eye } from "lucide-react";
import { apiFetch, ConfirmButton, Modal, useMutation, useToast } from "@/components/client-ui";
import { CardPlainHead, DemoBadge, Empty, LightPill } from "@/components/ui";
import { daysUntil, fmtDate } from "@/lib/format";

export function GenerateCalendarButton({ companyId, year }: { companyId: string; year: number }) {
  const { run, busy } = useMutation();
  return (
    <button className="btn btn-dark btn-sm" disabled={busy} onClick={() => run(async () => { const r = await apiFetch<{ created: number }>(`/api/v1/companies/${companyId}/calendar`, { body: { year } }); return r; }, `Calendario fiscal ${year} generado`)}>
      <CalendarPlus size={14} /> Generar calendario {year}
    </button>
  );
}

type Cred = { id: string; type: string; label: string; serialNumber: string | null; validFrom: string | null; validTo: string | null; hasSecret: boolean; notes: string | null; isDemo: boolean };

export function CredentialsPanel({ companyId, rows, canCreate, canAuthorize, canDelete }: { companyId: string; rows: Cred[]; canCreate: boolean; canAuthorize: boolean; canDelete: boolean }) {
  const [open, setOpen] = useState(false);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [f, setF] = useState({ type: "EFIRMA", label: "", serialNumber: "", validFrom: "", validTo: "", secret: "", notes: "" });
  const { run, busy } = useMutation();
  const toast = useToast();

  async function reveal(id: string) {
    try {
      const r = await apiFetch<{ secret: string }>(`/api/v1/credentials/${id}/reveal`, { method: "POST" });
      setRevealed((s) => ({ ...s, [id]: r.secret }));
      setTimeout(() => setRevealed((s) => { const n = { ...s }; delete n[id]; return n; }), 20000);
    } catch (e) {
      toast("error", (e as Error).message);
    }
  }

  return (
    <section className="card">
      <CardPlainHead
        title="Certificados y credenciales fiscales"
        icon={<ShieldCheck size={18} />}
        subtitle="FIEL, e.firma, CSD y CIEC · los datos confidenciales se guardan cifrados (AES-256-GCM)"
        right={canCreate && <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}><Plus size={14} /> Registrar</button>}
      />
      {rows.length ? (
        <div className="scroll-thin overflow-x-auto">
          <table className="table">
            <thead><tr><th>Tipo</th><th>Descripción</th><th>No. de serie</th><th>Vigencia</th><th>Estatus</th><th>Dato cifrado</th><th /></tr></thead>
            <tbody>
              {rows.map((c) => {
                const d = c.validTo ? daysUntil(c.validTo) : null;
                return (
                  <tr key={c.id}>
                    <td className="font-semibold text-marino">{c.type}</td>
                    <td>{c.label} {c.isDemo && <DemoBadge />}</td>
                    <td className="font-mono text-xs">{c.serialNumber ?? "—"}</td>
                    <td className="whitespace-nowrap">{fmtDate(c.validFrom)} – {fmtDate(c.validTo)}</td>
                    <td>{d == null ? <span className="text-slate-400">—</span> : <LightPill light={d < 0 ? "ROJO" : d <= 30 ? "AMARILLO" : "VERDE"}>{d < 0 ? "Vencido" : d <= 30 ? `Vence en ${d} días` : "Vigente"}</LightPill>}</td>
                    <td>
                      {c.hasSecret ? (
                        revealed[c.id] ? (
                          <code className="rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">{revealed[c.id]}</code>
                        ) : canAuthorize ? (
                          <button className="btn btn-ghost btn-sm" onClick={() => reveal(c.id)}><Eye size={14} /> Mostrar (20 s)</button>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-slate-400"><Lock size={12} /> Protegido</span>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                    <td className="text-right">
                      {canDelete && (
                        <ConfirmButton className="btn btn-ghost btn-icon text-slate-400 hover:text-red-600" message={`¿Eliminar el registro "${c.label}"?`} onConfirm={() => run(() => apiFetch(`/api/v1/credentials/${c.id}`, { method: "DELETE" }), "Registro eliminado")}>
                          <Trash2 size={16} />
                        </ConfirmButton>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={<KeyRound size={22} />} title="Sin certificados registrados" />
      )}
      <p className="border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500">
        <Lock size={11} className="mr-1 inline" /> Las claves privadas (.key) y contraseñas no deben almacenarse aquí en texto plano. El campo &quot;dato confidencial&quot; se cifra antes de guardarse, sólo usuarios con permiso <b>Autorizar</b> pueden consultarlo y cada consulta queda en la bitácora.
      </p>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Registrar certificado / credencial"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn btn-primary" disabled={busy || f.label.length < 2} onClick={async () => { const r = await run(() => apiFetch("/api/v1/credentials", { body: { ...f, companyId, serialNumber: f.serialNumber || null, validFrom: f.validFrom || null, validTo: f.validTo || null, secret: f.secret || null, notes: f.notes || null } }), "Certificado registrado"); if (r) setOpen(false); }}>Guardar</button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label">Tipo</label><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{["EFIRMA", "FIEL", "CSD", "CIEC", "OTRO"].map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label className="label">Descripción</label><input className="input" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="e.firma representante legal" /></div>
          <div><label className="label">No. de serie</label><input className="input" value={f.serialNumber} onChange={(e) => setF({ ...f, serialNumber: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2"><div><label className="label">Desde</label><input type="date" className="input" value={f.validFrom} onChange={(e) => setF({ ...f, validFrom: e.target.value })} /></div><div><label className="label">Hasta</label><input type="date" className="input" value={f.validTo} onChange={(e) => setF({ ...f, validTo: e.target.value })} /></div></div>
          <div className="sm:col-span-2"><label className="label">Dato confidencial (opcional · se guarda cifrado)</label><input type="password" autoComplete="new-password" className="input" value={f.secret} onChange={(e) => setF({ ...f, secret: e.target.value })} placeholder="Referencia de resguardo, ubicación en bóveda, etc." /></div>
          <div className="sm:col-span-2"><label className="label">Notas</label><textarea className="input" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Cargue el archivo .cer como documento en la categoría &quot;Certificados&quot; para que forme parte del expediente.</p>
      </Modal>
    </section>
  );
}
