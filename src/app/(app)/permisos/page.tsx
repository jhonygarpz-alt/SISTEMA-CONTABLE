import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { sp, type SP } from "@/lib/context";
import { PageHeader } from "@/components/ui";
import { FilterSelect } from "@/components/client-ui";
import { GrantsEditor } from "./grants-editor";

export const metadata = { title: "Configuración de permisos" };

export default async function PermissionsPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  if (!systemPerms.manageUsers(p)) notFound();
  const q = await searchParams;
  const users = await prisma.user.findMany({ include: { role: true }, orderBy: { name: "asc" } });
  const userId = sp(q, "usuario") ?? users[0]?.id;
  const user = users.find((u) => u.id === userId);
  const [grants, companies, categories] = await Promise.all([
    prisma.permissionGrant.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.company.findMany({ orderBy: { number: "asc" }, select: { id: true, shortName: true } }),
    prisma.category.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true, module: true, sensitive: true } }),
  ]);
  return (
    <div>
      <PageHeader
        title="Configuración de permisos"
        subtitle="Permisos independientes por empresa, módulo y categoría · validados en el servidor en cada operación"
        icon={<ShieldCheck size={26} />}
        actions={<FilterSelect name="usuario" value={userId} options={users.map((u) => ({ value: u.id, label: `${u.name} · ${u.role.name}` }))} />}
      />
      {user && (
        <GrantsEditor
          key={user.id}
          user={{ id: user.id, name: user.name, role: user.role.name, isSuper: user.role.key === "SUPERADMIN" }}
          initial={grants.map((g) => ({ companyId: g.companyId, module: g.module, categoryId: g.categoryId, canView: g.canView, canCreate: g.canCreate, canEdit: g.canEdit, canDelete: g.canDelete, canDownload: g.canDownload, canValidate: g.canValidate, canAuthorize: g.canAuthorize, canExport: g.canExport }))}
          companies={companies}
          categories={categories}
        />
      )}
    </div>
  );
}
