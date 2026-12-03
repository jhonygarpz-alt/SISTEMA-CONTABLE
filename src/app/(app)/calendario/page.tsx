import { CalendarDays } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can } from "@/lib/permissions";
import { companyScope, sp, type SP, visibleCompanies } from "@/lib/context";
import { CompanySelect } from "@/components/company-select";
import { listObligations } from "@/lib/services/obligations";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { FilterSelect } from "@/components/client-ui";
import { OBLIGATION_TYPE_LABELS } from "@/lib/constants";
import { toNumber } from "@/lib/utils";
import { CalendarView } from "./calendar-view";

export const metadata = { title: "Calendario de obligaciones" };

function range(view: string, d: Date) {
  if (view === "dia") return { from: new Date(d.getFullYear(), d.getMonth(), d.getDate()), to: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59) };
  if (view === "semana") {
    const s = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
    return { from: s, to: new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6, 23, 59, 59) };
  }
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - ((first.getDay() + 6) % 7));
  return { from: start, to: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 41, 23, 59, 59) };
}

export default async function CalendarPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const q = await searchParams;
  const view = sp(q, "vista") ?? "mes";
  const fecha = sp(q, "fecha");
  const date = fecha ? new Date(`${fecha}T12:00:00`) : new Date();
  const scope = await companyScope(p, sp(q, "empresa"));
  const companyId = scope.all ? undefined : scope.company?.id;
  const type = sp(q, "tipo");
  const { from, to } = range(view, date);
  const [events, companies, users, settings] = await Promise.all([
    listObligations(p, { from, to, companyId, type }),
    visibleCompanies(p),
    prisma.user.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    getSettings(),
  ]);
  const writable = companies.filter((c) => can(p, "create", { companyId: c.id })).map((c) => ({ id: c.id, name: c.shortName }));

  return (
    <div>
      <PageHeader
        title="Calendario de obligaciones"
        subtitle={`Obligaciones fiscales, vencimientos, entregas, reuniones y compromisos · alertas a ${settings.alertDays.join(", ")} días`}
        icon={<CalendarDays size={26} />}
        actions={
          <>
            <CompanySelect companies={companies} value={scope.value} allowAll />
            <FilterSelect name="tipo" value={type} placeholder="Todos los tipos" options={Object.entries(OBLIGATION_TYPE_LABELS).map(([v, l]) => ({ value: v, label: l }))} />
          </>
        }
      />
      <CalendarView
        view={view}
        date={date.toISOString().slice(0, 10)}
        from={from.toISOString()}
        selectedId={sp(q, "obligacion")}
        companies={writable}
        canGeneral={p.roleKey === "SUPERADMIN" || p.roleKey === "DIRECCION"}
        users={users}
        defaultAlertDays={settings.alertDays}
        events={events.map((e) => ({
          id: e.id,
          title: e.title,
          type: e.type,
          dueDate: e.dueDate.toISOString(),
          status: e.status,
          company: e.company?.shortName ?? null,
          companyId: e.companyId,
          responsible: e.responsible?.name ?? null,
          responsibleId: e.responsible?.id ?? null,
          description: e.description,
          amountDeclared: e.amountDeclared == null ? null : toNumber(e.amountDeclared),
          amountPaid: e.amountPaid == null ? null : toNumber(e.amountPaid),
          presentedAt: e.presentedAt?.toISOString() ?? null,
          alertDays: e.alertDays,
          isDemo: e.isDemo,
          canEdit: e.companyId ? can(p, "edit", { companyId: e.companyId }) : p.roleKey === "SUPERADMIN" || p.roleKey === "DIRECCION",
        }))}
      />
    </div>
  );
}
