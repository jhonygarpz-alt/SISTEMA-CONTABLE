"use client";

import Link from "next/link";
import { AlertTriangle, CheckCheck, CheckCircle2, Info, RefreshCcw, Trash2, XCircle, ClipboardCheck, UserPlus } from "lucide-react";
import { apiFetch, useMutation } from "@/components/client-ui";
import { Empty } from "@/components/ui";
import { fmtDate, fmtRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

type N = { id: string; kind: string; severity: string; title: string; message: string; link: string | null; readAt: string | null; createdAt: string };

export function NotificationList({ items, isAdmin }: { items: N[]; isAdmin: boolean }) {
  const { run, busy } = useMutation();
  const iconOf = (n: N) => (n.kind === "RECHAZO" ? XCircle : n.kind === "VALIDACION" ? CheckCircle2 : n.kind === "REVISION" ? ClipboardCheck : n.kind === "ASIGNACION" ? UserPlus : n.severity === "info" ? Info : AlertTriangle);
  return (
    <section className="card">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
        <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => run(() => apiFetch("/api/v1/notifications", { method: "PATCH", body: { all: true } }), "Todas marcadas como leídas")}><CheckCheck size={14} /> Marcar todas como leídas</button>
        <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run(() => apiFetch("/api/v1/notifications", { method: "DELETE", body: { all: true } }), "Notificaciones leídas eliminadas")}><Trash2 size={14} /> Limpiar leídas</button>
        {isAdmin && <button className="btn btn-ghost btn-sm ml-auto" disabled={busy} onClick={() => run(() => apiFetch("/api/v1/cron/alerts", { method: "POST" }), "Alertas recalculadas")}><RefreshCcw size={14} /> Recalcular alertas ahora</button>}
      </div>
      {items.length === 0 && <Empty title="Sin notificaciones" />}
      <ul className="divide-y divide-slate-100">
        {items.map((n) => {
          const Icon = iconOf(n);
          return (
            <li key={n.id} className={cn("flex items-start gap-3 px-4 py-3 transition", !n.readAt && "bg-petroleo-50/40")}>
              <Icon size={20} className={cn("mt-0.5 shrink-0", n.severity === "danger" ? "text-red-500" : n.severity === "warning" ? "text-amber-500" : n.severity === "success" ? "text-institucional" : "text-petroleo")} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm", !n.readAt ? "font-semibold text-marino" : "text-slate-700")}>{n.title}</p>
                <p className="text-sm text-slate-500">{n.message}</p>
                <p className="text-[11px] text-slate-400" title={fmtDate(n.createdAt, true)}>{fmtRelative(n.createdAt)}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                {n.link && <Link href={n.link} onClick={() => !n.readAt && apiFetch("/api/v1/notifications", { method: "PATCH", body: { ids: [n.id] } })} className="btn btn-outline btn-sm">Ver</Link>}
                <button className="btn btn-ghost btn-sm" onClick={() => run(() => apiFetch("/api/v1/notifications", { method: "PATCH", body: { ids: [n.id], unread: !!n.readAt } }))}>{n.readAt ? "Marcar no leída" : "Marcar leída"}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
