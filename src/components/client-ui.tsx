"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, X, Info } from "lucide-react";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------- Toasts
type Toast = { id: number; kind: "ok" | "error" | "info"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, kind, text }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cn("pointer-events-auto flex animate-fade-in items-start gap-2.5 rounded-xl border bg-white p-3 text-sm shadow-elevated", t.kind === "error" ? "border-red-200" : t.kind === "ok" ? "border-institucional-100" : "border-slate-200")}>
            {t.kind === "ok" ? <CheckCircle2 className="mt-0.5 shrink-0 text-institucional" size={18} /> : t.kind === "error" ? <AlertTriangle className="mt-0.5 shrink-0 text-red-500" size={18} /> : <Info className="mt-0.5 shrink-0 text-petroleo" size={18} />}
            <p className="flex-1 text-slate-700">{t.text}</p>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ---------------------------------------------------------------- API helper
export async function apiFetch<T = unknown>(url: string, opts: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.form ? undefined : { "Content-Type": "application/json" },
    body: opts.form ?? (opts.body ? JSON.stringify(opts.body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Sesión expirada");
  }
  if (!res.ok) throw new Error((data as { error?: string }).error || `Error ${res.status}`);
  return data as T;
}

/** Ejecuta una mutación con toast + refresh */
export function useMutation() {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, okMsg?: string) => {
      setBusy(true);
      try {
        const r = await fn();
        if (okMsg) toast("ok", okMsg);
        router.refresh();
        return r;
      } catch (e) {
        toast("error", (e as Error).message);
        return undefined;
      } finally {
        setBusy(false);
      }
    },
    [toast, router],
  );
  return { run, busy };
}

// ---------------------------------------------------------------- Modal
export function Modal({ open, onClose, title, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open || !mounted) return null;
  const w = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" }[size];
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-marino/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true">
      <div className={cn("flex max-h-[92vh] w-full animate-fade-in flex-col overflow-hidden rounded-t-2xl bg-white shadow-elevated sm:rounded-2xl", w)}>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-petroleo to-marino px-5 py-3.5 text-white">
          <h3 className="text-base font-semibold">{title}</h3>
          <button className="rounded-md p-1 hover:bg-white/10" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmButton({ children, className, message, onConfirm, title = "Confirmar acción", danger = true }: { children: ReactNode; className?: string; message: string; onConfirm: () => Promise<unknown> | void; title?: string; danger?: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        size="sm"
        footer={
          <>
            <button className="btn btn-outline" onClick={() => setOpen(false)}>Cancelar</button>
            <button
              className={cn("btn", danger ? "btn-danger" : "btn-primary")}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onConfirm();
                setBusy(false);
                setOpen(false);
              }}
            >
              {busy ? "Procesando…" : "Confirmar"}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{message}</p>
      </Modal>
    </>
  );
}

// ---------------------------------------------------------------- Filtros por URL
export function useQueryUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return useCallback(
    (patch: Record<string, string | number | null | undefined>, opts: { resetPage?: boolean } = { resetPage: true }) => {
      const params = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "") params.delete(k);
        else params.set(k, String(v));
      }
      if (opts.resetPage && !("page" in patch)) params.delete("page");
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, sp],
  );
}

export function FilterSelect({ name, value, options, placeholder, className }: { name: string; value?: string | number | null; options: { value: string | number; label: string }[]; placeholder?: string; className?: string }) {
  const update = useQueryUpdater();
  return (
    <select className={cn("input w-auto min-w-[140px] py-1.5", className)} value={value ?? ""} onChange={(e) => update({ [name]: e.target.value })} aria-label={placeholder}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function FilterSearch({ name = "q", value, placeholder = "Buscar…" }: { name?: string; value?: string; placeholder?: string }) {
  const update = useQueryUpdater();
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        update({ [name]: v });
      }}
      className="min-w-[200px] flex-1"
    >
      <input className="input py-1.5" value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </form>
  );
}

export function FilterDate({ name, value, label }: { name: string; value?: string; label: string }) {
  const update = useQueryUpdater();
  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-500">
      {label}
      <input type="date" className="input w-auto py-1.5" value={value ?? ""} onChange={(e) => update({ [name]: e.target.value })} />
    </label>
  );
}

export function Pager({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const update = useQueryUpdater();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-slate-500">
      <span>
        {total ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} de ${total}` : "0 resultados"}
      </span>
      <div className="flex gap-1.5">
        <button className="btn btn-outline btn-sm" disabled={page <= 1} onClick={() => update({ page: page - 1 }, { resetPage: false })}>Anterior</button>
        <span className="px-2 py-1.5">Página {page} de {pages}</span>
        <button className="btn btn-outline btn-sm" disabled={page >= pages} onClick={() => update({ page: page + 1 }, { resetPage: false })}>Siguiente</button>
      </div>
    </div>
  );
}
