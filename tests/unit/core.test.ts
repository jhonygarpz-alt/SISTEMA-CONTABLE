import { describe, expect, it, beforeAll } from "vitest";
import { evaluateCategory, aggregateLight, monthsStarted, type DocLite } from "../../src/lib/compliance-core";
import { can, roleTemplate, scopeWhere, visibleCompanyIds, type Principal, type GrantLike } from "../../src/lib/permissions";
import { alertBucket } from "../../src/lib/services/alerts";
import { encryptSecret, decryptSecret } from "../../src/lib/crypto";

const NOW = new Date(2026, 10, 30, 12); // 30 nov 2026

describe("Semáforo de cumplimiento", () => {
  const base = { periodicity: "MENSUAL" as const, year: 2026, dueDay: 17, now: NOW };
  const doc = (month: number, status: DocLite["status"]): DocLite => ({ fiscalYear: 2026, month, status, expiresAt: null });

  it("meses iniciados del ejercicio en curso", () => {
    expect(monthsStarted(2026, NOW)).toHaveLength(11);
    expect(monthsStarted(2025, NOW)).toHaveLength(12);
    expect(monthsStarted(2027, NOW)).toHaveLength(0);
  });

  it("VERDE cuando todos los meses exigibles están validados", () => {
    const docs = Array.from({ length: 11 }, (_, i) => doc(i + 1, "VALIDADO"));
    const r = evaluateCategory(docs, base);
    expect(r.light).toBe("VERDE");
    expect(r.pct).toBe(100);
  });

  it("ROJO si falta un mes con plazo vencido", () => {
    const docs = Array.from({ length: 9 }, (_, i) => doc(i + 1, "VALIDADO")); // falta octubre (límite 17 nov)
    const r = evaluateCategory(docs, base);
    expect(r.periods.find((p) => p.month === 10)?.light).toBe("ROJO");
    expect(r.light).toBe("ROJO");
    expect(r.required).toBe(10); // noviembre aún no es exigible
    expect(r.pct).toBe(90);
  });

  it("AMARILLO para información en revisión", () => {
    const r = evaluateCategory([doc(10, "EN_REVISION")], { ...base, months: [10] });
    expect(r.light).toBe("AMARILLO");
  });

  it("GRIS cuando el periodo aún no es exigible", () => {
    const r = evaluateCategory([], { ...base, months: [11], warnDays: 7 });
    expect(r.periods[0].light).toBe("GRIS");
    expect(r.required).toBe(0);
    expect(r.pct).toBeNull();
  });

  it("VIGENCIA: vencido → ROJO, por vencer → AMARILLO, vigente → VERDE, sin documento → GRIS", () => {
    const v = (exp: Date): DocLite => ({ fiscalYear: 2026, month: 1, status: "VALIDADO", expiresAt: exp });
    const opt = { periodicity: "VIGENCIA" as const, year: 2026, dueDay: 17, now: NOW, expiringDays: 30 };
    expect(evaluateCategory([v(new Date(2026, 9, 1))], opt).light).toBe("ROJO");
    expect(evaluateCategory([v(new Date(2026, 11, 10))], opt).light).toBe("AMARILLO");
    expect(evaluateCategory([v(new Date(2028, 0, 1))], opt).light).toBe("VERDE");
    expect(evaluateCategory([], opt).light).toBe("GRIS");
  });

  it("semáforo agregado por porcentaje", () => {
    expect(aggregateLight(100)).toBe("VERDE");
    expect(aggregateLight(96, true)).toBe("AMARILLO");
    expect(aggregateLight(85)).toBe("AMARILLO");
    expect(aggregateLight(50)).toBe("ROJO");
    expect(aggregateLight(null)).toBe("GRIS");
  });
});

describe("Permisos por empresa, módulo y categoría", () => {
  const SENS = "cat-cert";
  const mk = (role: Principal["roleKey"], grants?: GrantLike[]): Principal => ({
    id: "u",
    name: "u",
    email: "u@x",
    roleKey: role,
    roleName: role,
    grants: grants ?? roleTemplate(role, [SENS]).map((g) => ({ ...g, companyId: g.companyId ?? null })),
  });

  it("superadministrador tiene acceso total", () => {
    expect(can(mk("SUPERADMIN", []), "delete", { companyId: "x", module: "FISCAL", categoryId: SENS, sensitive: true })).toBe(true);
  });

  it("administrador contable: control total contable, sólo lectura fiscal", () => {
    const p = mk("ADMIN_CONTABLE");
    expect(can(p, "validate", { companyId: "a", module: "CONTABLE", categoryId: "c1" })).toBe(true);
    expect(can(p, "view", { companyId: "a", module: "FISCAL", categoryId: "f1" })).toBe(true);
    expect(can(p, "create", { companyId: "a", module: "FISCAL", categoryId: "f1" })).toBe(false);
  });

  it("categorías sensibles requieren concesión explícita", () => {
    expect(can(mk("ADMIN_CONTABLE"), "view", { companyId: "a", module: "FISCAL", categoryId: SENS, sensitive: true })).toBe(false);
    expect(can(mk("CAPTURISTA"), "view", { companyId: "a", module: "FISCAL", categoryId: SENS, sensitive: true })).toBe(false);
    expect(can(mk("ADMIN_FISCAL"), "authorize", { companyId: "a", module: "FISCAL", categoryId: SENS, sensitive: true })).toBe(true);
  });

  it("aislamiento entre empresas", () => {
    const g: GrantLike = { companyId: "A", module: null, categoryId: null, canView: true, canCreate: true, canEdit: false, canDelete: false, canDownload: true, canValidate: false, canAuthorize: false, canExport: false };
    const p = mk("CAPTURISTA", [g]);
    expect(can(p, "view", { companyId: "A", module: "LEGAL", categoryId: "l1" })).toBe(true);
    expect(can(p, "view", { companyId: "B", module: "LEGAL", categoryId: "l1" })).toBe(false);
    expect(visibleCompanyIds(p)).toEqual(["A"]);
    expect(scopeWhere(p, "view")).toEqual({ OR: [{ companyId: "A", category: { sensitive: false } }] });
    expect(scopeWhere(p, "delete")).toEqual({ id: "__sin_acceso__" });
  });

  it("usuario de consulta no puede crear ni descargar", () => {
    const p = mk("CONSULTA");
    expect(can(p, "view", { companyId: "a", module: "CONTABLE" })).toBe(true);
    expect(can(p, "create", { companyId: "a", module: "CONTABLE" })).toBe(false);
    expect(can(p, "download", { companyId: "a", module: "CONTABLE" })).toBe(false);
  });
});

describe("Alertas anticipadas", () => {
  const days = [30, 15, 7, 3, 1];
  it("asigna el umbral correspondiente", () => {
    expect(alertBucket(45, days)).toBeNull();
    expect(alertBucket(30, days)).toBe(30);
    expect(alertBucket(20, days)).toBe(30);
    expect(alertBucket(10, days)).toBe(15);
    expect(alertBucket(5, days)).toBe(7);
    expect(alertBucket(2, days)).toBe(3);
    expect(alertBucket(0, days)).toBe(1);
    expect(alertBucket(-1, days)).toBe("vencida");
  });
});

describe("Cifrado de información sensible", () => {
  beforeAll(() => {
    process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
  });
  it("AES-256-GCM cifra y descifra; el texto cifrado no contiene el original", () => {
    const c = encryptSecret("clave-secreta-123");
    expect(c).not.toContain("clave-secreta");
    expect(decryptSecret(c)).toBe("clave-secreta-123");
  });
  it("detecta manipulación del texto cifrado", () => {
    const c = encryptSecret("dato");
    const parts = c.split(".");
    parts[3] = Buffer.from("otro").toString("base64");
    expect(() => decryptSecret(parts.join("."))).toThrow();
  });
});

describe("Periodicidad trimestral (dictamen de calidad)", () => {
  const NOW2 = new Date(2026, 11, 1, 12); // 1 dic 2026
  const opt = { periodicity: "TRIMESTRAL" as const, year: 2026, dueDay: 17, now: NOW2 };
  const q = (month: number, status: DocLite["status"]): DocLite => ({ fiscalYear: 2026, month, status, expiresAt: null });
  it("evalúa los trimestres iniciados con límite el día 17 del mes siguiente", () => {
    const r = evaluateCategory([q(3, "VALIDADO"), q(5, "VALIDADO")], opt);
    expect(r.periods.map((p) => p.key)).toEqual(["2026-T1", "2026-T2", "2026-T3", "2026-T4"]);
    expect(r.periods[0].deadline?.getMonth()).toBe(3); // 17 de abril
    expect(r.periods[0].deadline?.getDate()).toBe(17);
    expect(r.periods[1].light).toBe("VERDE"); // documento de mayo cuenta para T2
    expect(r.periods[2].light).toBe("ROJO"); // T3 venció el 17 de octubre
    expect(r.periods[3].light).toBe("GRIS"); // T4 vence el 17 de enero
    expect(r.required).toBe(3);
  });
});
