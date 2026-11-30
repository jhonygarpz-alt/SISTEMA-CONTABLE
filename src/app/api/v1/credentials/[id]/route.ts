import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { encryptSecret } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { certScope } from "@/lib/services/credentials";

const schema = z.object({
  label: z.string().trim().min(2).max(160).optional(),
  serialNumber: z.string().max(80).nullable().optional(),
  validFrom: z.string().nullable().optional(),
  validTo: z.string().nullable().optional(),
  secret: z.string().max(500).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export const PATCH = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const c = await prisma.fiscalCredential.findUnique({ where: { id } });
  if (!c) throw notFound();
  await certScope(p, c.companyId, "edit");
  const b = schema.parse(await readJson(req));
  await prisma.fiscalCredential.update({
    where: { id },
    data: {
      label: b.label,
      serialNumber: b.serialNumber,
      validFrom: b.validFrom === undefined ? undefined : b.validFrom ? new Date(b.validFrom) : null,
      validTo: b.validTo === undefined ? undefined : b.validTo ? new Date(`${b.validTo}T12:00:00`) : null,
      secretCipher: b.secret === undefined ? undefined : b.secret ? encryptSecret(b.secret) : null,
      notes: b.notes,
    },
  });
  await audit({ userId: p.id, action: "EDITAR", entity: "Certificado", entityId: id, companyId: c.companyId, summary: `Actualizó "${c.label}"`, ip: ipOf(req) });
  return { ok: true };
});

export const DELETE = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const c = await prisma.fiscalCredential.findUnique({ where: { id } });
  if (!c) throw notFound();
  await certScope(p, c.companyId, "delete");
  await prisma.fiscalCredential.delete({ where: { id } });
  await audit({ userId: p.id, action: "ELIMINAR", entity: "Certificado", entityId: id, companyId: c.companyId, summary: `Eliminó "${c.label}"`, ip: ipOf(req) });
  return { ok: true };
});
