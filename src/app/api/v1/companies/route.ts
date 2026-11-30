import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { systemPerms, visibleCompanyIds } from "@/lib/permissions";
import { forbidden } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { shortCompanyName } from "@/lib/utils";
import { companySchema } from "@/lib/validation";
import { CATEGORY_DEFS } from "@/lib/constants";


export const GET = handler(async () => {
  const p = await requireApi();
  const ids = visibleCompanyIds(p);
  return prisma.company.findMany({ where: ids === "all" ? {} : { id: { in: ids } }, orderBy: { number: "asc" } });
});

export const POST = handler(async (req) => {
  const p = await requireApi();
  if (!systemPerms.manageCompanies(p)) throw forbidden();
  const b = companySchema.parse(await readJson(req));
  const last = await prisma.company.aggregate({ _max: { number: true } });
  const categories = await prisma.category.findMany();
  const company = await prisma.company.create({
    data: {
      ...b,
      shortName: b.shortName || shortCompanyName(b.name),
      number: (last._max.number ?? 0) + 1,
      categories: { create: categories.map((c) => { const def = CATEGORY_DEFS.find((d) => d.code === c.code); return { categoryId: c.id, applies: c.code === "volumetricos" ? false : def?.appliesTo ? def.appliesTo.test(b.name) : true }; }) },
    },
  });
  await audit({ userId: p.id, action: "CREAR", entity: "Empresa", entityId: company.id, companyId: company.id, summary: `Registró la empresa ${company.name} con ${categories.length} carpetas base`, ip: ipOf(req) });
  return company;
});
