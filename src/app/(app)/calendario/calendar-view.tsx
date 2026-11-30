"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus, CheckCircle2, Trash2, Save } from "lucide-react";
import { apiFetch, ConfirmButton, Modal, useMutation, useQueryUpdater } from "@/components/client-ui";
import { DemoBadge, StatusBadge } from "@/components/ui";
import { MONTHS, OBLIGATION_TYPE_LABELS } from "@/lib/constants";
import { daysUntil, fmtDate, fmtMoney, toDateInput } from "@/lib/format";
import { cn } from "@/lib/utils";

type Ev = { id: string; title: string; type: string; dueDate: string; status: string; company: string | null; companyId: string | null; responsible: string | null; responsibleId: string | null; description: string | null; amountDeclared: number | null; amountPaid: number | null; presentedAt: string | null; alertDays: number[]; isDemo: boolean; canEdit: boolean };

const TYPE_COLOR: Record<string, string> = {
  DECLARACION_MENSUAL: "border-l-petroleo bg-petroleo-50",
  DECLARACION_ANUAL: "border-l-marino bg-petroleo-100",
  FISCAL: "border-l-[#0B6E99] bg-sky-50",
  CERTIFICADO: "border-l-amber-500 bg-amber-50",
  ENTREGA_CONTABLE: "border-l-institucional bg-institucional-50",
  RENOVACION: "border-l-orange-500 bg-orange-50",
  REUNION: "border-l-[#9B5BB5] bg-purple-50",
  LEGAL: "border-l-[#9B5BB5] bg-purple-50",
  ACTIVIDAD: "border-l-slate-500 bg-slate-100",
  AUDITORIA: "border-l-teal-600 bg-teal-50",
};
const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function CalendarView({ view, date, from, events, selectedId, companies, canGeneral, users, defaultAlertDays }: { view: string; date: string; from: string; events: Ev[]; selectedId?: string; companies: { id: string; name: string }[]; canGeneral: boolean; users: { id: string; name: string }[]; defaultAlertDays: number[] }) {
  const update = useQueryUpdater();
  const current = new Date(`${date}T12:00:00`);
  const [sel, setSel] = useState<Ev | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  useEffect(() => {
    if (selectedId) setSel(events.find((e) => e.id === selectedId) ?? null);
  }, [selectedId, events]);

  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    for (const e of events) {
      const k = iso(new Date(e.dueDate));
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    }
    return m;
  }, [events]);

  const shift = (n: number) => {
    const d = new Date(current);
    if (view === "mes") d.setMonth(d.getMonth() + n, 1);
    else d.setDate(d.getDate() + (view === "semana" ? 7 : 1) * n);
    update({ fecha: iso(d), obligacion: null });
  };
  const start = new Date(from);
  const days = view === "mes" ? 42 : view === "semana" ? 7 : 1;
  const cells = Array.from({ length: days }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const today = iso(new Date());
  const title = view === "mes" ? `${MONTHS[current.getMonth()]} ${current.getFullYear()}` : view === "semana" ? `Semana del ${fmtDate(cells[0])} al ${fmtDate(cells[6])}` : fmtDate(current);

  const Chip = ({ e, full = false }: { e: Ev; full?: boolean }) => {
    const d = daysUntil(e.dueDate);
    const late = e.status === "PENDIENTE" && d < 0;
    return (
      <button onClick={() => setSel(e)} className={cn("w-full truncate rounded-md border-l-[3px] px-1.5 py-0.5 text-left text-[11px] transition hover:brightness-95", TYPE_COLOR[e.type], e.status === "CUMPLIDA" && "line-through opacity-60", late && "!border-l-red-500 !bg-red-50 text-red-700", full && "py-2 text-sm")} title={`${e.title}${e.company ? ` · ${e.company}` : ""}`}>
        {e.status === "CUMPLIDA" && "✓ "}
        {full ? <><b>{e.title}</b><span className="block text-xs text-slate-500">{e.company ?? "General"} · {OBLIGATION_TYPE_LABELS[e.type]}{e.responsible ? ` · ${e.responsible}` : ""}</span></> : <>{e.company ? `${e.company}: ` : ""}{e.title}</>}
      </button>
    );
  };

  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <button className="btn btn-outline btn-icon" onClick={() => shift(-1)} aria-label="Anterior"><ChevronLeft size={18} /></button>
        <button className="btn btn-outline btn-sm" onClick={() => update({ fecha: today, obligacion: null })}>Hoy</button>
        <button className="btn btn-outline btn-icon" onClick={() => shift(1)} aria-label="Siguiente"><ChevronRight size={18} /></button>
        <h2 className="ml-2 text-lg font-bold text-marino">{title}</h2>
        <div className="ml-auto flex rounded-lg border border-slate-200 p-0.5">
          {[["mes", "Mes"], ["semana", "Semana"], ["dia", "Día"]].map(([v, l]) => (
            <button key={v} onClick={() => update({ vista: v })} className={cn("rounded-md px-3 py-1 text-sm font-medium", view === v ? "bg-petroleo text-white" : "text-slate-600 hover:bg-slate-100")}>{l}</button>
          ))}
        </div>
        {(companies.length > 0 || canGeneral) && <button className="btn btn-primary btn-sm" onClick={() => setCreating(date)}><Plus size={14} /> Nuevo evento</button>}
      </div>

      {view === "dia" ? (
        <div className="space-y-2 p-4">
          {(byDay.get(iso(current)) ?? []).map((e) => <Chip key={e.id} e={e} full />)}
          {!(byDay.get(iso(current)) ?? []).length && <p className="py-10 text-center text-sm text-slate-400">Sin eventos para este día</p>}
        </div>
      ) : (
        <div className="scroll-thin overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7">
            {DAYS.map((d) => <div key={d} className="border-b border-slate-100 bg-slate-50 px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-500">{d}</div>)}
            {cells.map((d) => {
              const k = iso(d);
              const list = byDay.get(k) ?? [];
              const outside = view === "mes" && d.getMonth() !== current.getMonth();
              return (
                <div key={k} onDoubleClick={() => setCreating(k)} className={cn("group border-b border-r border-slate-100 p-1.5", view === "mes" ? "min-h-[112px]" : "min-h-[360px]", outside && "bg-slate-50/60")}>
                  <div className="mb-1 flex items-center justify-between">
                    <button onClick={() => update({ vista: "dia", fecha: k })} className={cn("grid h-6 w-6 place-items-center rounded-full text-xs font-semibold", k === today ? "bg-institucional text-white" : outside ? "text-slate-300" : "text-slate-600 hover:bg-slate-100")}>{d.getDate()}</button>
                    {(companies.length > 0 || canGeneral) && <button onClick={() => setCreating(k)} className="hidden rounded p-0.5 text-slate-400 hover:bg-slate-100 group-hover:block" aria-label="Agregar"><Plus size={12} /></button>}
                  </div>
                  <div className="space-y-0.5">
                    {list.slice(0, view === "mes" ? 3 : 20).map((e) => <Chip key={e.id} e={e} />)}
                    {view === "mes" && list.length > 3 && <button onClick={() => update({ vista: "dia", fecha: k })} className="text-[11px] font-semibold text-petroleo hover:underline">+{list.length - 3} más</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-3 border-t border-slate-100 px-4 py-2.5 text-[11px] text-slate-500">
        {Object.entries(OBLIGATION_TYPE_LABELS).map(([k, l]) => <span key={k} className={cn("rounded border-l-[3px] px-1.5", TYPE_COLOR[k])}>{l}</span>)}
        <span className="rounded border-l-[3px] border-l-red-500 bg-red-50 px-1.5 text-red-700">Atrasada</span>
      </div>
      {sel && <EventModal ev={sel} users={users} onClose={() => { setSel(null); if (selectedId) update({ obligacion: null }); }} />}
      {creating && <CreateModal date={creating} companies={companies} canGeneral={canGeneral} users={users} defaultAlertDays={defaultAlertDays} onClose={() => setCreating(null)} />}
    </section>
  );
}

function EventModal({ ev, users, onClose }: { ev: Ev; users: { id: string; name: string }[]; onClose: () => void }) {
  const { run, busy } = useMutation();
  const [f, setF] = useState({ dueDate: toDateInput(ev.dueDate), responsibleId: ev.responsibleId ?? "", amountDeclared: ev.amountDeclared?.toString() ?? "", amountPaid: ev.amountPaid?.toString() ?? "", presentedAt: toDateInput(ev.presentedAt) || toDateInput(new Date()), description: ev.description ?? "", alertDays: ev.alertDays.join(", ") });
  const d = daysUntil(ev.dueDate);
  const num = (v: string) => (v.trim() === "" ? null : Number(v));
  const body = () => ({ dueDate: f.dueDate, responsibleId: f.responsibleId || null, amountDeclared: num(f.amountDeclared), amountPaid: num(f.amountPaid), description: f.description || null, alertDays: f.alertDays.split(",").map((x) => parseInt(x)).filter((x) => !isNaN(x)) });
  return (
    <Modal
      open
      onClose={onClose}
      title={ev.title}
      size="lg"
      footer={
        ev.canEdit && (
          <>
            <ConfirmButton className="btn btn-ghost mr-auto text-red-600" message="¿Eliminar este evento del calendario?" onConfirm={async () => { await run(() => apiFetch(`/api/v1/obligations/${ev.id}`, { method: "DELETE" }), "Evento eliminado"); onClose(); }}><Trash2 size={16} /> Eliminar</ConfirmButton>
            {ev.status === "CUMPLIDA" ? (
              <button className="btn btn-outline" disabled={busy} onClick={async () => { await run(() => apiFetch(`/api/v1/obligations/${ev.id}`, { method: "PATCH", body: { status: "PENDIENTE", presentedAt: null } }), "Marcada como pendiente"); onClose(); }}>Reabrir</button>
            ) : (
              <button className="btn btn-primary" disabled={busy} onClick={async () => { await run(() => apiFetch(`/api/v1/obligations/${ev.id}`, { method: "PATCH", body: { ...body(), status: "CUMPLIDA", presentedAt: f.presentedAt } }), "Obligación cumplida"); onClose(); }}><CheckCircle2 size={16} /> Marcar como cumplida</button>
            )}
            <button className="btn btn-dark" disabled={busy} onClick={async () => { await run(() => apiFetch(`/api/v1/obligations/${ev.id}`, { method: "PATCH", body: body() }), "Cambios guardados"); onClose(); }}><Save size={16} /> Guardar</button>
          </>
        )
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge status={ev.status} />
        {ev.status === "PENDIENTE" && <span className={cn("badge", d < 0 ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600")}>{d < 0 ? `Atrasada ${-d} días` : d === 0 ? "Vence hoy" : `Faltan ${d} días`}</span>}
        <span className="text-slate-500">{ev.company ?? "General"} · {OBLIGATION_TYPE_LABELS[ev.type]}</span>
        {ev.isDemo && <DemoBadge />}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Fecha límite</label><input type="date" disabled={!ev.canEdit} className="input" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></div>
        <div><label className="label">Responsable</label><select disabled={!ev.canEdit} className="input" value={f.responsibleId} onChange={(e) => setF({ ...f, responsibleId: e.target.value })}><option value="">— Sin asignar —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
        <div><label className="label">Importe declarado</label><input disabled={!ev.canEdit} className="input" inputMode="decimal" value={f.amountDeclared} onChange={(e) => setF({ ...f, amountDeclared: e.target.value })} /></div>
        <div><label className="label">Importe pagado</label><input disabled={!ev.canEdit} className="input" inputMode="decimal" value={f.amountPaid} onChange={(e) => setF({ ...f, amountPaid: e.target.value })} /></div>
        <div><label className="label">Fecha de presentación</label><input type="date" disabled={!ev.canEdit} className="input" value={f.presentedAt} onChange={(e) => setF({ ...f, presentedAt: e.target.value })} /></div>
        <div><label className="label">Alertas (días antes)</label><input disabled={!ev.canEdit} className="input" value={f.alertDays} onChange={(e) => setF({ ...f, alertDays: e.target.value })} /></div>
        <div className="sm:col-span-2"><label className="label">Descripción / notas</label><textarea disabled={!ev.canEdit} className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      </div>
      {ev.status === "CUMPLIDA" && <p className="mt-3 text-sm text-slate-600">Presentada el {fmtDate(ev.presentedAt)} · Declarado {fmtMoney(ev.amountDeclared)} · Pagado {fmtMoney(ev.amountPaid)}</p>}
      <p className="mt-3 text-xs text-slate-500">Cargue el acuse de presentación y el comprobante de pago en la categoría fiscal correspondiente de la empresa (Documentos) para conservarlos en el expediente.</p>
    </Modal>
  );
}

function CreateModal({ date, companies, canGeneral, users, defaultAlertDays, onClose }: { date: string; companies: { id: string; name: string }[]; canGeneral: boolean; users: { id: string; name: string }[]; defaultAlertDays: number[]; onClose: () => void }) {
  const { run, busy } = useMutation();
  const [f, setF] = useState({ companyId: companies[0]?.id ?? "", type: "FISCAL", title: "", dueDate: date, responsibleId: "", description: "", alertDays: defaultAlertDays.join(", ") });
  return (
    <Modal
      open
      onClose={onClose}
      title="Nuevo evento / obligación"
      footer={
        <>
          <button className="btn btn-outline" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary" disabled={busy || f.title.trim().length < 3} onClick={async () => { const ok = await run(() => apiFetch("/api/v1/obligations", { body: { ...f, companyId: f.companyId || null, responsibleId: f.responsibleId || null, description: f.description || null, alertDays: f.alertDays.split(",").map((x) => parseInt(x)).filter((x) => !isNaN(x)) } }), "Evento registrado"); if (ok) onClose(); }}>Guardar</button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label">Empresa</label><select className="input" value={f.companyId} onChange={(e) => setF({ ...f, companyId: e.target.value })}>{canGeneral && <option value="">General (todas)</option>}{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label className="label">Tipo</label><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{Object.entries(OBLIGATION_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="label">Título</label><input className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej. Renovación de e.firma" /></div>
        <div><label className="label">Fecha</label><input type="date" className="input" value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} /></div>
        <div><label className="label">Responsable</label><select className="input" value={f.responsibleId} onChange={(e) => setF({ ...f, responsibleId: e.target.value })}><option value="">— Sin asignar —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="label">Notificar con anticipación (días)</label><input className="input" value={f.alertDays} onChange={(e) => setF({ ...f, alertDays: e.target.value })} /></div>
        <div className="sm:col-span-2"><label className="label">Descripción</label><textarea className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
      </div>
    </Modal>
  );
}
