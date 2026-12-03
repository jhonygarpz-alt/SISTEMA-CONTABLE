import Link from "next/link";
import type { ModuleKey, Prisma } from "@prisma/client";
import { FolderOpen, Folder, ChevronRight, Building2, CalendarRange, Trash2, Layers, FileStack, Upload } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { scopeWhere } from "@/lib/permissions";
import { companyScope, sp, spInt, type SP } from "@/lib/context";
import { CompanySelect } from "@/components/company-select";
import { listDocuments } from "@/lib/services/documents";
import { toDocRows, uploadOptions } from "@/lib/view";
import { visibleCompanies } from "@/lib/context";
import { Card, PageHeader } from "@/components/ui";
import { DocumentTable } from "@/components/documents/document-table";
import { UploadDialog } from "@/components/documents/upload-dialog";
import { FilterDate, FilterSearch, FilterSelect, Pager } from "@/components/client-ui";
import { MODULES, MONTHS, STATUS_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";

export const metadata = { title: "Explorador documental" };

export default async function DocumentsPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const params = await searchParams;
  // Empresa activa (selector superior): sólo se muestran sus documentos, salvo "Todas las empresas"
  const scope = await companyScope(p, sp(params, "empresa"));
  const companyId = scope.all ? undefined : scope.company?.id;
  const year = spInt(params, "anio");
  const module = sp(params, "modulo")?.toUpperCase() as ModuleKey | undefined;
  const categoryId = sp(params, "categoria");
  const monthRaw = sp(params, "mes");
  const month = monthRaw === "anual" ? "anual" : monthRaw ? Number(monthRaw) : undefined;
  const trash = sp(params, "papelera") === "1";

  const [companies, categories, opts] = await Promise.all([visibleCompanies(p), prisma.category.findMany({ orderBy: { order: "asc" } }), uploadOptions(p)]);
  const base: Prisma.DocumentWhereInput = { AND: [scopeWhere(p, "view") as Prisma.DocumentWhereInput], deletedAt: trash ? { not: null } : null };

  // ---- Conteos para el árbol Empresa → Ejercicio → Módulo → Categoría → Periodo
  const byCompany = await prisma.document.groupBy({ by: ["companyId"], where: base, _count: true });
  const byYear = companyId ? await prisma.document.groupBy({ by: ["fiscalYear"], where: { ...base, companyId }, _count: true, orderBy: { fiscalYear: "desc" } }) : [];
  const byCat = companyId && year ? await prisma.document.groupBy({ by: ["categoryId"], where: { ...base, companyId, fiscalYear: year }, _count: true }) : [];
  const byMonth = companyId && year && categoryId ? await prisma.document.groupBy({ by: ["month"], where: { ...base, companyId, fiscalYear: year, categoryId }, _count: true }) : [];
  const years = [...new Set([new Date().getFullYear(), ...byYear.map((y) => y.fiscalYear)])].sort((a, b) => b - a);
  const count = <T extends { _count: number }>(arr: T[], pred: (x: T) => boolean) => arr.filter(pred).reduce((s, x) => s + x._count, 0);

  const result = await listDocuments(p, {
    companyId,
    year,
    module,
    categoryId,
    month,
    q: sp(params, "q"),
    status: sp(params, "estatus"),
    from: sp(params, "desde"),
    to: sp(params, "hasta"),
    ext: sp(params, "tipo"),
    trash,
    page: spInt(params, "page"),
    pageSize: 25,
  });
  const rows = toDocRows(p, result.items);

  const link = (patch: Record<string, string | number | undefined>) => {
    const q = new URLSearchParams();
    const merged = { empresa: companyId ?? "todas", anio: year, modulo: module?.toLowerCase(), categoria: categoryId, mes: monthRaw, papelera: trash ? "1" : undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "") q.set(k, String(v));
    return `/documentos?${q.toString()}`;
  };
  const company = companies.find((c) => c.id === companyId);
  const category = categories.find((c) => c.id === categoryId);

  const crumbs = [
    { label: "Documentos", href: link({ anio: undefined, modulo: undefined, categoria: undefined, mes: undefined }) },
    ...(company ? [{ label: company.shortName, href: link({ anio: undefined, modulo: undefined, categoria: undefined, mes: undefined }) }] : [{ label: "Todas las empresas" }]),
    ...(year ? [{ label: String(year), href: link({ modulo: undefined, categoria: undefined, mes: undefined }) }] : []),
    ...(module ? [{ label: MODULES.find((m) => m.key === module)!.name, href: link({ categoria: undefined, mes: undefined }) }] : []),
    ...(category ? [{ label: category.name, href: link({ mes: undefined }) }] : []),
    ...(monthRaw ? [{ label: monthRaw === "anual" ? "Anual" : MONTHS[Number(monthRaw) - 1] }] : []),
  ];

  const Node = ({ href, active, icon, label, n, depth }: { href: string; active: boolean; icon: React.ReactNode; label: string; n?: number; depth: number }) => (
    <Link href={href} scroll={false} className={cn("flex items-center gap-2 rounded-lg py-1.5 pr-2 text-[13px] transition", active ? "bg-institucional-100 font-semibold text-marino" : "text-slate-600 hover:bg-slate-100")} style={{ paddingLeft: 8 + depth * 14 }}>
      {active ? <ChevronRight size={13} className="rotate-90 text-institucional-700" /> : <ChevronRight size={13} className="text-slate-300" />}
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {n !== undefined && <span className="rounded-full bg-slate-100 px-1.5 text-[10px] text-slate-500">{n}</span>}
    </Link>
  );

  return (
    <div>
      <PageHeader
        title={trash ? "Papelera de documentos" : "Explorador documental"}
        subtitle="Empresa → Ejercicio fiscal → Módulo → Categoría → Periodo → Documento"
        icon={trash ? <Trash2 size={26} /> : <FolderOpen size={26} />}
        breadcrumb={crumbs}
        actions={
          <>
            <CompanySelect companies={scope.companies} value={scope.value} allowAll />
            <Link href={trash ? `/documentos?empresa=${scope.value}` : `/documentos?empresa=${scope.value}&papelera=1`} className="btn btn-outline">{trash ? <><FolderOpen size={16} /> Volver a documentos</> : <><Trash2 size={16} /> Papelera</>}</Link>
            {!trash && opts.companies.length > 0 && <UploadDialog companies={opts.companies} categories={opts.categories} users={opts.users} defaults={{ companyId, categoryId, year: year ?? new Date().getFullYear(), month: typeof month === "number" ? month : null }} />}
          </>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[290px_1fr]">
        <Card className="h-fit lg:sticky lg:top-20">
          <div className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-marino">Estructura documental</div>
          <nav className="scroll-thin max-h-[70vh] space-y-0.5 overflow-y-auto p-2">
            {(scope.all ? companies : companies.filter((c) => c.id === companyId)).map((c) => (
              <div key={c.id}>
                <Node href={c.id === companyId ? link({ anio: undefined, modulo: undefined, categoria: undefined, mes: undefined }) : link({ empresa: c.id, anio: undefined, modulo: undefined, categoria: undefined, mes: undefined })} active={c.id === companyId} icon={<Building2 size={15} className="text-petroleo" />} label={c.shortName} n={count(byCompany, (x) => x.companyId === c.id)} depth={0} />
                {c.id === companyId &&
                  years.map((y) => (
                    <div key={y}>
                      <Node href={link({ anio: y === year ? undefined : y, modulo: undefined, categoria: undefined, mes: undefined })} active={y === year} icon={<CalendarRange size={15} className="text-petroleo" />} label={`Ejercicio ${y}`} n={count(byYear, (x) => x.fiscalYear === y)} depth={1} />
                      {y === year &&
                        MODULES.map((m) => (
                          <div key={m.key}>
                            <Node href={link({ modulo: m.key === module ? undefined : m.slug, categoria: undefined, mes: undefined })} active={m.key === module} icon={<Layers size={15} className="text-petroleo" />} label={m.name} n={count(byCat, (x) => categories.find((k) => k.id === x.categoryId)?.module === m.key)} depth={2} />
                            {m.key === module &&
                              categories
                                .filter((k) => k.module === m.key)
                                .map((k) => (
                                  <div key={k.id}>
                                    <Node href={link({ categoria: k.id === categoryId ? undefined : k.id, mes: undefined })} active={k.id === categoryId} icon={k.id === categoryId ? <FolderOpen size={15} className="text-institucional-700" /> : <Folder size={15} className="text-institucional-700" />} label={k.name} n={count(byCat, (x) => x.categoryId === k.id)} depth={3} />
                                    {k.id === categoryId && (
                                      <div className="grid grid-cols-3 gap-1 py-1 pl-[70px] pr-2">
                                        {[...MONTHS.map((mm, i) => ({ v: String(i + 1), l: mm.slice(0, 3), n: count(byMonth, (x) => x.month === i + 1) })), { v: "anual", l: "Anual", n: count(byMonth, (x) => x.month === null) }].map((mm) => (
                                          <Link key={mm.v} href={link({ mes: monthRaw === mm.v ? undefined : mm.v })} scroll={false} className={cn("rounded-md px-1.5 py-1 text-center text-[11px]", monthRaw === mm.v ? "bg-petroleo text-white" : mm.n ? "bg-institucional-50 text-institucional-700 hover:bg-institucional-100" : "bg-slate-50 text-slate-400 hover:bg-slate-100")}>
                                            {mm.l}
                                            {mm.n ? ` · ${mm.n}` : ""}
                                          </Link>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ))}
                          </div>
                        ))}
                    </div>
                  ))}
              </div>
            ))}
          </nav>
        </Card>

        <Card>
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
            <FilterSearch value={sp(params, "q")} placeholder="Buscar por nombre, archivo, empresa o categoría…" />
            <FilterSelect name="estatus" value={sp(params, "estatus")} placeholder="Todos los estatus" options={Object.entries(STATUS_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
            <FilterSelect name="tipo" value={sp(params, "tipo")} placeholder="Todo tipo de archivo" options={["pdf", "xlsx", "xls", "xml", "docx", "doc", "jpg", "png"].map((x) => ({ value: x, label: x.toUpperCase() }))} />
            <FilterDate name="desde" label="Desde" value={sp(params, "desde")} />
            <FilterDate name="hasta" label="Hasta" value={sp(params, "hasta")} />
          </div>
          <div className="flex flex-wrap items-center gap-2 px-4 pt-3 text-xs text-slate-500">
            <FileStack size={14} /> {result.total} documento(s) {trash && "en papelera"}
            {!trash && opts.companies.length > 0 && (
              <span className="ml-auto">
                <UploadDialog
                  key={`${companyId}-${categoryId}-${year}-${monthRaw}`}
                  companies={opts.companies}
                  categories={opts.categories}
                  users={opts.users}
                  defaults={{ companyId, categoryId, year: year ?? new Date().getFullYear(), month: typeof month === "number" ? month : null }}
                  trigger={<button className="btn btn-primary btn-sm"><Upload size={14} /> Cargar aquí{category ? ` · ${category.name}` : ""}{typeof month === "number" ? ` · ${MONTHS[month - 1]}` : ""}</button>}
                />
              </span>
            )}
            {!trash && opts.companies.length === 0 && <span className="ml-auto rounded-md bg-amber-50 px-2 py-1 text-amber-800">Su perfil no tiene permiso para cargar documentos. Solicítelo al administrador.</span>}
          </div>
          <DocumentTable rows={rows} trash={trash} showCompany={!companyId} showCategory={!categoryId} />
          <Pager page={result.page} pageSize={result.pageSize} total={result.total} />
        </Card>
      </div>
    </div>
  );
}
