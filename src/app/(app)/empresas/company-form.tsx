"use client";

import { useState } from "react";
import { Pencil, Plus, Power } from "lucide-react";
import { apiFetch, ConfirmButton, Modal, useMutation } from "@/components/client-ui";

type C = { id: string; name: string; shortName: string; rfc: string | null; fiscalAddress: string | null; legalRep: string | null; accountantId: string | null; accountantName: string | null; contactEmail: string | null; contactPhone: string | null };

export function CompanyForm({ users, company }: { users: { id: string; name: string }[]; company?: Partial<C> & { id: string } }) {
  const [open, setOpen] = useState(false);
  const init = { name: "", shortName: "", rfc: "", fiscalAddress: "", legalRep: "", accountantId: "", accountantName: "", contactEmail: "", contactPhone: "" };
  const [f, setF] = useState(() => ({ ...init, ...Object.fromEntries(Object.entries(company ?? {}).map(([k, v]) => [k, v ?? ""])) }) as typeof init);
  const { run, busy } = useMutation();
  const set = (k: keyof typeof init) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    const body = Object.fromEntries(Object.entries(f).filter(([k]) => k in init).map(([k, v]) => [k, v === "" ? null : v]));
    body.name = f.name;
    if (!body.shortName) delete body.shortName;
    const ok = await run(() => apiFetch(company ? `/api/v1/companies/${company.id}` : "/api/v1/companies", { method: company ? "PATCH" : "POST", body }), company ? "Empresa actualizada" : "Empresa registrada con sus carpetas base");
    if (ok) setOpen(false);
  }

  return (
    <>
      {company ? (
        <button className="btn btn-ghost btn-icon" title="Editar" onClick={() => setOpen(true)}><Pencil size={16} /></button>
      ) : (
        <button className="btn btn-primary" onClick={() => setOpen(true)}><Plus size={16} /> Agregar empresa</button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={company ? "Editar empresa" : "Agregar empresa"} size="lg" footer={<><button className="btn btn-outline" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-primary" disabled={busy || f.name.trim().length < 3} onClick={save}>Guardar</button></>}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="label">Razón social *</label><input className="input" value={f.name} onChange={set("name")} /></div>
          <div><label className="label">Nombre corto</label><input className="input" value={f.shortName} onChange={set("shortName")} /></div>
          <div><label className="label">RFC</label><input className="input uppercase" maxLength={13} value={f.rfc} onChange={set("rfc")} placeholder="ABC123456XY9" /></div>
          <div className="sm:col-span-2"><label className="label">Domicilio fiscal</label><textarea className="input" value={f.fiscalAddress} onChange={set("fiscalAddress")} /></div>
          <div><label className="label">Representante legal</label><input className="input" value={f.legalRep} onChange={set("legalRep")} /></div>
          <div><label className="label">Responsable contable (usuario)</label><select className="input" value={f.accountantId} onChange={set("accountantId")}><option value="">— Ninguno —</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
          <div><label className="label">Responsable contable externo</label><input className="input" value={f.accountantName} onChange={set("accountantName")} placeholder="Despacho / contador externo" /></div>
          <div><label className="label">Correo de contacto</label><input type="email" className="input" value={f.contactEmail} onChange={set("contactEmail")} /></div>
          <div><label className="label">Teléfono</label><input className="input" value={f.contactPhone} onChange={set("contactPhone")} /></div>
        </div>
      </Modal>
    </>
  );
}

export function CompanyStatusButton({ id, name, status }: { id: string; name: string; status: string }) {
  const { run } = useMutation();
  const deactivate = status === "ACTIVA";
  return (
    <ConfirmButton
      className={`btn btn-ghost btn-icon ${deactivate ? "text-slate-400 hover:text-red-600" : "text-institucional-700"}`}
      title={deactivate ? "Desactivar empresa" : "Reactivar empresa"}
      danger={deactivate}
      message={deactivate ? `${name} se desactivará: no podrá recibir nuevas cargas y se excluirá de indicadores. Su expediente se conserva.` : `¿Reactivar ${name}?`}
      onConfirm={() => run(() => apiFetch(`/api/v1/companies/${id}`, { method: "PATCH", body: { status: deactivate ? "INACTIVA" : "ACTIVA" } }), deactivate ? "Empresa desactivada" : "Empresa reactivada")}
    >
      <Power size={16} />
    </ConfirmButton>
  );
}

export function CompanyOrderButtons({ ids, index }: { ids: string[]; index: number }) {
  const { run, busy } = useMutation();
  const move = (to: number) => {
    const next = [...ids];
    const [x] = next.splice(index, 1);
    next.splice(to, 0, x);
    return run(() => apiFetch("/api/v1/companies/reorder", { body: { ids: next } }), "Orden actualizado");
  };
  return (
    <span className="inline-flex flex-col">
      <button className="text-slate-400 hover:text-petroleo disabled:opacity-20" disabled={busy || index === 0} onClick={() => move(index - 1)} title="Subir" aria-label="Subir">▲</button>
      <button className="text-slate-400 hover:text-petroleo disabled:opacity-20" disabled={busy || index === ids.length - 1} onClick={() => move(index + 1)} title="Bajar" aria-label="Bajar">▼</button>
    </span>
  );
}
