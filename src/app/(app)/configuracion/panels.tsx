"use client";

import Link from "next/link";
import { useState } from "react";
import { Save, ShieldCheck, MonitorSmartphone, DatabaseBackup, SlidersHorizontal, KeyRound, LogOut, CheckCircle2, XCircle } from "lucide-react";
import { apiFetch, useMutation } from "@/components/client-ui";
import type { AppSettings } from "@/lib/settings";
import { fmtDate, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

type S = { id: string; user: string; email: string; ip: string | null; userAgent: string | null; createdAt: string; lastSeenAt: string; expiresAt: string };

export function SettingsPanels({ tab, admin, selfId, currentSessionId, settings, info, sessions }: { tab: string; admin: boolean; selfId: string; currentSessionId: string; settings: AppSettings; info: { storage: string; demoDocs: number; lastAlerts: string | null; encryption: boolean; secureCookies: boolean; sessionHours: number }; sessions: S[] }) {
  const tabs = [...(admin ? [{ k: "general", l: "General", i: SlidersHorizontal }] : []), { k: "sesiones", l: "Mi cuenta y sesiones", i: MonitorSmartphone }, ...(admin ? [{ k: "seguridad", l: "Seguridad", i: ShieldCheck }, { k: "respaldos", l: "Respaldos", i: DatabaseBackup }] : [])];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => <Link key={t.k} href={`/configuracion?tab=${t.k}`} className={cn("chip py-1.5", tab === t.k && "chip-active")}><t.i size={14} /> {t.l}</Link>)}
      </div>
      {tab === "general" && admin && <General settings={settings} />}
      {tab === "sesiones" && <Sessions sessions={sessions} selfId={selfId} currentSessionId={currentSessionId} admin={admin} />}
      {tab === "seguridad" && admin && <Security info={info} />}
      {tab === "respaldos" && admin && <Backups info={info} />}
    </div>
  );
}

function General({ settings }: { settings: AppSettings }) {
  const [f, setF] = useState({ ...settings, alertDaysText: settings.alertDays.join(", ") });
  const { run, busy } = useMutation();
  return (
    <section className="card max-w-3xl p-5">
      <h2 className="mb-4 font-semibold text-marino">Parámetros generales</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label">Nombre de la organización</label><input className="input" value={f.orgName} onChange={(e) => setF({ ...f, orgName: e.target.value })} /></div>
        <div><label className="label">Día límite de entrega mensual (mes siguiente)</label><input type="number" min={1} max={28} className="input" value={f.defaultDueDay} onChange={(e) => setF({ ...f, defaultDueDay: Number(e.target.value) })} /><p className="mt-1 text-xs text-slate-500">Configurable por empresa y categoría.</p></div>
        <div><label className="label">Notificaciones anticipadas (días)</label><input className="input" value={f.alertDaysText} onChange={(e) => setF({ ...f, alertDaysText: e.target.value })} /></div>
        <div><label className="label">Aviso &quot;próximo a vencer&quot; en entregas (días)</label><input type="number" className="input" value={f.warnDays} onChange={(e) => setF({ ...f, warnDays: Number(e.target.value) })} /></div>
        <div><label className="label">Aviso de vigencias por vencer (días)</label><input type="number" className="input" value={f.expiringDays} onChange={(e) => setF({ ...f, expiringDays: Number(e.target.value) })} /></div>
        <div><label className="label">Vigencia de constancias de situación fiscal (días)</label><input type="number" className="input" value={f.csfValidityDays} onChange={(e) => setF({ ...f, csfValidityDays: Number(e.target.value) })} /><p className="mt-1 text-xs text-slate-500">Se calcula desde la fecha de emisión leída de la constancia.</p></div>
        <div><label className="label">Tamaño máximo por archivo (MB)</label><input type="number" className="input" value={f.maxUploadMb} onChange={(e) => setF({ ...f, maxUploadMb: Number(e.target.value) })} /></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="h-4 w-4 accent-[#80BF42]" checked={f.segregationOfDuties} onChange={(e) => setF({ ...f, segregationOfDuties: e.target.checked })} /> Segregación de funciones: quien carga o captura no puede validar su propia información</label>
      </div>
      <button className="btn btn-dark mt-5" disabled={busy} onClick={() => run(() => apiFetch("/api/v1/settings", { method: "PUT", body: { orgName: f.orgName, defaultDueDay: f.defaultDueDay, alertDays: f.alertDaysText.split(",").map((x) => parseInt(x)).filter((x) => !isNaN(x)), warnDays: f.warnDays, expiringDays: f.expiringDays, maxUploadMb: f.maxUploadMb, csfValidityDays: f.csfValidityDays, segregationOfDuties: f.segregationOfDuties } }), "Configuración guardada")}><Save size={16} /> Guardar</button>
    </section>
  );
}

function Sessions({ sessions, selfId, currentSessionId, admin }: { sessions: S[]; selfId: string; currentSessionId: string; admin: boolean }) {
  const { run, busy } = useMutation();
  const [pw, setPw] = useState({ a: "", b: "" });
  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <section className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="font-semibold text-marino">Sesiones activas</h2>
          {admin && <Link className="text-xs text-petroleo hover:underline" href="/configuracion?tab=sesiones&todas=1">Ver sesiones de todos los usuarios</Link>}
        </div>
        <table className="table">
          <thead><tr><th>Usuario</th><th>Dispositivo</th><th>IP</th><th>Inicio</th><th>Última actividad</th><th>Expira</th><th /></tr></thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.id}>
                <td>{s.user}{s.id === currentSessionId && <span className="badge ml-1 bg-institucional-100 text-institucional-700">Actual</span>}</td>
                <td className="max-w-[220px] truncate text-xs text-slate-500" title={s.userAgent ?? ""}>{s.userAgent ?? "—"}</td>
                <td className="font-mono text-xs">{s.ip ?? "—"}</td>
                <td className="text-xs">{fmtDate(s.createdAt, true)}</td>
                <td className="text-xs">{fmtRelative(s.lastSeenAt)}</td>
                <td className="text-xs">{fmtDate(s.expiresAt, true)}</td>
                <td>{s.id !== currentSessionId && <button className="btn btn-ghost btn-sm text-red-600" disabled={busy} onClick={() => run(() => apiFetch(`/api/v1/sessions/${s.id}`, { method: "DELETE" }), "Sesión cerrada")}><LogOut size={14} /> Cerrar</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card h-fit p-4">
        <h2 className="mb-3 flex items-center gap-2 font-semibold text-marino"><KeyRound size={18} /> Cambiar mi contraseña</h2>
        <input type="password" autoComplete="new-password" className="input" placeholder="Nueva contraseña" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
        <input type="password" autoComplete="new-password" className="input mt-2" placeholder="Confirmar contraseña" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
        {pw.b && pw.a !== pw.b && <p className="mt-1 text-xs text-red-600">Las contraseñas no coinciden</p>}
        <p className="mt-1 text-xs text-slate-500">Mínimo 10 caracteres con mayúsculas, minúsculas y números. Se cerrarán sus otras sesiones.</p>
        <button className="btn btn-dark mt-3 w-full" disabled={busy || pw.a.length < 10 || pw.a !== pw.b} onClick={async () => { const ok = await run(() => apiFetch(`/api/v1/users/${selfId}`, { method: "PATCH", body: { password: pw.a } }), "Contraseña actualizada"); if (ok) setPw({ a: "", b: "" }); }}>Actualizar contraseña</button>
      </section>
    </div>
  );
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      {ok ? <CheckCircle2 className="mt-0.5 text-institucional" size={18} /> : <XCircle className="mt-0.5 text-amber-500" size={18} />}
      <div><p className="font-medium text-marino">{label}</p><p className="text-xs text-slate-500">{detail}</p></div>
    </li>
  );
}

function Security({ info }: { info: { storage: string; encryption: boolean; secureCookies: boolean; sessionHours: number } }) {
  return (
    <section className="card max-w-3xl p-5">
      <h2 className="mb-2 font-semibold text-marino">Controles de seguridad</h2>
      <ul className="divide-y divide-slate-100 text-sm">
        <Check ok label="Contraseñas con hash bcrypt" detail="12 rondas · nunca se guardan en texto plano · bloqueo de 15 min tras 5 intentos fallidos." />
        <Check ok label="Sesiones del lado del servidor" detail={`Token aleatorio de 256 bits en cookie httpOnly; sólo su hash SHA-256 se guarda en BD · duración ${info.sessionHours} h · revocables.`} />
        <Check ok={info.secureCookies} label="Cookies sólo por HTTPS" detail={info.secureCookies ? "COOKIE_SECURE=true" : "Active COOKIE_SECURE=true en producción con HTTPS."} />
        <Check ok={info.encryption} label="Cifrado de información fiscal sensible" detail="AES-256-GCM con ENCRYPTION_KEY para datos confidenciales de certificados." />
        <Check ok label="Permisos validados en el servidor" detail="Cada endpoint verifica empresa, módulo, categoría y acción; las consultas se filtran por alcance (aislamiento entre empresas)." />
        <Check ok label="Almacenamiento documental privado" detail={`Driver "${info.storage}" · los archivos sólo se entregan mediante la API tras validar permisos; verificación de tipo de archivo (firma) y SHA-256 por versión.`} />
        <Check ok label="Bitácora de auditoría" detail="Accesos, cargas, descargas, validaciones, cambios de permisos y consultas de datos cifrados." />
      </ul>
    </section>
  );
}

function Backups({ info }: { info: { storage: string; demoDocs: number; lastAlerts: string | null } }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="mb-2 font-semibold text-marino">Respaldo lógico (JSON)</h2>
        <p className="mb-4 text-sm text-slate-600">Descarga catálogos, metadatos de documentos, registros, obligaciones, permisos y bitácora. No incluye los binarios de los archivos ni los datos cifrados.</p>
        <a className="btn btn-dark" href="/api/v1/backup"><DatabaseBackup size={16} /> Descargar respaldo</a>
      </section>
      <section className="card p-5 text-sm text-slate-600">
        <h2 className="mb-2 font-semibold text-marino">Respaldo completo</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Base de datos PostgreSQL (Supabase): respaldos diarios automáticos según su plan, o <code>npm run backup</code> (pg_dump).</li>
          <li>Almacenamiento de archivos: driver <b>{info.storage}</b>{info.storage === "db" ? " (los archivos viven en la base de datos y se incluyen en pg_dump)." : "."}</li>
          <li>Última ejecución de alertas: {info.lastAlerts ? fmtDate(info.lastAlerts, true) : "—"}.</li>
          <li>Documentos de demostración cargados: <b>{info.demoDocs}</b>. Elimínelos con <code>npm run db:purge-demo</code> antes de operar con información real.</li>
        </ul>
      </section>
    </div>
  );
}
