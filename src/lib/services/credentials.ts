import { prisma } from "../db";
import { can, type Principal } from "../permissions";
import { forbidden } from "../errors";

export async function certScope(p: Principal, companyId: string, action: "view" | "create" | "edit" | "delete" | "authorize") {
  const cat = await prisma.category.findUniqueOrThrow({ where: { code: "certificados" } });
  if (!can(p, action, { companyId, module: "FISCAL", categoryId: cat.id, sensitive: true })) throw forbidden("Información fiscal restringida: requiere permiso explícito sobre Certificados");
}
