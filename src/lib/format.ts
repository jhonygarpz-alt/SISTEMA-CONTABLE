import { MONTHS } from "./constants";

const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const mxn2 = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", minimumFractionDigits: 2 });
const num = new Intl.NumberFormat("es-MX");

export const fmtMoney = (n: number | null | undefined, decimals = false) =>
  n == null ? "—" : decimals ? mxn2.format(n) : mxn.format(n);
export const fmtMoneyCompact = (n: number) => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)} M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(0)} k`;
  return `$${n.toFixed(0)}`;
};
export const fmtNumber = (n: number) => num.format(n);
export const fmtPct = (n: number | null) => (n == null ? "—" : `${Math.round(n)}%`);

export function fmtDate(d: Date | string | null | undefined, withTime = false) {
  if (!d) return "—";
  // Fechas sin hora (yyyy-mm-dd) se interpretan a mediodía para evitar desfase por zona horaria
  const date = typeof d === "string" ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T12:00:00` : d) : d;
  return date.toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "America/Mexico_City",
  });
}

export function fmtRelative(d: Date | string) {
  const date = typeof d === "string" ? new Date(d) : d;
  const diff = Date.now() - date.getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "Hace un momento";
  if (min < 60) return `Hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `Hace ${h} h`;
  const days = Math.round(h / 24);
  if (days === 1) return "Ayer";
  if (days < 30) return `Hace ${days} días`;
  return fmtDate(date);
}

export const periodLabel = (year: number, month: number | null | undefined) =>
  month ? `${MONTHS[month - 1]} ${year}` : `Ejercicio ${year}`;

export const fmtBytes = (b: number) =>
  b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 ** 2).toFixed(1)} MB`;

/** Días naturales entre hoy (00:00) y la fecha indicada */
export function daysUntil(d: Date | string, now = new Date()) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const t = new Date(d);
  t.setHours(0, 0, 0, 0);
  return Math.round((t.getTime() - today.getTime()) / 86400000);
}

export function toDateInput(d: Date | string | null | undefined) {
  if (!d) return "";
  return new Date(d).toISOString().slice(0, 10);
}
