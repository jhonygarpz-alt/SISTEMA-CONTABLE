import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { createRecord, listRecords } from "@/lib/services/records";
import { recordSchema } from "@/lib/validation";

export const GET = handler(async (req) => {
  const p = await requireApi();
  const s = new URL(req.url).searchParams;
  const n = (k: string) => (s.get(k) ? Number(s.get(k)) : undefined);
  return listRecords(p, { companyId: s.get("companyId") ?? undefined, categoryId: s.get("categoryId") ?? undefined, year: n("year"), month: n("month"), status: s.get("status") ?? undefined });
});



export const POST = handler(async (req) => {
  const p = await requireApi();
  const b = recordSchema.parse(await readJson(req));
  return createRecord(p, b, ipOf(req));
});
