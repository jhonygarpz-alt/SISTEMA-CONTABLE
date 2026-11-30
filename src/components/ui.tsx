import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Light } from "@/lib/compliance-core";
import { STATUS_LABELS } from "@/lib/constants";
import { Inbox } from "lucide-react";

export function PageHeader({ title, subtitle, icon, actions, breadcrumb }: { title: string; subtitle?: string; icon?: ReactNode; actions?: ReactNode; breadcrumb?: { label: string; href?: string }[] }) {
  return (
    <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {breadcrumb && (
          <nav className="mb-1 flex flex-wrap items-center gap-1 text-xs text-slate-500">
            {breadcrumb.map((b, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span className="text-slate-300">/</span>}
                {b.href ? <Link className="hover:text-petroleo hover:underline" href={b.href}>{b.label}</Link> : <span className="text-slate-600">{b.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight text-marino md:text-[26px]">
          {icon && <span className="text-petroleo">{icon}</span>}
          {title}
        </h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("card animate-fade-in", className)}>{children}</section>;
}

export function CardHead({ title, icon, right }: { title: ReactNode; icon?: ReactNode; right?: ReactNode }) {
  return (
    <div className="card-head">
      <h2 className="card-title">
        {icon}
        {title}
      </h2>
      {right && <div className="text-xs text-white/85">{right}</div>}
    </div>
  );
}

export function CardPlainHead({ title, icon, right, subtitle }: { title: ReactNode; icon?: ReactNode; right?: ReactNode; subtitle?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3">
      <div>
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-marino">
          {icon && <span className="text-petroleo">{icon}</span>}
          {title}
        </h2>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

const LIGHT_STYLE: Record<Light, { dot: string; pill: string; label: string }> = {
  VERDE: { dot: "bg-institucional", pill: "bg-institucional-100 text-institucional-700", label: "Completo y vigente" },
  AMARILLO: { dot: "bg-amber-400", pill: "bg-amber-100 text-amber-800", label: "Pendiente / por vencer" },
  ROJO: { dot: "bg-red-500", pill: "bg-red-100 text-red-700", label: "Vencido / fuera de plazo" },
  GRIS: { dot: "bg-slate-300", pill: "bg-slate-100 text-slate-500", label: "Sin registrar" },
};

export function LightDot({ light, className, title }: { light: Light; className?: string; title?: string }) {
  return <span title={title ?? LIGHT_STYLE[light].label} className={cn("inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white", LIGHT_STYLE[light].dot, className)} />;
}

export function LightPill({ light, children }: { light: Light; children?: ReactNode }) {
  return (
    <span className={cn("badge", LIGHT_STYLE[light].pill)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", LIGHT_STYLE[light].dot)} />
      {children ?? LIGHT_STYLE[light].label}
    </span>
  );
}

export function LightLegend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
      {(Object.keys(LIGHT_STYLE) as Light[]).map((l) => (
        <span key={l} className="flex items-center gap-1.5">
          <LightDot light={l} /> {LIGHT_STYLE[l].label}
        </span>
      ))}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  BORRADOR: "bg-slate-100 text-slate-600",
  EN_REVISION: "bg-amber-100 text-amber-800",
  VALIDADO: "bg-institucional-100 text-institucional-700",
  RECHAZADO: "bg-red-100 text-red-700",
  PENDIENTE: "bg-amber-100 text-amber-800",
  CUMPLIDA: "bg-institucional-100 text-institucional-700",
  CANCELADA: "bg-slate-100 text-slate-500",
  ACTIVA: "bg-institucional-100 text-institucional-700",
  INACTIVA: "bg-slate-200 text-slate-600",
};
const EXTRA_LABELS: Record<string, string> = { PENDIENTE: "Pendiente", CUMPLIDA: "Cumplida", CANCELADA: "Cancelada", ACTIVA: "Activa", INACTIVA: "Inactiva" };

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("badge", STATUS_STYLE[status] ?? "bg-slate-100 text-slate-600")}>{STATUS_LABELS[status] ?? EXTRA_LABELS[status] ?? status}</span>;
}

export function DemoBadge({ className }: { className?: string }) {
  return <span className={cn("badge border border-orange-200 bg-orange-50 text-orange-700", className)} title="Información de demostración: no corresponde a datos reales">DEMO</span>;
}

export function Progress({ value, light }: { value: number | null; light?: Light }) {
  const v = Math.max(0, Math.min(100, value ?? 0));
  const color = light ? LIGHT_STYLE[light].dot : v >= 90 ? "bg-institucional" : v >= 70 ? "bg-amber-400" : "bg-red-500";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cn("h-full rounded-full transition-all duration-500", value == null ? "bg-slate-300" : color)} style={{ width: `${value == null ? 0 : v}%` }} />
    </div>
  );
}

export function Empty({ title = "Sin información", text, icon, action }: { title?: string; text?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-petroleo-50 p-3 text-petroleo">{icon ?? <Inbox size={22} />}</div>
      <p className="font-semibold text-marino">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Kpi({ label, value, icon, hint, tone = "petroleo", href, footer }: { label: string; value: ReactNode; icon: ReactNode; hint?: ReactNode; tone?: "petroleo" | "verde" | "ambar" | "rojo"; href?: string; footer?: ReactNode }) {
  const toneCls = { petroleo: "bg-petroleo-50 text-petroleo", verde: "bg-institucional-50 text-institucional-700", ambar: "bg-amber-50 text-amber-700", rojo: "bg-red-50 text-red-600" }[tone];
  const body = (
    <div className="card flex h-full items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-elevated">
      <div className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-xl", toneCls)}>{icon}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-slate-500">{label}</p>
        <div className="flex flex-wrap items-baseline gap-2">
          <p className="truncate text-[22px] font-bold tracking-tight text-marino">{value}</p>
          {hint}
        </div>
        {footer && <div className="mt-0.5 text-[11px] text-slate-400">{footer}</div>}
      </div>
    </div>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

export function Delta({ value, inverse = false }: { value: number | null; inverse?: boolean }) {
  if (value == null || !isFinite(value)) return null;
  const up = value >= 0;
  const good = inverse ? !up : up;
  return <span className={cn("badge", good ? "bg-institucional-100 text-institucional-700" : "bg-red-100 text-red-600")}>{up ? "▲" : "▼"} {Math.abs(value).toFixed(1)}%</span>;
}
