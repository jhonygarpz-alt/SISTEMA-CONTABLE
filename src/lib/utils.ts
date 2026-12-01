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
  return name.replace(/\s+S\.?A\.? de C\.?V\.?$/i, "").trim();
}

export function safeFileName(name: string) {
  const base = name.normalize("NFD").replace(/[̀-ͯ]/g, "");
  return base.replace(/[^\w.\- ]+/g, "_").slice(0, 150) || "archivo";
}

export function fileExt(name: string) {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}
