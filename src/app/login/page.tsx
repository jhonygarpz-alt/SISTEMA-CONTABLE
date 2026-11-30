import { redirect } from "next/navigation";
import { getPrincipal } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { LogoMark } from "@/components/logo";
import { ShieldCheck, FolderLock, BarChart3, CalendarClock } from "lucide-react";

export const metadata = { title: "Inicio de sesión" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getPrincipal()) redirect("/");
  const { next } = await searchParams;
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-marino via-petroleo to-marino p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 top-0 h-full w-72 skew-x-[-14deg] bg-institucional/20" />
        <div className="absolute -right-10 top-0 h-full w-10 skew-x-[-14deg] bg-institucional/60" />
        <div className="relative flex items-center gap-3">
          <LogoMark size={48} />
          <div>
            <p className="text-2xl font-bold">Optima Dual Solutions<sup className="text-xs">®</sup></p>
            <p className="text-sm text-white/70">Sistema Contable, Fiscal y Legal</p>
          </div>
        </div>
        <div className="relative mt-auto max-w-lg">
          <h1 className="text-4xl font-bold leading-tight">Gestión contable, fiscal y legal multiempresa en un solo lugar.</h1>
          <p className="mt-4 text-white/75">Expedientes digitales, semáforo de cumplimiento, calendario de obligaciones e indicadores para Dirección.</p>
          <div className="mt-8 grid grid-cols-2 gap-4 text-sm">
            {[
              [FolderLock, "Expedientes privados por empresa"],
              [ShieldCheck, "Permisos por empresa, módulo y categoría"],
              [CalendarClock, "Alertas a 30, 15, 7, 3 y 1 día"],
              [BarChart3, "Indicadores con información validada"],
            ].map(([Icon, t], i) => {
              const I = Icon as typeof FolderLock;
              return (
                <div key={i} className="flex items-center gap-2.5 rounded-xl bg-white/10 p-3 backdrop-blur">
                  <I size={18} className="text-institucional" /> <span>{t as string}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="flex items-center justify-center bg-nube p-6">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-3 lg:hidden">
            <div className="rounded-xl bg-petroleo p-1"><LogoMark size={40} /></div>
            <div>
              <p className="text-lg font-bold text-petroleo">Optima Dual Solutions®</p>
              <p className="text-xs text-slate-500">Sistema Contable, Fiscal y Legal</p>
            </div>
          </div>
          <div className="card p-7 sm:p-8">
            <h2 className="text-2xl font-bold text-marino">Iniciar sesión</h2>
            <p className="mb-6 mt-1 text-sm text-slate-500">Ingrese sus credenciales institucionales.</p>
            <LoginForm next={next} />
          </div>
          <p className="mt-6 text-center text-xs text-slate-400">Acceso restringido. Toda actividad queda registrada en la bitácora de auditoría.</p>
        </div>
      </div>
    </div>
  );
}
