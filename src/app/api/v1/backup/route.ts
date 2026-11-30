import { handler, ipOf } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms } from "@/lib/permissions";
import { forbidden } from "@/lib/errors";
import { audit } from "@/lib/audit";

/**
 * Respaldo lógico (JSON) de catálogos, metadatos, registros, obligaciones y bitácora.
 * NO incluye binarios de documentos ni secretos cifrados. Para respaldo completo use
 * scripts/backup.sh (pg_dump) o los respaldos automáticos de Supabase.
 */
export const GET = handler(async (req) => {
  const p = await requireApi();
  if (!systemPerms.manageSettings(p)) throw forbidden();
  const [companies, categories, companyCategories, documents, versions, records, obligations, roles, users, grants, settings, auditLogs] = await Promise.all([
    prisma.company.findMany(),
    prisma.category.findMany(),
    prisma.companyCategory.findMany(),
    prisma.document.findMany(),
    prisma.documentVersion.findMany(),
    prisma.record.findMany(),
    prisma.obligation.findMany(),
    prisma.role.findMany(),
    prisma.user.findMany({ select: { id: true, name: true, email: true, roleId: true, active: true, createdAt: true } }),
    prisma.permissionGrant.findMany(),
    prisma.setting.findMany(),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 20000 }),
  ]);
  await audit({ userId: p.id, action: "RESPALDO", entity: "Sistema", summary: "Generó respaldo lógico (JSON)", ip: ipOf(req) });
  const body = JSON.stringify({ generatedAt: new Date().toISOString(), version: 1, companies, categories, companyCategories, documents, versions, records, obligations, roles, users, grants, settings, auditLogs });
  return new Response(body, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="respaldo-optima-${new Date().toISOString().slice(0, 10)}.json"`, "Cache-Control": "no-store" } });
});
