/**
 * Datos iniciales.
 *  - Catálogos reales: 9 roles, 27 categorías, 12 empresas y 324 carpetas base (empresa × categoría).
 *  - Datos de DEMOSTRACIÓN claramente identificados (isDemo = true): documentos, registros con importes,
 *    obligaciones, certificados y usuarios de ejemplo. Se eliminan con `npm run db:purge-demo`.
 *
 * Variables:
 *  SEED_PASSWORD   contraseña de los usuarios de ejemplo (por defecto Optima2026!)
 *  SEED_DEMO=false omite los datos de demostración
 */
import { PrismaClient, type Periodicity, type WorkflowStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import PDFDocument from "pdfkit";
import { CATEGORY_DEFS, COMPANY_SEED, FUEL, MONTHS, ROLE_DEFS, type RoleKey } from "../src/lib/constants";
import { roleTemplate } from "../src/lib/permissions";
import { storage } from "../src/lib/storage";
import { encryptSecret, sha256 } from "../src/lib/crypto";
import { generateFiscalCalendar } from "../src/lib/services/obligations";
import { shortCompanyName } from "../src/lib/utils";

const prisma = new PrismaClient();
const DEMO = process.env.SEED_DEMO !== "false";
const PASSWORD = process.env.SEED_PASSWORD || "Optima2026!";
const NOW = new Date();
const YEAR = NOW.getFullYear();

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function demoPdf(title: string, subtitle: string): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ size: "LETTER", margin: 56 });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.rect(0, 0, doc.page.width, 90).fill("#084461");
    doc.rect(0, 90, doc.page.width, 5).fill("#80BF42");
    doc.fillColor("#FFFFFF").fontSize(20).text("Optima Dual Solutions", 56, 32);
    doc.fontSize(10).text("Sistema Contable, Fiscal y Legal", 56, 58);
    doc.fillColor("#C0392B").fontSize(26).text("DOCUMENTO DE DEMOSTRACIÓN", 56, 150);
    doc.fillColor("#07354E").fontSize(16).text(title, 56, 200);
    doc.fillColor("#444").fontSize(11).text(subtitle, 56, 228);
    doc.moveDown(2).fontSize(10).fillColor("#666").text("Este archivo fue generado automáticamente para ilustrar el funcionamiento del sistema. No contiene información real de la empresa. Sustitúyalo cargando el documento oficial correspondiente.", { width: 480 });
    doc.end();
  });
}

/** Aplicabilidad por defecto de una categoría a una empresa */
function appliesTo(code: string, companyName: string, fuel: boolean) {
  if (code === "volumetricos" || code === "dictamen-calidad-volumetricos") return fuel;
  const def = CATEGORY_DEFS.find((c) => c.code === code);
  return def?.appliesTo ? def.appliesTo.test(companyName) : true;
}

async function main() {
  console.log("▸ Roles");
  for (const r of ROLE_DEFS) await prisma.role.upsert({ where: { key: r.key }, create: { ...r }, update: { name: r.name, description: r.description } });

  console.log("▸ Categorías (27)");
  for (const [i, c] of CATEGORY_DEFS.entries()) {
    const data = { module: c.module, name: c.name, description: c.description, order: i + 1, periodicity: c.periodicity as Periodicity, hasAmounts: !!c.hasAmounts, financialKey: c.financialKey ?? null, sensitive: !!c.sensitive };
    await prisma.category.upsert({ where: { code: c.code }, create: { code: c.code, ...data }, update: data });
  }
  const categories = await prisma.category.findMany({ orderBy: { order: "asc" } });
  const sensitiveIds = categories.filter((c) => c.sensitive).map((c) => c.id);

  console.log("▸ Usuarios");
  const hash = await bcrypt.hash(PASSWORD, 12);
  const userDefs: { email: string; name: string; role: RoleKey }[] = [
    { email: "admin@optimadual.mx", name: "Administrador del Sistema", role: "SUPERADMIN" },
    { email: "direccion@optimadual.mx", name: "Dirección General (demo)", role: "DIRECCION" },
    { email: "contabilidad@optimadual.mx", name: "Laura Méndez (demo)", role: "ADMIN_CONTABLE" },
    { email: "fiscal@optimadual.mx", name: "Ricardo Salas (demo)", role: "ADMIN_FISCAL" },
    { email: "legal@optimadual.mx", name: "Mariana Ortiz (demo)", role: "ADMIN_LEGAL" },
    { email: "captura@optimadual.mx", name: "Jorge Ramírez (demo)", role: "CAPTURISTA" },
    { email: "revisor@optimadual.mx", name: "Patricia Núñez (demo)", role: "REVISOR" },
    { email: "consulta@optimadual.mx", name: "Usuario de Consulta (demo)", role: "CONSULTA" },
    { email: "auditor@optimadual.mx", name: "Auditor Externo (demo)", role: "AUDITOR" },
  ];
  const users: Record<string, string> = {};
  for (const u of userDefs) {
    if (!DEMO && u.role !== "SUPERADMIN") continue;
    const role = await prisma.role.findUniqueOrThrow({ where: { key: u.role } });
    const existing = await prisma.user.findUnique({ where: { email: u.email } });
    const user = existing ?? (await prisma.user.create({ data: { email: u.email, name: u.name, passwordHash: hash, roleId: role.id } }));
    users[u.role] = user.id;
    if (!existing) await prisma.permissionGrant.createMany({ data: roleTemplate(u.role, sensitiveIds).map((g) => ({ ...g, userId: user.id, companyId: null })) });
  }

  console.log("▸ Empresas y carpetas base");
  // Las empresas sólo se crean en una base vacía. Después se administran desde el sistema
  // (alta, razón social desde la constancia fiscal, orden), y la carga inicial no las modifica.
  if ((await prisma.company.count()) === 0) {
    for (const [i, name] of COMPANY_SEED.entries()) {
      await prisma.company.create({ data: { number: i + 1, name, shortName: shortCompanyName(name), status: "ACTIVA", accountantId: users.ADMIN_CONTABLE ?? null } });
    }
  }
  const companies = await prisma.company.findMany({ orderBy: { number: "asc" } });
  for (const c of companies) {
    const fuel = FUEL.test(c.name);
    for (const cat of categories) {
      const responsible = cat.module === "FISCAL" ? users.ADMIN_FISCAL : cat.module === "LEGAL" ? users.ADMIN_LEGAL : users.ADMIN_CONTABLE;
      await prisma.companyCategory.upsert({
        where: { companyId_categoryId: { companyId: c.id, categoryId: cat.id } },
        create: { companyId: c.id, categoryId: cat.id, applies: appliesTo(cat.code, c.name, fuel), responsibleId: responsible ?? null },
        update: {},
      });
    }
  }
  console.log(`  ${companies.length} empresas`);

  await prisma.setting.upsert({ where: { key: "general" }, create: { key: "general", value: {} }, update: {} });

  if (!DEMO) {
    console.log("✓ Catálogos listos (sin datos de demostración)");
    return;
  }
  if ((await prisma.document.count({ where: { isDemo: true } })) > 0) {
    console.log("✓ Los datos de demostración ya existen; no se duplican.");
    return;
  }

  console.log("▸ Archivos de demostración");
  const demoFiles: Record<string, { key: string; size: number; sha: string }> = {};
  for (const cat of categories) {
    const buf = await demoPdf(cat.name, "Archivo de ejemplo para la categoría");
    const key = `demo/${cat.code}.pdf`;
    await storage().put(key, buf, "application/pdf");
    demoFiles[cat.id] = { key, size: buf.length, sha: sha256(buf) };
  }

  console.log("▸ Documentos de demostración");
  const uploader = users.CAPTURISTA;
  const reviewer = users.REVISOR;
  const currentMonth = NOW.getMonth() + 1;
  for (const [ci, co] of companies.entries()) {
    const r = rng(1000 + ci);
    const coverage = 0.8 + r() * 0.19; // cada empresa con un nivel distinto de cumplimiento
    const docs: { categoryId: string; fiscalYear: number; month: number | null; title: string; status: WorkflowStatus; expiresAt?: Date | null; issuedAt?: Date | null; responsibleId?: string }[] = [];
    for (const cat of categories) {
      if (!appliesTo(cat.code, co.name, /petroleum|autotanques|transenergy/i.test(co.name))) continue;
      const responsibleId = cat.module === "FISCAL" ? users.ADMIN_FISCAL : cat.module === "LEGAL" ? users.ADMIN_LEGAL : users.ADMIN_CONTABLE;
      if (cat.periodicity === "MENSUAL") {
        for (const y of [YEAR - 1, YEAR]) {
          const last = y < YEAR ? 12 : currentMonth;
          for (let m = 1; m <= last; m++) {
            const recent = y === YEAR && m >= currentMonth - 1;
            const roll = r();
            let status: WorkflowStatus | null = null;
            if (y < YEAR) status = roll < 0.97 ? "VALIDADO" : null;
            else if (m === currentMonth) status = roll < 0.25 ? "BORRADOR" : roll < 0.4 ? "EN_REVISION" : null;
            else if (recent) status = roll < coverage * 0.6 ? "VALIDADO" : roll < coverage ? "EN_REVISION" : roll < coverage + 0.05 ? "RECHAZADO" : null;
            else status = roll < coverage ? "VALIDADO" : roll < coverage + 0.04 ? "RECHAZADO" : null;
            if (status) docs.push({ categoryId: cat.id, fiscalYear: y, month: m, title: `${cat.name} – ${MONTHS[m - 1]} ${y}`, status, responsibleId });
          }
        }
      } else if (cat.periodicity === "TRIMESTRAL") {
        if (!appliesTo(cat.code, co.name, /petroleum|autotanques|transenergy/i.test(co.name))) continue;
        for (const y of [YEAR - 1, YEAR]) {
          const lastQ = y < YEAR ? 4 : Math.ceil(currentMonth / 3) - 1;
          for (let q = 1; q <= lastQ; q++) {
            const roll = r();
            const status: WorkflowStatus | null = roll < coverage ? "VALIDADO" : roll < coverage + 0.08 ? "EN_REVISION" : null;
            if (status) docs.push({ categoryId: cat.id, fiscalYear: y, month: q * 3, title: `${cat.name} – T${q} ${y}`, status, responsibleId });
          }
        }
      } else if (cat.periodicity === "ANUAL") {
        if (r() < 0.9) docs.push({ categoryId: cat.id, fiscalYear: YEAR - 1, month: null, title: `${cat.name} – Ejercicio ${YEAR - 1}`, status: "VALIDADO", responsibleId });
      } else if (cat.periodicity === "EVENTUAL") {
        if (!appliesTo(cat.code, co.name, /petroleum|autotanques|transenergy/i.test(co.name))) continue;
        const n = Math.floor(r() * 3);
        for (let k = 0; k < n; k++) {
          const m = 1 + Math.floor(r() * Math.max(currentMonth - 1, 1));
          const open = r() < 0.35;
          docs.push({ categoryId: cat.id, fiscalYear: YEAR, month: m, title: `${cat.name} – asunto ${k + 1} (${MONTHS[m - 1]})`, status: open ? "EN_REVISION" : "VALIDADO", expiresAt: open ? new Date(NOW.getTime() + (3 + r() * 25) * 86400000) : null, responsibleId });
        }
      } else {
        // VIGENCIA
        const roll = r();
        let expiresAt: Date;
        let issuedAt: Date;
        if (cat.code === "certificados") {
          issuedAt = new Date(YEAR - 2, Math.floor(r() * 12), 10);
          expiresAt = roll < 0.15 ? new Date(NOW.getTime() + (5 + r() * 20) * 86400000) : roll < 0.22 ? new Date(NOW.getTime() - 20 * 86400000) : new Date(YEAR + 1 + Math.floor(r() * 3), Math.floor(r() * 12), 15);
        } else if (cat.code === "opiniones-cumplimiento") {
          issuedAt = new Date(NOW.getTime() - (roll < 0.6 ? 5 + r() * 20 : 40 + r() * 30) * 86400000);
          expiresAt = new Date(issuedAt.getTime() + 30 * 86400000);
        } else {
          issuedAt = new Date(NOW.getTime() - (roll < 0.7 ? 10 + r() * 40 : 100 + r() * 30) * 86400000);
          expiresAt = new Date(issuedAt.getTime() + 90 * 86400000);
        }
        if (r() < 0.93) docs.push({ categoryId: cat.id, fiscalYear: issuedAt.getFullYear(), month: issuedAt.getMonth() + 1, title: `${cat.name} – ${co.shortName}`, status: "VALIDADO", issuedAt, expiresAt, responsibleId });
      }
    }
    const docRows = [];
    const verRows = [];
    for (const d of docs) {
      const id = randomUUID();
      docRows.push({
        id,
        companyId: co.id,
        categoryId: d.categoryId,
        fiscalYear: d.fiscalYear,
        month: d.month,
        title: d.title,
        status: d.status,
        responsibleId: d.responsibleId,
        uploadedById: uploader,
        reviewedById: ["VALIDADO", "RECHAZADO"].includes(d.status) ? reviewer : null,
        reviewedAt: ["VALIDADO", "RECHAZADO"].includes(d.status) ? new Date(d.fiscalYear, d.month ?? 12, 5) : null,
        reviewComment: d.status === "RECHAZADO" ? "Falta firma del responsable; favor de corregir y reenviar (demo)" : null,
        issuedAt: d.issuedAt ?? null,
        expiresAt: d.expiresAt ?? null,
        isDemo: true,
        observations: "Documento de demostración",
      });
      const f = demoFiles[d.categoryId];
      verRows.push({ documentId: id, version: 1, storageKey: f.key, fileName: `${d.title.replace(/[^\w\- ]+/g, "")}.pdf`, mimeType: "application/pdf", size: f.size, sha256: f.sha, uploadedById: uploader, comment: "Carga inicial (demo)" });
    }
    await prisma.document.createMany({ data: docRows });
    await prisma.documentVersion.createMany({ data: verRows });
  }

  console.log("▸ Registros con importes (demo)");
  const fin = categories.filter((c) => ["VENTAS", "CXC", "CXP", "BANCOS", "NOMINA", "IMPUESTOS"].includes(c.financialKey ?? ""));
  for (const [ci, co] of companies.entries()) {
    const r = rng(5000 + ci);
    const scale = 0.4 + r() * 2.2;
    const rows = [];
    for (const y of [YEAR - 1, YEAR]) {
      const last = y < YEAR ? 12 : currentMonth - 1;
      for (let m = 1; m <= last; m++) {
        const seasonal = 1 + Math.sin((m / 12) * Math.PI * 2) * 0.12 + (y === YEAR ? 0.08 : 0);
        const ventas = Math.round(1_600_000 * scale * seasonal * (0.85 + r() * 0.3));
        for (const cat of fin) {
          let amount = 0;
          let concept = "";
          switch (cat.financialKey) {
            case "VENTAS": amount = ventas; concept = `Ventas facturadas ${MONTHS[m - 1]}`; break;
            case "CXC": amount = Math.round(ventas * (m === 1 ? 0.9 : 0.04 + (r() - 0.45) * 0.12)); concept = m === 1 ? "Saldo inicial + facturación neta" : `Movimiento neto de cartera ${MONTHS[m - 1]}`; break;
            case "CXP": amount = Math.round(ventas * (m === 1 ? 0.6 : 0.03 + (r() - 0.45) * 0.1)); concept = m === 1 ? "Saldo inicial proveedores" : `Movimiento neto proveedores ${MONTHS[m - 1]}`; break;
            case "BANCOS": amount = Math.round(ventas * (0.05 + (r() - 0.5) * 0.1)); concept = `Flujo neto bancario ${MONTHS[m - 1]}`; break;
            case "NOMINA": amount = Math.round(ventas * 0.12 * (0.95 + r() * 0.1)); concept = `Nómina ${MONTHS[m - 1]}`; break;
            case "IMPUESTOS": amount = Math.round(ventas * 0.045); concept = `ISR/IVA provisional ${MONTHS[m - 1]}`; break;
          }
          const status: WorkflowStatus = y === YEAR && m === currentMonth - 1 && r() < 0.35 ? "EN_REVISION" : "VALIDADO";
          rows.push({ companyId: co.id, categoryId: cat.id, fiscalYear: y, month: m, concept: `${concept} (demo)`, amount, status, createdById: uploader, reviewedById: status === "VALIDADO" ? reviewer : null, reviewedAt: status === "VALIDADO" ? new Date(y, m, 8) : null, isDemo: true, responsibleId: users.ADMIN_CONTABLE });
        }
      }
    }
    await prisma.record.createMany({ data: rows });
  }

  console.log("▸ Calendario fiscal y obligaciones (demo)");
  for (const [ci, co] of companies.entries()) {
    const r = rng(9000 + ci);
    await generateFiscalCalendar(co.id, YEAR, { isDemo: true, responsibleId: users.ADMIN_FISCAL });
    const past = await prisma.obligation.findMany({ where: { companyId: co.id, dueDate: { lt: NOW } } });
    for (const o of past) {
      const late = r() < 0.04;
      if (!late) {
        const amt = o.type === "DECLARACION_MENSUAL" ? Math.round(80_000 + r() * 400_000) : o.type === "FISCAL" ? Math.round(30_000 + r() * 150_000) : null;
        await prisma.obligation.update({ where: { id: o.id }, data: { status: "CUMPLIDA", presentedAt: new Date(o.dueDate.getTime() - (1 + r() * 5) * 86400000), amountDeclared: amt, amountPaid: amt } });
      }
    }
  }
  const fluor = companies[0];
  const extra = [
    { companyId: fluor.id, type: "REUNION" as const, title: "Reunión de cierre contable con Dirección (demo)", dueDate: new Date(NOW.getTime() + 3 * 86400000) },
    { companyId: (companies.find((c) => /petroleum/i.test(c.name)) ?? companies[0]).id, type: "RENOVACION" as const, title: "Renovación de permiso CRE (demo)", dueDate: new Date(NOW.getTime() + 25 * 86400000) },
    { companyId: (companies[2] ?? companies[0]).id, type: "LEGAL" as const, title: "Protocolización de acta de asamblea (demo)", dueDate: new Date(NOW.getTime() + 12 * 86400000) },
    { companyId: null, type: "ACTIVIDAD" as const, title: "Revisión trimestral de expedientes (demo)", dueDate: new Date(NOW.getTime() + 8 * 86400000) },
  ];
  for (const e of extra) await prisma.obligation.create({ data: { ...e, fiscalYear: e.dueDate.getFullYear(), month: e.dueDate.getMonth() + 1, isDemo: true, responsibleId: users.ADMIN_LEGAL } });

  console.log("▸ Certificados y credenciales fiscales (demo, cifrados)");
  for (const [ci, co] of companies.entries()) {
    const r = rng(12000 + ci);
    const soon = r() < 0.2;
    await prisma.fiscalCredential.createMany({
      data: [
        { companyId: co.id, type: "EFIRMA", label: "e.firma (FIEL) – representante", serialNumber: `DEMO-${String(ci + 1).padStart(2, "0")}-FIEL`, validFrom: new Date(YEAR - 2, 3, 1), validTo: soon ? new Date(NOW.getTime() + (6 + r() * 20) * 86400000) : new Date(YEAR + 1 + Math.floor(r() * 3), Math.floor(r() * 12), 1), secretCipher: encryptSecret("Contraseña de demostración – no real"), isDemo: true, notes: "Registro de demostración" },
        { companyId: co.id, type: "CSD", label: "Certificado de Sello Digital", serialNumber: `DEMO-${String(ci + 1).padStart(2, "0")}-CSD`, validFrom: new Date(YEAR - 1, 0, 15), validTo: new Date(YEAR + 3, 0, 15), isDemo: true },
      ],
    });
  }

  console.log("▸ Bitácora inicial");
  await prisma.auditLog.create({ data: { userId: users.SUPERADMIN, action: "CONFIGURACION", entity: "Sistema", summary: "Inicialización del sistema con catálogos y datos de demostración" } });

  const counts = {
    empresas: await prisma.company.count(),
    categorias: await prisma.category.count(),
    carpetasBase: await prisma.companyCategory.count(),
    documentos: await prisma.document.count(),
    registros: await prisma.record.count(),
    obligaciones: await prisma.obligation.count(),
  };
  console.log("✓ Listo", counts);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
