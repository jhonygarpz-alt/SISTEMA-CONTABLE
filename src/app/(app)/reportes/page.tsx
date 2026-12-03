import { BarChart3 } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { companyScope, visibleCompanies } from "@/lib/context";
import { REPORTS } from "@/lib/services/reports";
import { PageHeader } from "@/components/ui";
import { ReportCenter } from "./report-center";

export const metadata = { title: "Centro de reportes" };

export default async function ReportsPage() {
  const p = await requirePage();
  const companies = await visibleCompanies(p);
  const scope = await companyScope(p);
  return (
    <div>
      <PageHeader title="Centro de reportes" subtitle="Genere y exporte reportes en PDF y Excel con la identidad institucional" icon={<BarChart3 size={26} />} />
      <ReportCenter reports={REPORTS} companies={companies.map((c) => ({ id: c.id, name: c.shortName }))} canExport={can(p, "export")} defaultCompanyId={scope.all ? "" : scope.company?.id ?? ""} />
    </div>
  );
}
