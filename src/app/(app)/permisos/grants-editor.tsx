"use client";

import type { ModuleKey } from "@prisma/client";

import { useState } from "react";
import { Plus, RotateCcw, Save, Trash2, Info } from "lucide-react";
import { apiFetch, useMutation } from "@/components/client-ui";
import { ACTIONS, ACTION_FIELD, ACTION_LABELS, MODULES } from "@/lib/constants";

type G = { companyId: string | null; module: ModuleKey | null; categoryId: string | null; canView: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean; canDownload: boolean; canValidate: boolean; canAuthorize: boolean; canExport: boolean };

const empty = (): G => ({ companyId: null, module: null, categoryId: null, canView: true, canCreate: false, canEdit: false, canDelete: false, canDownload: false, canValidate: false, canAuthorize: false, canExport: false });

export function GrantsEditor({ user, initial, companies, categories }: { user: { id: string; name: string; role: string; isSuper: boolean }; initial: G[]; companies: { id: string; shortName: string }[]; categories: { id: string; name: string; module: string; sensitive: boolean }[] }) {
  const [rows, setRows] = useState<G[]>(initial);
  const { run, busy } = useMutation();
  const set = (i: number, patch: Partial<G>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);

  return (
    <div className="space-y-4">
      {user.isSuper && <p className="flex items-center gap-2 rounded-lg border border-petroleo/20 bg-petroleo-50 px-4 py-2.5 text-sm text-petroleo"><Info size={16} /> El Superadministrador tiene acceso total independientemente de estas concesiones.</p>}
      <section className="card">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <p className="mr-auto text-sm text-slate-600"><b className="text-marino">{user.name}</b> · {user.role} · {rows.length} concesión(es)</p>
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={async () => { const r = await run(() => apiFetch(`/api/v1/users/${user.id}/grants`, { method: "PUT", body: { template: true } }), "Plantilla del perfil aplicada"); if (r) window.location.reload(); }}><RotateCcw size={14} /> Restablecer plantilla del perfil</button>
          <button className="btn btn-outline btn-sm" onClick={() => setRows((r) => [...r, empty()])}><Plus size={14} /> Agregar concesión</button>
          <button className="btn btn-primary btn-sm" disabled={busy || !dirty} onClick={() => run(() => apiFetch(`/api/v1/users/${user.id}/grants`, { method: "PUT", body: { grants: rows } }), "Permisos guardados")}><Save size={14} /> Guardar cambios</button>
        </div>
        <div className="scroll-thin overflow-x-auto">
          <table className="table min-w-[1100px]">
            <thead>
              <tr>
                <th>Empresa</th><th>Módulo</th><th>Categoría</th>
                {ACTIONS.map((a) => <th key={a} className="text-center">{ACTION_LABELS[a]}</th>)}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((g, i) => (
                <tr key={i}>
                  <td><select className="input py-1 text-xs" value={g.companyId ?? ""} onChange={(e) => set(i, { companyId: e.target.value || null })}><option value="">Todas</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.shortName}</option>)}</select></td>
                  <td><select className="input py-1 text-xs" value={g.module ?? ""} onChange={(e) => set(i, { module: (e.target.value || null) as G["module"], categoryId: null })}><option value="">Todos</option>{MODULES.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}</select></td>
                  <td>
                    <select className="input py-1 text-xs" value={g.categoryId ?? ""} onChange={(e) => set(i, { categoryId: e.target.value || null })}>
                      <option value="">Todas{g.module === "FISCAL" || !g.module ? " (excepto restringidas)" : ""}</option>
                      {categories.filter((c) => !g.module || c.module === g.module).map((c) => <option key={c.id} value={c.id}>{c.sensitive ? "🔒 " : ""}{c.name}</option>)}
                    </select>
                  </td>
                  {ACTIONS.map((a) => {
                    const k = ACTION_FIELD[a] as keyof G;
                    return (
                      <td key={a} className="text-center">
                        <input type="checkbox" aria-label={ACTION_LABELS[a]} className="h-4 w-4 accent-[#80BF42]" checked={!!g[k]} onChange={(e) => set(i, { [k]: e.target.checked } as Partial<G>)} />
                      </td>
                    );
                  })}
                  <td><button className="btn btn-ghost btn-icon text-slate-400 hover:text-red-600" onClick={() => setRows((r) => r.filter((_, j) => j !== i))} aria-label="Quitar"><Trash2 size={16} /></button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={12} className="py-8 text-center text-sm text-slate-400">Sin concesiones: el usuario no puede consultar ninguna información.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card p-4 text-sm text-slate-600">
        <h3 className="mb-2 font-semibold text-marino">¿Cómo se evalúan los permisos?</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>Cada fila concede acciones sobre un alcance. &quot;Todas/Todos&quot; significa cualquier empresa, módulo o categoría.</li>
          <li>Una acción se permite si <b>al menos una</b> concesión que cubre el alcance la incluye. Para restringir, elimine o acote las concesiones.</li>
          <li>Las categorías restringidas (🔒 Certificados FIEL/CIEC/e.firma) sólo se cubren con una concesión que las nombre explícitamente.</li>
          <li><b>Validar</b>: aprobar o rechazar información en revisión. <b>Autorizar</b>: modificar información validada, configurar requisitos, consultar datos cifrados y eliminar definitivamente de la papelera.</li>
          <li>Todas las reglas se aplican en el servidor (API) además de la interfaz.</li>
        </ul>
      </section>
    </div>
  );
}
