import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { certScope } from "@/lib/services/credentials";
import { encryptSecret } from "@/lib/crypto";
import { audit } from "@/lib/audit";


/** Nunca se devuelve el secreto cifrado: sólo un indicador hasSecret */
export const GET = handler(async (req) => {
  const p = await requireApi();
  const companyId = new URL(req.url).searchParams.get("companyId") ?? "";
  await certScope(p, companyId, "view");
  const rows = await prisma.fiscalCredential.findMany({ where: { companyId }, orderBy: { validTo: "asc" } });
  return rows.map(({ secretCipher, ...r }) => ({ ...r, hasSecret: !!secretCipher }));
});

const schema = z.object({
  companyId: z.string(),
  type: z.enum(["FIEL", "EFIRMA", "CSD", "CIEC", "OTRO"]),
  label: z.string().trim().min(2).max(160),
  serialNumber: z.string().max(80).nullable().optional(),
  validFrom: z.string().nullable().optional(),
  validTo: z.string().nullable().optional(),
  secret: z.string().max(500).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export const POST = handler(async (req) => {
  const p = await requireApi();
  const b = schema.parse(await readJson(req));
  await certScope(p, b.companyId, "create");
  const c = await prisma.fiscalCredential.create({
    data: {
      companyId: b.companyId,
      type: b.type,
      label: b.label,
      serialNumber: b.serialNumber || null,
      validFrom: b.validFrom ? new Date(b.validFrom) : null,
      validTo: b.validTo ? new Date(`${b.validTo}T12:00:00`) : null,
      secretCipher: b.secret ? encryptSecret(b.secret) : null,
      notes: b.notes || null,
    },
  });
  await audit({ userId: p.id, action: "CREAR", entity: "Certificado", entityId: c.id, companyId: b.companyId, summary: `Registró ${b.type} "${b.label}"${b.secret ? " (dato confidencial cifrado)" : ""}`, ip: ipOf(req) });
  return { id: c.id };
});
