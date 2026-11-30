import { Calculator, FileSpreadsheet, Scale, BarChart3, FolderClosed, ArrowLeftRight, ShieldCheck, type LucideIcon } from "lucide-react";
import type { ModuleKey } from "@prisma/client";

export const MODULE_ICON: Record<ModuleKey, LucideIcon> = { CONTABLE: Calculator, FISCAL: FileSpreadsheet, LEGAL: Scale };
export const ReportIcon = BarChart3;

export function categoryIcon(code: string): LucideIcon {
  if (code === "interco") return ArrowLeftRight;
  if (code === "certificados") return ShieldCheck;
  return FolderClosed;
}
