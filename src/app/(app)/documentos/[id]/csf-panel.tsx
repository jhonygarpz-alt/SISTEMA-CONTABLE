"use client";

import { useState } from "react";
import { FileBadge2, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { apiFetch, useMutation } from "@/components/client-ui";
import type { CsfData } from "@/lib/csf";
import { fmtDate } from "@/lib/format";

export function CsfPanel({ docId, csf, fullName, company, canApply }: { docId: string; csf: CsfData; fullName: string | null; company: { name: string; rfc: string | null; fiscalAddress: string | null }; canApply: boolean }) {
  const { run, busy } = useMutation();
  const diffRfc = company.rfc !== csf.rfc;
  const diffAddr = !!csf.domicilioTexto && company.fiscalAddress !== csf.domicilioTexto;
  const diffName = !!fullName && company.name.toUpperCase() !== fullName.toUpperCase();
  const [sel, setSel] = useState({ rfc: diffRfc, fiscalAddress: diffAddr, name: false });
  const pending = diffRfc || diffAddr || diffName;
  const Row = ({ k, v, diff }: { k: string; v: string | null; diff?: boolean }) => (
    <div className="grid grid-cols-[150px_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-slate-400">{k}</dt>
      <dd className="text-slate-700">{v ?? "—"} {diff && <span className="badge ml-1 bg-amber-100 text-amber-800">Difiere del expediente</span>}</dd>
    </div>
  );
  return (
    <section className="card">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-marino"><FileBadge2 size={18} className="text-petroleo" /> Datos leídos de la constancia (SAT)</h2>
        <span className="badge bg-institucional-100 text-institucional-700"><CheckCircle2 size={12} /> Lectura automática</span>
      </div>
      <dl className="divide-y divide-slate-50 px-4 py-2">
        <Row k="RFC" v={csf.rfc} diff={diffRfc} />
        <Row k="Razón social" v={fullName} diff={diffName} />
        <Row k="Nombre comercial" v={csf.nombreComercial} />
        <Row k="Estatus en el padrón" v={csf.estatusPadron} />
        <Row k="Emisión" v={`${csf.lugarEmision ?? ""} · ${fmtDate(csf.fechaEmision)}`} />
        <Row k="idCIF" v={csf.idCIF} />
        <Row k="Inicio de operaciones" v={fmtDate(csf.fechaInicioOperaciones)} />
        <Row k="Domicilio fiscal" v={csf.domicilioTexto} diff={diffAddr} />
        {(csf.domicilio.entreCalle || csf.domicilio.yCalle) && <Row k="Entre calles" v={[csf.domicilio.entreCalle, csf.domicilio.yCalle].filter(Boolean).join(" y ")} />}
        <Row k="Régimen" v={csf.regimenes.map((r) => r.regimen).join("; ") || null} />
        <Row k="Actividades" v={csf.actividades.map((a) => `${a.actividad} (${a.porcentaje}%)`).join("; ") || null} />
      </dl>
      {csf.obligaciones.length > 0 && (
        <div className="border-t border-slate-100 px-4 py-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Obligaciones registradas ante el SAT ({csf.obligaciones.length})</p>
          <ul className="space-y-1.5 text-sm">
            {csf.obligaciones.map((o, i) => (
              <li key={i} className="rounded-lg bg-slate-50 px-3 py-2"><b className="text-marino">{o.descripcion}</b><span className="block text-xs text-slate-500">{o.vencimiento} · desde {o.inicio}</span></li>
            ))}
          </ul>
        </div>
      )}
      {canApply && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
          {pending ? (
            <>
              <p className="mb-2 flex items-center gap-1.5 text-sm text-amber-800"><AlertTriangle size={15} /> Los datos del expediente de {company.name} difieren de la constancia.</p>
              <div className="mb-3 flex flex-wrap gap-4 text-sm">
                {diffRfc && <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-[#80BF42]" checked={sel.rfc} onChange={(e) => setSel({ ...sel, rfc: e.target.checked })} /> RFC</label>}
                {diffAddr && <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-[#80BF42]" checked={sel.fiscalAddress} onChange={(e) => setSel({ ...sel, fiscalAddress: e.target.checked })} /> Domicilio fiscal</label>}
                {diffName && <label className="flex items-center gap-1.5"><input type="checkbox" className="accent-[#80BF42]" checked={sel.name} onChange={(e) => setSel({ ...sel, name: e.target.checked })} /> Razón social → {fullName}</label>}
              </div>
              <button className="btn btn-dark btn-sm" disabled={busy || (!sel.rfc && !sel.fiscalAddress && !sel.name)} onClick={() => run(() => apiFetch(`/api/v1/documents/${docId}/apply-csf`, { body: sel }), "Expediente de la empresa actualizado")}><RefreshCw size={14} /> Actualizar expediente de la empresa</button>
            </>
          ) : (
            <p className="flex items-center gap-1.5 text-sm text-institucional-700"><CheckCircle2 size={15} /> El expediente de la empresa coincide con la constancia.</p>
          )}
        </div>
      )}
    </section>
  );
}
