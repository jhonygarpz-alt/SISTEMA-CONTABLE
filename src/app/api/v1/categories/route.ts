import { handler } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Catálogo de categorías documentales (para integración y configuración) */
export const GET = handler(async () => {
  await requireApi();
  return prisma.category.findMany({ orderBy: [{ module: "asc" }, { order: "asc" }], select: { id: true, code: true, name: true, module: true, periodicity: true, hasAmounts: true, sensitive: true } });
});
