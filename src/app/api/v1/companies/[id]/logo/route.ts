import { handler, ipOf, type RouteCtx } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, systemPerms } from "@/lib/permissions";
import { badRequest, forbidden, notFound } from "@/lib/errors";
import { storage } from "@/lib/storage";
import { randomToken } from "@/lib/crypto";
import { audit } from "@/lib/audit";

const MAX = 2 * 1024 * 1024;

function detect(buf: Buffer): { mime: string; ext: string } | null {
  const sig = buf.subarray(0, 4).toString("hex");
  if (sig === "89504e47") return { mime: "image/png", ext: "png" };
  if (sig.startsWith("ffd8ff")) return { mime: "image/jpeg", ext: "jpg" };
  return null;
}

async function canManage(id: string) {
  const p = await requireApi();
  if (!systemPerms.manageCompanies(p) && !can(p, "authorize", { companyId: id })) throw forbidden("Se requiere permiso para modificar los datos de la empresa");
  return p;
}

/** Logotipo de la empresa (sólo usuarios con acceso a la empresa) */
export const GET = handler(async (_req, { params }: RouteCtx<{ id: string }>) => {
  const p = await requireApi();
  const { id } = await params;
  if (!can(p, "view", { companyId: id })) throw forbidden();
  const c = await prisma.company.findUnique({ where: { id }, select: { logoKey: true, logoMime: true } });
  if (!c?.logoKey) throw notFound("La empresa no tiene logotipo");
  const data = await storage().get(c.logoKey);
  return new Response(new Uint8Array(data), { headers: { "Content-Type": c.logoMime ?? "image/png", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" } });
});

/** Subir / reemplazar logotipo (multipart: file). PNG o JPG, máximo 2 MB */
export const POST = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const { id } = await params;
  const p = await canManage(id);
  const company = await prisma.company.findUnique({ where: { id } });
  if (!company) throw notFound();
  const file = (await req.formData()).get("file");
  if (!(file instanceof File) || !file.size) throw badRequest("Seleccione una imagen");
  if (file.size > MAX) throw badRequest("La imagen excede 2 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const kind = detect(buf);
  if (!kind) throw badRequest("Formato no permitido. Use PNG o JPG");
  const key = `logos/${id}-${randomToken(6)}.${kind.ext}`;
  await storage().put(key, buf, kind.mime);
  if (company.logoKey) await storage().remove(company.logoKey).catch(() => undefined);
  const updated = await prisma.company.update({ where: { id }, data: { logoKey: key, logoMime: kind.mime, logoUpdatedAt: new Date() } });
  await audit({ userId: p.id, action: "EDITAR", entity: "Empresa", entityId: id, companyId: id, summary: `Actualizó el logotipo de ${company.name}`, ip: ipOf(req) });
  return { ok: true, logoUpdatedAt: updated.logoUpdatedAt };
});

export const DELETE = handler(async (req, { params }: RouteCtx<{ id: string }>) => {
  const { id } = await params;
  const p = await canManage(id);
  const company = await prisma.company.findUnique({ where: { id } });
  if (!company) throw notFound();
  if (company.logoKey) await storage().remove(company.logoKey).catch(() => undefined);
  await prisma.company.update({ where: { id }, data: { logoKey: null, logoMime: null, logoUpdatedAt: null } });
  await audit({ userId: p.id, action: "EDITAR", entity: "Empresa", entityId: id, companyId: id, summary: `Quitó el logotipo de ${company.name}`, ip: ipOf(req) });
  return { ok: true };
});
