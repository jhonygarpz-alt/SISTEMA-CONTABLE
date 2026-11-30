"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Bell, ChevronDown, LogOut, Menu, Search, Settings, CheckCheck, UserCircle2 } from "lucide-react";
import { Sidebar, type NavFlags } from "./sidebar";
import { Logo } from "../logo";
import { apiFetch } from "../client-ui";
import { cn } from "@/lib/utils";
import { fmtRelative } from "@/lib/format";

type Notif = { id: string; title: string; message: string; link: string | null; severity: string; readAt: string | null; createdAt: string };

function useOutside(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && cb();
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [ref, cb]);
}

export function AppShell({ user, flags, children }: { user: { name: string; email: string; roleName: string }; flags: NavFlags; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [notifs, setNotifs] = useState<Notif[] | null>(null);
  const [unread, setUnread] = useState(flags.notifications);
  const router = useRouter();
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useOutside(bellRef, () => setBell(false));
  useOutside(menuRef, () => setMenu(false));
  useEffect(() => setUnread(flags.notifications), [flags.notifications]);

  async function openBell() {
    setBell((b) => !b);
    const r = await apiFetch<{ items: Notif[]; unread: number }>("/api/v1/notifications?limit=8").catch(() => null);
    if (r) {
      setNotifs(r.items);
      setUnread(r.unread);
    }
  }
  async function markAll() {
    await apiFetch("/api/v1/notifications", { method: "PATCH", body: { all: true } });
    setUnread(0);
    setNotifs((n) => n?.map((x) => ({ ...x, readAt: new Date().toISOString() })) ?? null);
    router.refresh();
  }
  async function logout() {
    await apiFetch("/api/v1/auth/logout", { method: "POST" }).catch(() => null);
    window.location.href = "/login";
  }
  const initials = user.name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  return (
    <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 bg-gradient-to-r from-marino via-petroleo to-marino px-3 text-white shadow-md md:px-5">
          <button className="rounded-lg p-2 hover:bg-white/10 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menú">
            <Menu size={22} />
          </button>
          <Link href="/" className="flex shrink-0 items-center lg:w-[236px]">
            <span className="hidden sm:block"><Logo /></span>
            <span className="sm:hidden"><Logo compact /></span>
          </Link>
          <div className="mx-2 hidden h-8 w-px bg-white/25 xl:block" />
          <p className="hidden truncate text-[17px] font-semibold text-white/95 xl:block">Sistema Contable, Fiscal y Legal</p>
          <form
            className="ml-auto hidden max-w-md flex-1 md:block"
            onSubmit={(e) => {
              e.preventDefault();
              if (q.trim()) router.push(`/buscar?q=${encodeURIComponent(q.trim())}`);
            }}
          >
            <label className="relative block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar documentos, empresas, cuentas…" className="w-full rounded-full border-0 bg-white py-2 pl-9 pr-4 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-institucional" aria-label="Búsqueda general" />
            </label>
          </form>
          <Link href="/buscar" className="ml-auto rounded-lg p-2 hover:bg-white/10 md:hidden" aria-label="Buscar"><Search size={20} /></Link>

          <div ref={bellRef} className="relative">
            <button onClick={openBell} className="relative rounded-full p-2 hover:bg-white/10" aria-label="Notificaciones">
              <Bell size={22} />
              {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] font-bold">{unread > 99 ? "99+" : unread}</span>}
            </button>
            {bell && (
              <div className="absolute right-0 mt-2 w-[min(380px,calc(100vw-1.5rem))] animate-fade-in overflow-hidden rounded-xl bg-white text-slate-700 shadow-elevated">
                <div className="flex items-center justify-between border-b px-4 py-2.5">
                  <p className="font-semibold text-marino">Notificaciones</p>
                  <button onClick={markAll} className="flex items-center gap-1 text-xs font-medium text-petroleo hover:underline"><CheckCheck size={14} /> Marcar todas como leídas</button>
                </div>
                <div className="scroll-thin max-h-96 overflow-y-auto">
                  {!notifs && <p className="p-4 text-sm text-slate-400">Cargando…</p>}
                  {notifs?.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Sin notificaciones</p>}
                  {notifs?.map((n) => (
                    <Link
                      key={n.id}
                      href={n.link || "/notificaciones"}
                      onClick={() => {
                        setBell(false);
                        if (!n.readAt) apiFetch("/api/v1/notifications", { method: "PATCH", body: { ids: [n.id] } }).then(() => setUnread((u) => Math.max(0, u - 1)));
                      }}
                      className={cn("flex gap-3 border-b border-slate-50 px-4 py-3 text-sm hover:bg-slate-50", !n.readAt && "bg-petroleo-50/40")}
                    >
                      <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.severity === "danger" ? "bg-red-500" : n.severity === "warning" ? "bg-amber-400" : n.severity === "success" ? "bg-institucional" : "bg-petroleo")} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate", !n.readAt ? "font-semibold text-marino" : "text-slate-600")}>{n.title}</span>
                        <span className="block truncate text-xs text-slate-500">{n.message}</span>
                        <span className="text-[11px] text-slate-400">{fmtRelative(n.createdAt)}</span>
                      </span>
                    </Link>
                  ))}
                </div>
                <Link href="/notificaciones" onClick={() => setBell(false)} className="block bg-slate-50 py-2.5 text-center text-sm font-semibold text-petroleo hover:bg-slate-100">Ver todas</Link>
              </div>
            )}
          </div>

          <div ref={menuRef} className="relative">
            <button onClick={() => setMenu((m) => !m)} className="flex items-center gap-1.5 rounded-full p-1 hover:bg-white/10" aria-label="Menú de usuario">
              <span className="relative grid h-9 w-9 place-items-center rounded-full border-2 border-white text-sm font-bold">
                {initials}
                <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-petroleo bg-institucional" />
              </span>
              <ChevronDown size={16} className="hidden sm:block" />
            </button>
            {menu && (
              <div className="absolute right-0 mt-2 w-64 animate-fade-in overflow-hidden rounded-xl bg-white text-slate-700 shadow-elevated">
                <div className="border-b px-4 py-3">
                  <p className="truncate font-semibold text-marino">{user.name}</p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                  <span className="badge mt-1.5 bg-petroleo-50 text-petroleo">{user.roleName}</span>
                </div>
                <Link href="/configuracion?tab=sesiones" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50"><UserCircle2 size={16} /> Mi cuenta y sesiones</Link>
                <Link href="/configuracion" onClick={() => setMenu(false)} className="flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-slate-50"><Settings size={16} /> Configuración</Link>
                <button onClick={logout} className="flex w-full items-center gap-2 border-t px-4 py-2.5 text-sm text-red-600 hover:bg-red-50"><LogOut size={16} /> Cerrar sesión</button>
              </div>
            )}
          </div>
        </header>
      <div className="flex flex-1">
      <Sidebar flags={{ ...flags, notifications: unread }} open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
        <footer className="px-6 pb-5 text-center text-[11px] text-slate-400">© {new Date().getFullYear()} Optima Dual Solutions® · Sistema Integral de Gestión Contable, Fiscal y Legal</footer>
      </div>
      </div>
    </div>
  );
}
