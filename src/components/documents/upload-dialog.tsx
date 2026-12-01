"use client";

import { useRef, useState } from "react";
import { UploadCloud, FileText, X, Upload } from "lucide-react";
import { Modal, apiFetch, useMutation } from "../client-ui";
import { MODULES, MONTHS, QUARTERS } from "@/lib/constants";
import { fmtBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

export type Opt = { id: string; name: string };
export type CatOpt = { id: string; name: string; module: string; periodicity: string };

const ACCEPT = ".pdf,.xls,.xlsx,.csv,.xml,.doc,.docx,.jpg,.jpeg,.png";

export function UploadDialog({
  companies,
  categories,
  users,
  defaults,
  trigger,
}: {
  companies: Opt[];
  categories: CatOpt[];
  users: Opt[];
  defaults: { companyId?: string; categoryId?: string; year: number; month?: number | null };
  trigger?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [companyId, setCompanyId] = useState(defaults.companyId ?? companies[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(defaults.categoryId ?? categories[0]?.id ?? "");
  const [year, setYear] = useState(defaults.year);
  const [month, setMonth] = useState<number | "">(defaults.month ?? new Date().getMonth() + 1);
  const [title, setTitle] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [issuedAt, setIssuedAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [observations, setObservations] = useState("");
  const [submit, setSubmit] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const { run, busy } = useMutation();
  const cat = categories.find((c) => c.id === categoryId);

  const add = (list: FileList | null) => list && setFiles((f) => [...f, ...Array.from(list)].slice(0, 20));

  async function send() {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    fd.set("companyId", companyId);
    fd.set("categoryId", categoryId);
    fd.set("fiscalYear", String(year));
    if (month !== "" && cat?.periodicity !== "ANUAL") fd.set("month", String(month));
    if (title) fd.set("title", title);
    if (responsibleId) fd.set("responsibleId", responsibleId);
    if (issuedAt) fd.set("issuedAt", issuedAt);
    if (expiresAt) fd.set("expiresAt", expiresAt);
    if (observations) fd.set("observations", observations);
    fd.set("submit", String(submit));
    const r = await run(() => apiFetch<{ created: unknown[] }>("/api/v1/documents", { form: fd }), `${files.length} documento(s) cargado(s)${submit ? " y enviado(s) a revisión" : ""}`);
    if (r) {
      setFiles([]);
      setTitle("");
      setObservations("");
      setOpen(false);
    }
  }

  const years = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() + 1 - i);

  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger ?? <button className="btn btn-primary"><Upload size={16} /> Cargar documentos</button>}</span>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Cargar documentos"
        size="lg"
        footer={
          <>
            <label className="mr-auto flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={submit} onChange={(e) => setSubmit(e.target.checked)} className="h-4 w-4 accent-[#80BF42]" /> Enviar a revisión al cargar
            </label>
            <button className="btn btn-outline" onClick={() => setOpen(false)}>Cancelar</button>
            <button className="btn btn-primary" disabled={busy || !files.length || !companyId || !categoryId} onClick={send}>
              {busy ? "Cargando…" : `Cargar ${files.length || ""} archivo(s)`}
            </button>
          </>
        }
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            add(e.dataTransfer.files);
          }}
          onClick={() => input.current?.click()}
          className={cn("flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition", drag ? "border-institucional bg-institucional-50" : "border-slate-300 bg-slate-50 hover:border-petroleo/50")}
          data-testid="dropzone"
        >
          <UploadCloud size={36} className="text-petroleo" />
          <p className="mt-2 font-semibold text-marino">Arrastre y suelte sus archivos aquí</p>
          <p className="text-sm text-slate-500">o haga clic para seleccionar · PDF, Excel, XML, Word, JPG, PNG · máx. 20 archivos</p>
          <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => add(e.target.files)} data-testid="file-input" />
        </div>
        {files.length > 0 && (
          <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto">
            {files.map((f, i) => (
              <li key={i} className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-sm ring-1 ring-slate-200">
                <FileText size={16} className="text-petroleo" />
                <span className="flex-1 truncate">{f.name}</span>
                <span className="text-xs text-slate-400">{fmtBytes(f.size)}</span>
                <button onClick={() => setFiles((s) => s.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-500" aria-label="Quitar"><X size={16} /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Empresa</label>
            <select className="input" value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Categoría</label>
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {MODULES.map((m) => (
                <optgroup key={m.key} label={m.name}>
                  {categories.filter((c) => c.module === m.key).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Ejercicio fiscal</label>
            <select className="input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {years.map((y) => <option key={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label className="label">{cat?.periodicity === "TRIMESTRAL" ? "Periodo (trimestre)" : "Periodo (mes)"}</label>
            <select className="input" value={cat?.periodicity === "ANUAL" ? "" : month} disabled={cat?.periodicity === "ANUAL"} onChange={(e) => setMonth(e.target.value ? Number(e.target.value) : "")}>
              {cat?.periodicity !== "MENSUAL" && cat?.periodicity !== "TRIMESTRAL" && <option value="">Anual / sin periodo</option>}
              {cat?.periodicity === "TRIMESTRAL" ? QUARTERS.map((q) => <option key={q.q} value={q.lastMonth}>{q.label}</option>) : MONTHS.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Título {files.length > 1 && <span className="normal-case text-slate-400">(con varios archivos se usa el nombre de cada archivo)</span>}</label>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} disabled={files.length > 1} placeholder="Ej. Balanza de comprobación octubre" />
          </div>
          <div>
            <label className="label">Responsable</label>
            <select className="input" value={responsibleId} onChange={(e) => setResponsibleId(e.target.value)}>
              <option value="">— Sin asignar —</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Emisión</label>
              <input type="date" className="input" value={issuedAt} onChange={(e) => setIssuedAt(e.target.value)} />
            </div>
            <div>
              <label className="label">Vigencia</label>
              <input type="date" className="input" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="label">Observaciones</label>
            <textarea className="input min-h-[70px]" value={observations} onChange={(e) => setObservations(e.target.value)} />
          </div>
        </div>
      </Modal>
    </>
  );
}
