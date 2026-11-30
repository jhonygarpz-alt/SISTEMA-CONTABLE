"use client";

import Link from "next/link";
import { useState } from "react";
import { KeyRound, Pencil, Plus, ShieldCheck, Unlock } from "lucide-react";
import { apiFetch, Modal, useMutation } from "@/components/client-ui";
import { fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

type U = { id: string; name: string; email: string; roleKey: string; roleName: string; active: boolean; locked: boolean; lastLoginAt: string | null; grants: number; sessions: number };
type R = { key: string; name: string; description: string };

export function UsersTable({ users, roles, selfId }: { users: U[]; roles: R[]; selfId: string }) {
  const [edit, setEdit] = useState<U | "new" | null>(null);
  const [pw, setPw] = useState<U | null>(null);
  const { run } = useMutation();
  return (
    <section className="card">
      <div className="flex items-center justify-between border-b border-slate-100 p-3">
        <p className="text-sm text-slate-500">Las contraseñas se almacenan con hash bcrypt (12 rondas). Bloqueo automático tras 5 intentos fallidos.</p>
        <button className="btn btn-primary" onClick={() => setEdit("new")}><Plus size={16} /> Nuevo usuario</button>
      </div>
      <div className="scroll-thin overflow-x-auto">
        <table className="table min-w-[900px]">
          <thead><tr><th>Usuario</th><th>Perfil</th><th>Último acceso</th><th>Sesiones activas</th><th>Concesiones</th><th>Estatus</th><th className="text-right">Acciones</th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={cn(!u.active && "opacity-60")}>
                <td><p className="font-semibold text-marino">{u.name}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                <td><span className="badge bg-petroleo-50 text-petroleo">{u.roleName}</span></td>
                <td className="text-xs text-slate-500">{u.lastLoginAt ? fmtRelative(u.lastLoginAt) : "Nunca"}</td>
                <td>{u.sessions}</td>
                <td>{u.grants}</td>
                <td>
                  <span className={cn("badge", u.active ? "bg-institucional-100 text-institucional-700" : "bg-slate-200 text-slate-600")}>{u.active ? "Activo" : "Inactivo"}</span>
                  {u.locked && <span className="badge ml-1 bg-red-100 text-red-700">Bloqueado</span>}
                </td>
                <td>
                  <div className="flex justify-end gap-1">
                    <Link className="btn btn-outline btn-sm" href={`/permisos?usuario=${u.id}`}><ShieldCheck size={14} /> Permisos</Link>
                    <button className="btn btn-ghost btn-icon" title="Editar" onClick={() => setEdit(u)}><Pencil size={16} /></button>
                    <button className="btn btn-ghost btn-icon" title="Restablecer contraseña" onClick={() => setPw(u)}><KeyRound size={16} /></button>
                    {u.locked && <button className="btn btn-ghost btn-icon" title="Desbloquear" onClick={() => run(() => apiFetch(`/api/v1/users/${u.id}`, { method: "PATCH", body: { unlock: true } }), "Usuario desbloqueado")}><Unlock size={16} /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <UserModal user={edit === "new" ? null : edit} roles={roles} selfId={selfId} onClose={() => setEdit(null)} />}
      {pw && <PasswordModal user={pw} onClose={() => setPw(null)} />}
    </section>
  );
}

function UserModal({ user, roles, selfId, onClose }: { user: U | null; roles: R[]; selfId: string; onClose: () => void }) {
  const { run, busy } = useMutation();
  const [f, setF] = useState({ name: user?.name ?? "", email: user?.email ?? "", roleKey: user?.roleKey ?? "CONSULTA", password: "", active: user?.active ?? true, applyTemplate: true });
  const role = roles.find((r) => r.key === f.roleKey);
  async function save() {
    const ok = user
      ? await run(async () => {
          await apiFetch(`/api/v1/users/${user.id}`, { method: "PATCH", body: { name: f.name, roleKey: f.roleKey, active: f.active } });
          if (f.roleKey !== user.roleKey && f.applyTemplate) await apiFetch(`/api/v1/users/${user.id}/grants`, { method: "PUT", body: { template: true } });
          return true;
        }, "Usuario actualizado")
      : await run(() => apiFetch("/api/v1/users", { body: f }), "Usuario creado");
    if (ok) onClose();
  }
  return (
    <Modal open onClose={onClose} title={user ? "Editar usuario" : "Nuevo usuario"} footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy} onClick={save}>Guardar</button></>}>
      <div className="grid gap-3">
        <div><label className="label">Nombre completo</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Correo</label><input type="email" className="input" disabled={!!user} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div>
          <label className="label">Perfil</label>
          <select className="input" value={f.roleKey} onChange={(e) => setF({ ...f, roleKey: e.target.value })}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select>
          <p className="mt-1 text-xs text-slate-500">{role?.description}</p>
        </div>
        {(!user || f.roleKey !== user.roleKey) && (
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#80BF42]" checked={f.applyTemplate} onChange={(e) => setF({ ...f, applyTemplate: e.target.checked })} /> Aplicar los permisos predeterminados del perfil {user && "(reemplaza los actuales)"}</label>
        )}
        {!user && <div><label className="label">Contraseña inicial</label><input type="password" autoComplete="new-password" className="input" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><p className="mt-1 text-xs text-slate-500">Mínimo 10 caracteres con mayúsculas, minúsculas y números.</p></div>}
        {user && user.id !== selfId && <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-[#80BF42]" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Usuario activo (al desactivarlo se cierran sus sesiones)</label>}
      </div>
    </Modal>
  );
}

function PasswordModal({ user, onClose }: { user: U; onClose: () => void }) {
  const { run, busy } = useMutation();
  const [pw, setPw] = useState("");
  return (
    <Modal open onClose={onClose} title={`Restablecer contraseña · ${user.name}`} size="sm" footer={<><button className="btn btn-outline" onClick={onClose}>Cancelar</button><button className="btn btn-primary" disabled={busy || pw.length < 10} onClick={async () => { const ok = await run(() => apiFetch(`/api/v1/users/${user.id}`, { method: "PATCH", body: { password: pw } }), "Contraseña actualizada; sesiones cerradas"); if (ok) onClose(); }}>Guardar</button></>}>
      <label className="label">Nueva contraseña</label>
      <input type="password" autoComplete="new-password" className="input" value={pw} onChange={(e) => setPw(e.target.value)} />
      <p className="mt-1 text-xs text-slate-500">Mínimo 10 caracteres con mayúsculas, minúsculas y números. Se cerrarán las sesiones activas del usuario.</p>
    </Modal>
  );
}
