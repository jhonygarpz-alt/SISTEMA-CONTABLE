import { Bell } from "lucide-react";
import { requirePage } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sp, type SP } from "@/lib/context";
import { getSettings } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { FilterSelect } from "@/components/client-ui";
import { NotificationList } from "./list";

export const metadata = { title: "Centro de notificaciones" };

export default async function NotificationsPage({ searchParams }: { searchParams: SP }) {
  const p = await requirePage();
  const q = await searchParams;
  const estado = sp(q, "estado");
  const tipo = sp(q, "tipo");
  const [items, unread, settings] = await Promise.all([
    prisma.notification.findMany({ where: { userId: p.id, ...(estado === "no-leidas" ? { readAt: null } : estado === "leidas" ? { readAt: { not: null } } : {}), ...(tipo ? { kind: tipo } : {}) }, orderBy: { createdAt: "desc" }, take: 200 }),
    prisma.notification.count({ where: { userId: p.id, readAt: null } }),
    getSettings(),
  ]);
  return (
    <div>
      <PageHeader
        title="Avisos y vencimientos"
        subtitle={`${unread} sin leer · alertas anticipadas a ${settings.alertDays.join(", ")} día(s) del vencimiento`}
        icon={<Bell size={26} />}
        actions={
          <>
            <FilterSelect name="estado" value={estado} placeholder="Todas" options={[{ value: "no-leidas", label: "No leídas" }, { value: "leidas", label: "Leídas" }]} />
            <FilterSelect name="tipo" value={tipo} placeholder="Todos los tipos" options={[{ value: "VENCIMIENTO", label: "Vencimientos" }, { value: "REVISION", label: "Por validar" }, { value: "RECHAZO", label: "Rechazos" }, { value: "VALIDACION", label: "Validaciones" }, { value: "ASIGNACION", label: "Asignaciones" }]} />
          </>
        }
      />
      <NotificationList items={items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString(), readAt: n.readAt?.toISOString() ?? null }))} isAdmin={p.roleKey === "SUPERADMIN"} />
    </div>
  );
}
