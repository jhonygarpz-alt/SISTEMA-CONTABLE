import { handler, ipOf } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { createDocuments, listDocuments } from "@/lib/services/documents";
import { badRequest } from "@/lib/errors";

/** GET /api/v1/documents?q=&companyId=&module=&categoryId=&year=&month=&status=&from=&to=&ext=&trash=1&page= */
export const GET = handler(async (req) => {
  const p = await requireApi();
  const s = new URL(req.url).searchParams;
  const n = (k: string) => (s.get(k) ? Number(s.get(k)) : undefined);
  return listDocuments(p, {
    q: s.get("q") ?? undefined,
    companyId: s.get("companyId") ?? undefined,
    module: (s.get("module") as "CONTABLE") ?? undefined,
    categoryId: s.get("categoryId") ?? undefined,
    year: n("year"),
    month: s.get("month") === "anual" ? "anual" : n("month"),
    status: s.get("status") ?? undefined,
    from: s.get("from") ?? undefined,
    to: s.get("to") ?? undefined,
    ext: s.get("ext") ?? undefined,
    trash: s.get("trash") === "1",
    page: n("page"),
    pageSize: n("pageSize"),
  });
});

/** POST multipart: files[] + companyId, categoryId, fiscalYear, month, title, responsibleId, observations, issuedAt, expiresAt, submit */
export const POST = handler(async (req) => {
  const p = await requireApi();
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const str = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const companyId = str("companyId");
  const categoryId = str("categoryId");
  const fiscalYear = Number(str("fiscalYear"));
  if (!companyId || !categoryId || !fiscalYear) throw badRequest("Empresa, categoría y ejercicio son obligatorios");
  const month = str("month") ? Number(str("month")) : null;
  if (month !== null && (month < 1 || month > 12)) throw badRequest("Mes inválido");
  const created = await createDocuments(
    p,
    {
      companyId,
      categoryId,
      fiscalYear,
      month,
      title: str("title"),
      description: str("description"),
      responsibleId: str("responsibleId") ?? null,
      observations: str("observations"),
      issuedAt: str("issuedAt") ? new Date(str("issuedAt")!) : null,
      expiresAt: str("expiresAt") ? new Date(str("expiresAt")!) : null,
      submit: str("submit") === "true",
    },
    files,
    ipOf(req),
  );
  return { created: created.map((d) => ({ id: d.id, title: d.title })) };
});
