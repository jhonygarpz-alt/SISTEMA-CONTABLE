import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { decryptSecret } from "@/lib/crypto";
import { audit } from "@/lib/audit";
import { certScope } from "@/lib/services/credentials";

/** Descifra el dato confidencial. Requiere permiso AUTORIZAR explícito sobre Certificados y queda en bitácora. */
export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const c = await prisma.fiscalCredential.findUnique({ where: { id } });
  if (!c || !c.secretCipher) throw notFound("No hay dato confidencial registrado");
  await certScope(p, c.companyId, "authorize");
  await audit({ userId: p.id, action: "VER_SECRETO", entity: "Certificado", entityId: id, companyId: c.companyId, summary: `Consultó el dato cifrado de "${c.label}"`, ip: ipOf(req) });
  return { secret: decryptSecret(c.secretCipher) };
});
