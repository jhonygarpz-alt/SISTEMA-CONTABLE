"use client";

import { useState } from "react";
import { Building2, Calculator, FileSpreadsheet, Scale, FileWarning, FileClock, CalendarClock, Users, Coins, Crown, History, FileDown, Eye, Sheet, Lock, FileSearch } from "lucide-react";
import { MONTHS, MODULES } from "@/lib/constants";
import { Modal } from "@/components/client-ui";
import { cn } from "@/lib/utils";

const ICONS: Record<string, typeof Building2> = { building: Building2, calculator: Calculator, fiscal: FileSpreadsheet, scale: Scale, missing: FileWarning, expired: FileClock, calendar: CalendarClock, users: Users, money: Coins, executive: Crown, history: History, audit: FileSearch };

export function ReportCenter({ reports, companies, canExport, defaultCompanyId = "" }: { reports: { key: string; title: string; description: string; icon: string }[]; companies: { id: string; name: string }[]; canExport: boolean; defaultCompanyId?: string }) {
  const [companyId, setCompanyId] = useState(defaultCompanyId);
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState("");
  const [module, setModule] = useState("");
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(null);
  const qs = (format: string, inline = false) => {
    const q = new URLSearchParams({ format, year: String(year) });
    if (companyId) q.set("companyId", companyId);
    if (month) q.set("month", month);
    if (module) q.set("module", module);
    if (inline) q.set("inline", "1");
    return q.toString();
  };
  return (
    <div className="space-y-5">
      <section className="card flex flex-wrap items-end gap-3 p-4">
        <div><label className="label">Empresa</label><select className="input min-w-[220px]" value={companyId} onChange={(e) => setCompanyId(e.target.value)}><option value="">Todas (consolidado)</option>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label className="label">Ejercicio</label><select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>{Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i).map((y) => <option key={y}>{y}</option>)}</select></div>
        <div><label className="label">Mes</label><select className="input" value={month} onChange={(e) => setMonth(e.target.value)}><option value="">Todo el ejercicio</option>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</select></div>
        <div><label className="label">Módulo</label><select className="input" value={module} onChange={(e) => setModule(e.target.value)}><option value="">Todos</option>{MODULES.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}</select></div>
        {!canExport && <p className="flex items-center gap-1.5 text-sm text-amber-700"><Lock size={14} /> Su perfil no tiene permiso de exportación.</p>}
      </section>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {reports.map((r) => {
          const Icon = ICONS[r.icon] ?? FileDown;
          return (
            <article key={r.key} className={cn("card flex flex-col p-4 transition hover:-translate-y-0.5 hover:shadow-elevated", r.key === "ejecutivo-consolidado" && "ring-2 ring-institucional/50")}>
              <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-petroleo-50 text-petroleo"><Icon size={22} /></span>
                <div>
                  <h3 className="font-semibold text-marino">{r.title}</h3>
                  <p className="text-sm text-slate-500">{r.description}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2 pt-1">
                <button className="btn btn-outline btn-sm" disabled={!canExport} onClick={() => setPreview({ title: r.title, url: `/api/v1/reports/${r.key}?${qs("pdf", true)}` })}><Eye size={14} /> Vista previa</button>
                <a className={cn("btn btn-dark btn-sm", !canExport && "pointer-events-none opacity-50")} href={`/api/v1/reports/${r.key}?${qs("pdf")}`}><FileDown size={14} /> PDF</a>
                <a className={cn("btn btn-primary btn-sm", !canExport && "pointer-events-none opacity-50")} href={`/api/v1/reports/${r.key}?${qs("xlsx")}`}><Sheet size={14} /> Excel</a>
              </div>
            </article>
          );
        })}
      </div>
      {preview && (
        <Modal open onClose={() => setPreview(null)} title={preview.title} size="xl">
          <iframe src={preview.url} title={preview.title} className="h-[72vh] w-full rounded-lg border" />
        </Modal>
      )}
    </div>
  );
}
