/**
 * Elimina TODOS los datos de demostración (isDemo = true): documentos, versiones, archivos,
 * registros con importes, obligaciones y certificados de ejemplo. También desactiva los usuarios
 * de ejemplo (nombre con "(demo)"). Conserva catálogos, empresas, carpetas base y el superadministrador.
 *   npm run db:purge-demo
 */
import { PrismaClient } from "@prisma/client";
import { storage } from "../src/lib/storage";

const prisma = new PrismaClient();

async function main() {
  const versions = await prisma.documentVersion.findMany({ where: { document: { isDemo: true } }, select: { storageKey: true } });
  const keys = [...new Set(versions.map((v) => v.storageKey))];
  const docs = await prisma.document.deleteMany({ where: { isDemo: true } });
  for (const k of keys) {
    const still = await prisma.documentVersion.count({ where: { storageKey: k } });
    if (!still) await storage().remove(k).catch(() => undefined);
  }
  const recs = await prisma.record.deleteMany({ where: { isDemo: true } });
  const obls = await prisma.obligation.deleteMany({ where: { isDemo: true } });
  const creds = await prisma.fiscalCredential.deleteMany({ where: { isDemo: true } });
  const users = await prisma.user.updateMany({ where: { name: { contains: "(demo)" } }, data: { active: false } });
  await prisma.session.updateMany({ where: { user: { active: false } }, data: { revokedAt: new Date() } });
  await prisma.notification.deleteMany({});
  await prisma.auditLog.create({ data: { action: "CONFIGURACION", entity: "Sistema", summary: `Depuración de datos de demostración: ${docs.count} documentos, ${recs.count} registros, ${obls.count} obligaciones, ${creds.count} certificados; ${users.count} usuarios demo desactivados` } });
  console.log("✓ Datos de demostración eliminados", { documentos: docs.count, registros: recs.count, obligaciones: obls.count, certificados: creds.count, usuariosDesactivados: users.count });
}
main().finally(() => prisma.$disconnect());
