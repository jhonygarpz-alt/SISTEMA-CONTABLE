import { Calculator, FileSpreadsheet, Scale, BarChart3, FolderClosed, ArrowLeftRight, ShieldCheck, FileSearch, Ship, Inbox, FileStack, BadgeDollarSign, type LucideIcon } from "lucide-react";
import type { ModuleKey } from "@prisma/client";

export const MODULE_ICON: Record<ModuleKey, LucideIcon> = { CONTABLE: Calculator, FISCAL: FileSpreadsheet, LEGAL: Scale, AUDITORIA: FileSearch };
export const ReportIcon = BarChart3;

export function categoryIcon(code: string): LucideIcon {
  if (code === "interco") return ArrowLeftRight;
  if (code === "certificados") return ShieldCheck;
  if (code === "comercio-exterior-pedimentos") return Ship;
  if (code === "buzon-tributario") return Inbox;
  if (code === "diot-contabilidad-electronica") return FileStack;
  if (code === "saldos-a-favor") return BadgeDollarSign;
  return FolderClosed;
}
