import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck, CalendarClock, Grid3x3 } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { companyScope, sp, spInt, type SP } from "@/lib/context";
import { computeCompliance } from "@/lib/services/compliance";
import { Card, CardHead, CardPlainHead, LightDot, LightLegend, LightPill, PageHeader, Progress, Empty, StatusBadge } from "@/components/ui";
import { CompanySelect } from "@/components/company-select";
import { FilterSelect } from "@/components/client-ui";
import { MODULE_ICON, categoryIcon } from "@/components/icons";
import { moduleBySlug, MONTHS_SHORT, PERIODICITY_LABELS } from "@/lib/constants";
import { daysUntil, fmtDate, fmtMoney, fmtPct } from "@/lib/format";
import { cn, toNumber } from "@/lib/utils";
import { CredentialsPanel, GenerateCalendarButton } from "./fiscal-panels";

export default async function ModulePage({ params, searchParams }: { params: Promise<{ modulo: string }>; searchParams: SP }) {
  const p = await requirePage();
  const { modulo } = await params;
  const mod = moduleBySlug(modulo);
  if (!mod) notFound();
  const q = await searchParams;
  const scope = await companyScope(p, sp(q, "empresa"));
  const year = spInt(q, "anio") ?? new Date().getFullYear();
  const comp = await computeCompliance(p, { year, module: mod.key, companyIds: scope.companyIds });
  const Icon = MODULE_ICON[mod.key];
  const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i);
  const focus = scope.company ? comp.companies.find((c) => c.id === scope.company!.id) : null;

  const certCat = comp.categories.find((c) => c.code === "certificados");
  const showCreds = mod.key === "FISCAL" && scope.company && certCat && can(p, "view", { companyId: scope.company.id, module: "FISCAL", categoryId: certCat.id, sensitive: true });
  const creds = showCreds ? await prisma.fiscalCredential.findMany({ where: { companyId: scope.company!.id }, orderBy: { validTo: "asc" } }) : [];
  const obligations =
    mod.key !== "CONTABLE" || scope.company
      ? await prisma.obligation.findMany({
          where: {
            status: "PENDIENTE",
            dueDate: { lte: new Date(Date.now() + 45 * 86400000) },
            ...(scope.company ? { companyId: scope.company.id } : {}),
            type: mod.key === "FISCAL" ? { in: ["FISCAL", "DECLARACION_MENSUAL", "DECLARACION_ANUAL", "CERTIFICADO", "RENOVACION"] } : mod.key === "LEGAL" ? { in: ["LEGAL", "REUNION"] } : mod.key === "AUDITORIA" ? { in: ["AUDITORIA"] } : { in: ["ENTREGA_CONTABLE"] },
          },
          orderBy: { dueDate: "asc" },
          take: 12,
          include: { company: { select: { shortName: true } } },
        })
      : [];
  const legalExpiring =
    mod.key === "LEGAL"
      ? await prisma.document.findMany({ where: { deletedAt: null, status: "VALIDADO", expiresAt: { not: null, lte: new Date(Date.now() + 90 * 86400000) }, category: { module: "LEGAL" }, ...(scope.company ? { companyId: scope.company.id } : {}) }, include: { company: true, category: true }, orderBy: { expiresAt: "asc" }, take: 10 })
      : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Módulo ${mod.name.toLowerCase()}`}
        subtitle={mod.description}
        icon={<Icon size={26} />}
        actions={
          <>
            <CompanySelect companies={scope.companies} value={scope.value} allowAll />
            <FilterSelect name="anio" value={year} options={years.map((y) => ({ value: y, label: `Ejercicio ${y}` }))} />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <p className="text-sm text-slate-500">Cumplimiento {mod.name.toLowerCase()}</p>
          <p className="text-3xl font-bold text-marino">{fmtPct(comp.byModule[mod.key].pct)}</p>
          <div className="mt-2"><Progress value={comp.byModule[mod.key].pct} light={comp.byModule[mod.key].light} /></div>
        </div>
        <div className="card p-4">
          <p className="text-sm text-slate-500">Entregables validados</p>
          <p className="text-3xl font-bold text-marino">{comp.byModule[mod.key].fulfilled}<span className="text-lg text-slate-400"> / {comp.byModule[mod.key].required}</span></p>
          <p className="text-xs text-slate-400">Exigibles al corte</p>
        </div>
        <div className="card flex flex-col justify-center p-4"><LightLegend /></div>
      </div>

      {focus ? (
        <Card>
          <CardHead title={`Categorías · ${scope.company!.name}`} icon={<Icon size={20} />} right={`Ejercicio ${year}`} />
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {comp.categories.map((c) => {
              const r = focus.categories[c.id];
              if (!r) return null;
              const CIcon = categoryIcon(c.code);
              return (
                <Link key={c.id} href={`/modulos/${mod.slug}/${c.code}?empresa=${focus.id}&anio=${year}`} className={cn("group rounded-xl border border-slate-200 bg-gradient-to-b from-white to-slate-50 p-4 transition hover:-translate-y-0.5 hover:border-institucional hover:shadow-card", !r.applies && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-institucional-50 text-institucional-700 group-hover:bg-institucional group-hover:text-white"><CIcon size={20} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold leading-tight text-marino">{c.name}</p>
                      <p className="text-xs text-slate-500">{PERIODICITY_LABELS[c.periodicity]}{c.sensitive ? " · Acceso restringido" : ""}</p>
                    </div>
                    {r.applies ? <LightPill light={r.light}>{fmtPct(r.pct)}</LightPill> : <span className="badge bg-slate-100 text-slate-500">No aplica</span>}
                  </div>
                  {c.periodicity === "MENSUAL" && r.applies && (
                    <div className="mt-3 grid grid-cols-12 gap-1">
                      {Array.from({ length: 12 }, (_, i) => {
                        const per = r.periods.find((x) => x.month === i + 1);
                        return (
                          <div key={i} className="text-center" title={per ? `${MONTHS_SHORT[i]}: ${per.reason}` : `${MONTHS_SHORT[i]}: no exigible`}>
                            <div className={cn("mx-auto h-2 rounded-full", !per ? "bg-slate-100" : per.light === "VERDE" ? "bg-institucional" : per.light === "AMARILLO" ? "bg-amber-400" : per.light === "ROJO" ? "bg-red-500" : "bg-slate-300")} />
                            <span className="text-[9px] text-slate-400">{MONTHS_SHORT[i][0]}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {c.periodicity === "TRIMESTRAL" && r.applies && (
                    <div className="mt-3 grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((q) => {
                        const per = r.periods.find((x) => x.month === q * 3);
                        return (
                          <div key={q} className="text-center" title={per ? `T${q}: ${per.reason}` : `T${q}: no exigible`}>
                            <div className={cn("mx-auto h-2 rounded-full", !per ? "bg-slate-100" : per.light === "VERDE" ? "bg-institucional" : per.light === "AMARILLO" ? "bg-amber-400" : per.light === "ROJO" ? "bg-red-500" : "bg-slate-300")} />
                            <span className="text-[10px] text-slate-400">T{q}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {c.periodicity !== "MENSUAL" && r.applies && c.periodicity === "EVENTUAL" && !r.periods.length && <p className="mt-3 text-xs text-slate-400">Sin registros en el ejercicio</p>}
                  {c.periodicity !== "MENSUAL" && c.periodicity !== "TRIMESTRAL" && r.applies && <p className="mt-3 text-xs text-slate-500">{r.periods[0]?.reason ?? "No exigible aún"}{r.periods[0]?.deadline ? ` · ${fmtDate(r.periods[0].deadline)}` : ""}</p>}
                </Link>
              );
            })}
          </div>
        </Card>
      ) : (
        <Card>
          <CardHead title="Matriz de cumplimiento (empresa × categoría)" icon={<Grid3x3 size={20} />} right={`Ejercicio ${year}`} />
          <div className="scroll-thin overflow-x-auto">
            <table className="table text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 bg-slate-50">Empresa</th>
                  {comp.categories.map((c) => (
                    <th key={c.id} className="min-w-[78px] text-center normal-case" title={c.name}><Link href={`/modulos/${mod.slug}/${c.code}?anio=${year}`} className="hover:text-petroleo">{c.name.length > 16 ? c.name.slice(0, 15) + "…" : c.name}</Link></th>
                  ))}
                  <th className="text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {comp.companies.map((co) => (
                  <tr key={co.id}>
                    <td className="sticky left-0 z-10 bg-white font-medium"><Link className="hover:underline" href={`/modulos/${mod.slug}?empresa=${co.id}&anio=${year}`}>{co.shortName}</Link></td>
                    {comp.categories.map((c) => {
                      const r = co.categories[c.id];
                      return (
                        <td key={c.id} className="text-center">
                          {r ? (r.applies ? <Link href={`/modulos/${mod.slug}/${c.code}?empresa=${co.id}&anio=${year}`} className="inline-flex items-center gap-1"><LightDot light={r.light} title={`${c.name}: ${fmtPct(r.pct)}`} /><span className="text-slate-500">{fmtPct(r.pct)}</span></Link> : <span className="text-slate-300">N/A</span>) : <span className="text-slate-300">🔒</span>}
                        </td>
                      );
                    })}
                    <td className="text-right font-semibold">{fmtPct(co.byModule[mod.key].pct)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {obligations.length > 0 || mod.key === "FISCAL" || mod.key === "LEGAL" ? (
        <Card>
          <CardPlainHead
            title={mod.key === "FISCAL" ? "Obligaciones fiscales pendientes" : mod.key === "LEGAL" ? "Compromisos legales" : mod.key === "AUDITORIA" ? "Compromisos de auditoría" : "Entregas de información contable"}
            icon={<CalendarClock size={18} />}
            subtitle="Atrasadas y próximas 45 días"
            right={
              <div className="flex gap-2">
                {(mod.key === "FISCAL" || mod.key === "LEGAL") && scope.company && can(p, "create", { companyId: scope.company.id, module: mod.key }) && <GenerateCalendarButton companyId={scope.company.id} year={year} />}
                <Link href="/calendario" className="btn btn-outline btn-sm">Calendario</Link>
              </div>
            }
          />
          {obligations.length ? (
            <div className="scroll-thin overflow-x-auto">
              <table className="table">
                <thead><tr><th>Fecha límite</th><th>Obligación</th>{!scope.company && <th>Empresa</th>}<th>Situación</th><th className="text-right">Declarado</th></tr></thead>
                <tbody>
                  {obligations.map((o) => {
                    const d = daysUntil(o.dueDate);
                    return (
                      <tr key={o.id}>
                        <td className="whitespace-nowrap">{fmtDate(o.dueDate)}</td>
                        <td><Link href={`/calendario?fecha=${o.dueDate.toISOString().slice(0, 10)}&obligacion=${o.id}`} className="font-medium text-marino hover:underline">{o.title}</Link></td>
                        {!scope.company && <td>{o.company?.shortName ?? "General"}</td>}
                        <td><LightPill light={d < 0 ? "ROJO" : d <= 7 ? "AMARILLO" : "VERDE"}>{d < 0 ? `Atrasada ${-d} días` : d === 0 ? "Vence hoy" : `En ${d} días`}</LightPill></td>
                        <td className="text-right">{o.amountDeclared ? fmtMoney(toNumber(o.amountDeclared)) : "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Sin obligaciones pendientes" text={mod.key === "FISCAL" && scope.company ? "Genere el calendario fiscal del ejercicio para esta empresa." : undefined} />
          )}
        </Card>
      ) : null}

      {mod.key === "FISCAL" && scope.company && (
        <div id="certificados">
          {showCreds ? (
            <CredentialsPanel
              companyId={scope.company.id}
              canCreate={can(p, "create", { companyId: scope.company.id, module: "FISCAL", categoryId: certCat!.id, sensitive: true })}
              canAuthorize={can(p, "authorize", { companyId: scope.company.id, module: "FISCAL", categoryId: certCat!.id, sensitive: true })}
              canDelete={can(p, "delete", { companyId: scope.company.id, module: "FISCAL", categoryId: certCat!.id, sensitive: true })}
              rows={creds.map(({ secretCipher, ...c }) => ({ ...c, validFrom: c.validFrom?.toISOString() ?? null, validTo: c.validTo?.toISOString() ?? null, hasSecret: !!secretCipher, createdAt: c.createdAt.toISOString(), updatedAt: c.updatedAt.toISOString() }))}
            />
          ) : (
            <Card>
              <Empty icon={<ShieldCheck size={22} />} title="Certificados y credenciales fiscales" text="Información restringida. Requiere permiso explícito sobre la categoría Certificados." />
            </Card>
          )}
        </div>
      )}

      {mod.key === "LEGAL" && (
        <Card>
          <CardPlainHead title="Documentos legales con vigencia próxima o vencida" icon={<CalendarClock size={18} />} subtitle="Ventana de 90 días" />
          {legalExpiring.length ? (
            <table className="table">
              <thead><tr><th>Documento</th><th>Empresa</th><th>Categoría</th><th>Vigencia</th><th>Estatus</th></tr></thead>
              <tbody>
                {legalExpiring.map((d) => (
                  <tr key={d.id}><td><Link className="font-medium text-marino hover:underline" href={`/documentos/${d.id}`}>{d.title}</Link></td><td>{d.company.shortName}</td><td>{d.category.name}</td><td>{fmtDate(d.expiresAt)}</td><td><StatusBadge status={d.status} /></td></tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty title="Sin vencimientos legales próximos" text="Registre la vigencia al cargar actas, permisos o confirmaciones para recibir alertas." />
          )}
        </Card>
      )}
    </div>
  );
}
