import { z } from "zod";
import { handler, ipOf, readJson, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, systemPerms } from "@/lib/permissions";
import { badRequest, forbidden } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { loadDocument } from "@/lib/services/documents";
import { razonSocialCompleta, type CsfData } from "@/lib/csf";
import { shortCompanyName, titleCase } from "@/lib/utils";

const schema = z.object({ rfc: z.boolean().default(true), fiscalAddress: z.boolean().default(true), name: z.boolean().default(false) });

/** Aplica al expediente de la empresa los datos leídos de una constancia de situación fiscal */
export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  const b = schema.parse(await readJson(req));
  const doc = await loadDocument(id);
  if (!systemPerms.manageCompanies(p) && !can(p, "authorize", { companyId: doc.companyId, module: "FISCAL" })) throw forbidden("Se requiere permiso para modificar los datos de la empresa");
  const csf = (doc.metadata as { type?: string; csf?: CsfData } | null)?.csf;
  if (!csf) throw badRequest("El documento no contiene datos de constancia");
  if (b.rfc) {
    const other = await prisma.company.findFirst({ where: { rfc: csf.rfc, NOT: { id: doc.companyId } } });
    if (other) throw badRequest(`El RFC ${csf.rfc} ya está asignado a ${other.name}`);
  }
  const data: Record<string, string> = {};
  if (b.rfc) data.rfc = csf.rfc;
  if (b.fiscalAddress && csf.domicilioTexto) data.fiscalAddress = csf.domicilioTexto;
  const full = razonSocialCompleta(csf);
  if (b.name && full) {
    const clash = await prisma.company.findFirst({ where: { name: full, NOT: { id: doc.companyId } } });
    if (clash) throw badRequest(`Ya existe otra empresa con la razón social ${full}`);
    data.name = full;
    data.shortName = titleCase(shortCompanyName(full));
  }
  const before = doc.company;
  await prisma.company.update({ where: { id: doc.companyId }, data });
  await audit({
    userId: p.id,
    action: "EDITAR",
    entity: "Empresa",
    entityId: doc.companyId,
    companyId: doc.companyId,
    summary: `Actualizó datos de la empresa desde la constancia de situación fiscal (${Object.keys(data).join(", ")})`,
    details: { antes: { name: before.name, rfc: before.rfc, fiscalAddress: before.fiscalAddress }, despues: data },
    ip: ipOf(req),
  });
  return { ok: true, updated: data };
});
