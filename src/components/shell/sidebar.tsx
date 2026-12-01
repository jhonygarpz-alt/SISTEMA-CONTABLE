"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, Building2, Calculator, FileSpreadsheet, Scale, FolderOpen, BarChart3, CalendarDays, AlertTriangle, Settings,
  Users, ShieldCheck, ScrollText, ClipboardCheck, X, FileSearch,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoMark } from "../logo";
import { APP_VERSION } from "@/lib/constants";

export type NavFlags = { admin: boolean; audit: boolean; notifications: number; pendingReview: number };

export function Sidebar({ flags, open, onClose }: { flags: NavFlags; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const items = [
    { href: "/", label: "Inicio", icon: Home },
    { href: "/empresas", label: "Empresas", icon: Building2 },
    { href: "/modulos/contable", label: "Contable", icon: Calculator },
    { href: "/modulos/fiscal", label: "Fiscal", icon: FileSpreadsheet },
    { href: "/modulos/legal", label: "Legal", icon: Scale },
    { href: "/modulos/auditoria", label: "Auditoría externa", icon: FileSearch },
    { href: "/documentos", label: "Documentos", icon: FolderOpen },
    { href: "/validaciones", label: "Validaciones", icon: ClipboardCheck, badge: flags.pendingReview },
    { href: "/reportes", label: "Reportes", icon: BarChart3 },
    { href: "/calendario", label: "Calendario", icon: CalendarDays },
    { href: "/notificaciones", label: "Avisos y Vencimientos", icon: AlertTriangle, badge: flags.notifications },
  ];
  const admin = [
    ...(flags.admin ? [{ href: "/usuarios", label: "Usuarios", icon: Users }, { href: "/permisos", label: "Permisos", icon: ShieldCheck }] : []),
    ...(flags.audit ? [{ href: "/auditoria", label: "Bitácora de auditoría", icon: ScrollText }] : []),
    { href: "/configuracion", label: "Configuración", icon: Settings },
  ];
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const link = (it: { href: string; label: string; icon: typeof Home; badge?: number }) => {
    const active = isActive(it.href);
    const Icon = it.icon;
    return (
      <Link
        key={it.href}
        href={it.href}
        onClick={onClose}
        className={cn(
          "group relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14.5px] font-medium transition-all duration-150",
          active ? "bg-institucional text-marino shadow-[0_4px_14px_rgba(128,191,66,.35)]" : "text-white/85 hover:bg-white/10 hover:text-white",
        )}
      >
        <Icon size={20} strokeWidth={1.8} className={active ? "text-marino" : "text-white/80 group-hover:text-white"} />
        <span className="flex-1 truncate">{it.label}</span>
        {!!it.badge && <span className="grid min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{it.badge > 99 ? "99+" : it.badge}</span>}
      </Link>
    );
  };

  return (
    <>
      <div className={cn("fixed inset-0 z-40 bg-marino/50 backdrop-blur-sm transition-opacity lg:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")} onClick={onClose} />
      <div className="hidden w-[260px] shrink-0 bg-gradient-to-b from-marino via-petroleo to-marino lg:block lg:fixed lg:bottom-0 lg:left-0 lg:top-16" aria-hidden />
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-gradient-to-b from-marino via-petroleo to-marino text-white transition-transform duration-200 lg:sticky lg:top-16 lg:z-20 lg:h-[calc(100vh-4rem)] lg:translate-x-0 lg:self-start",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between px-4 pb-2 pt-4 lg:hidden">
          <span className="text-sm font-semibold text-white/80">Menú</span>
          <button onClick={onClose} className="rounded-md p-1 hover:bg-white/10" aria-label="Cerrar menú"><X size={18} /></button>
        </div>
        <nav className="scroll-thin flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {items.map(link)}
          <div className="px-3.5 pb-1 pt-5 text-[10px] font-bold uppercase tracking-[.14em] text-white/40">Administración</div>
          {admin.map(link)}
        </nav>
        <div className="mx-4 border-t border-white/15 py-5">
          <div className="flex items-center gap-3 px-1">
            <LogoMark size={44} />
            <div className="leading-tight">
              <p className="font-serif text-[17px] font-bold tracking-wide">OPTIMA</p>
              <p className="font-serif text-[11px] font-bold italic tracking-wide text-[#cfe3f2]">DUAL SOLUTIONS</p>
              <p className="mt-1 text-[10px] text-white/55">{APP_VERSION}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
