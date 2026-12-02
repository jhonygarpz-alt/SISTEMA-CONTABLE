"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { apiFetch, ConfirmButton, useMutation } from "./client-ui";
import { cn } from "@/lib/utils";

export function logoUrl(id: string, v?: string | Date | null) {
  return v ? `/api/v1/companies/${id}/logo?v=${new Date(v).getTime()}` : null;
}

/** Logotipo o iniciales de la empresa */
export function CompanyAvatar({ id, name, logoUpdatedAt, size = 32, className }: { id: string; name: string; logoUpdatedAt?: string | Date | null; size?: number; className?: string }) {
  const [err, setErr] = useState(false);
  const url = logoUrl(id, logoUpdatedAt);
  const initials = name.replace(/\s+(SA|SAPI|S DE RL).*$/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span className={cn("inline-grid shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white", className)} style={{ width: size, height: size }}>
      {url && !err ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Logotipo de ${name}`} className="h-full w-full object-contain p-0.5" onError={() => setErr(true)} />
      ) : (
        <span className="text-[11px] font-bold text-petroleo" style={{ fontSize: Math.max(10, size * 0.34) }}>{initials}</span>
      )}
    </span>
  );
}

/** Campo para subir / cambiar / quitar el logotipo de una empresa */
export function CompanyLogoField({ id, name, logoUpdatedAt, canEdit }: { id: string; name: string; logoUpdatedAt: string | null; canEdit: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const { run, busy } = useMutation();
  const upload = (file?: File | null) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    return run(() => apiFetch(`/api/v1/companies/${id}/logo`, { form: fd }), "Logotipo actualizado");
  };
  return (
    <div className="flex items-center gap-4">
      <div
        onDragOver={(e) => { if (!canEdit) return; e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (canEdit) upload(e.dataTransfer.files?.[0]); }}
        onClick={() => canEdit && input.current?.click()}
        className={cn("grid h-24 w-40 place-items-center rounded-xl border-2 border-dashed bg-white transition", canEdit && "cursor-pointer hover:border-petroleo/50", drag ? "border-institucional bg-institucional-50" : "border-slate-300")}
        title={canEdit ? "Haga clic o arrastre una imagen" : undefined}
      >
        {logoUpdatedAt ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl(id, logoUpdatedAt)!} alt={`Logotipo de ${name}`} className="max-h-20 max-w-36 object-contain" />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs text-slate-400"><ImagePlus size={22} /> {canEdit ? "Subir logotipo" : "Sin logotipo"}</span>
        )}
      </div>
      {canEdit && (
        <div className="space-y-2">
          <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => input.current?.click()}><ImagePlus size={14} /> {logoUpdatedAt ? "Cambiar logotipo" : "Subir logotipo"}</button>
          {logoUpdatedAt && (
            <ConfirmButton className="btn btn-ghost btn-sm text-red-600" message={`¿Quitar el logotipo de ${name}?`} onConfirm={() => run(() => apiFetch(`/api/v1/companies/${id}/logo`, { method: "DELETE" }), "Logotipo eliminado")}>
              <Trash2 size={14} /> Quitar
            </ConfirmButton>
          )}
          <p className="text-[11px] text-slate-400">PNG o JPG · máx. 2 MB · se recomienda fondo blanco o transparente</p>
          <input ref={input} type="file" accept="image/png,image/jpeg" className="hidden" onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} data-testid="logo-input" />
        </div>
      )}
    </div>
  );
}
