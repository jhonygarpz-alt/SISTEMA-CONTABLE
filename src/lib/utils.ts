import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function toNumber(v: unknown): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  if (typeof v === "object" && v && "toNumber" in v) return (v as { toNumber(): number }).toNumber();
  return Number(v) || 0;
}

export function shortCompanyName(name: string) {
  // Quita el régimen societario: SA DE CV, SAPI DE CV, S DE RL DE CV, ", SOFOM, ENR", etc.
  return name.replace(/\s+(S\.?A\.?P\.?I\.?|S\.?A\.?|S\.?\s*DE\s*R\.?L\.?|S\.?C\.?|A\.?C\.?)(\s+DE\s+C\.?V\.?)?(\s*,.*)?$/i, "").trim();
}

export function safeFileName(name: string) {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return base.replace(/[^\w.\- ]+/g, "_").slice(0, 150) || "archivo";
}

export function fileExt(name: string) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

/** "TRANER TRANSPORTES" → "Traner Transportes"; conserva siglas cortas (OD) y conectores en minúscula */
export function titleCase(s: string) {
  const lower = new Set(["de", "del", "la", "las", "los", "y", "e", "en"]);
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => (i > 0 && lower.has(w) ? w : w.length <= 2 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}
