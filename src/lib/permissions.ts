import type { ModuleKey } from "@prisma/client";
import { ACTION_FIELD, type Action, type RoleKey } from "./constants";

/**
 * Modelo de permisos
 * ------------------
 * Cada usuario tiene concesiones (PermissionGrant) con un alcance: empresa, módulo y categoría.
 * Un valor nulo en el alcance significa "todos". Una acción está permitida si al menos una
 * concesión que cubra el alcance solicitado tiene la bandera correspondiente.
 *
 * Categorías sensibles (p. ej. Certificados FIEL/CIEC): sólo las cubren concesiones que
 * nombran explícitamente la categoría. Las concesiones generales de módulo NO las incluyen.
 *
 * El Superadministrador tiene acceso total. Estas funciones se ejecutan en el servidor
 * (API y componentes de servidor); la interfaz sólo las usa para ocultar botones.
 */

export type GrantFlags = {
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canDownload: boolean;
  canValidate: boolean;
  canAuthorize: boolean;
  canExport: boolean;
};

export type GrantLike = GrantFlags & {
  companyId: string | null;
  module: ModuleKey | null;
  categoryId: string | null;
};

export type Principal = {
  id: string;
  name: string;
  email: string;
  roleKey: RoleKey;
  roleName: string;
  grants: GrantLike[];
};

export type Scope = {
  companyId?: string | null;
  module?: ModuleKey | null;
  categoryId?: string | null;
  sensitive?: boolean;
};

const flag = (g: GrantFlags, action: Action) => g[ACTION_FIELD[action] as keyof GrantFlags];

export function isSuperAdmin(p: Principal) {
  return p.roleKey === "SUPERADMIN";
}

function covers(g: GrantLike, s: Scope) {
  if (s.companyId != null && g.companyId != null && g.companyId !== s.companyId) return false;
  if (s.module != null && g.module != null && g.module !== s.module) return false;
  if (s.categoryId != null && g.categoryId != null && g.categoryId !== s.categoryId) return false;
  if (s.sensitive && (s.categoryId == null || g.categoryId !== s.categoryId)) return false;
  return true;
}

/** ¿Puede el usuario realizar la acción en el alcance? Campos de alcance omitidos = "en alguno". */
export function can(p: Principal, action: Action, scope: Scope = {}): boolean {
  if (isSuperAdmin(p)) return true;
  return p.grants.some((g) => flag(g, action) && covers(g, scope));
}

/** Empresas visibles: "all" o lista de IDs */
export function visibleCompanyIds(p: Principal, action: Action = "view"): "all" | string[] {
  if (isSuperAdmin(p)) return "all";
  const gs = p.grants.filter((g) => flag(g, action));
  if (gs.some((g) => g.companyId == null)) return "all";
  return [...new Set(gs.map((g) => g.companyId!))];
}

/** Filtro Prisma para entidades con companyId + categoryId + category (Document, Record). */
export function scopeWhere(p: Principal, action: Action) {
  if (isSuperAdmin(p)) return {};
  const ors = p.grants
    .filter((g) => flag(g, action))
    .map((g) => {
      const w: Record<string, unknown> = {};
      if (g.companyId) w.companyId = g.companyId;
      if (g.categoryId) w.categoryId = g.categoryId;
      const cat: Record<string, unknown> = {};
      if (g.module) cat.module = g.module;
      if (!g.categoryId) cat.sensitive = false;
      if (Object.keys(cat).length) w.category = cat;
      return w;
    });
  if (!ors.length) return { id: "__sin_acceso__" };
  return { OR: ors };
}

/** Filtro para obligaciones (companyId + categoría opcional) */
export function obligationScopeWhere(p: Principal, action: Action = "view") {
  if (isSuperAdmin(p)) return {};
  const ids = visibleCompanyIds(p, action);
  if (ids === "all") return {};
  return { OR: [{ companyId: { in: ids } }, { companyId: null }] };
}

// ---------------------------------------------------------------------------
// Permisos de sistema (no ligados a empresa)
// ---------------------------------------------------------------------------
export const systemPerms = {
  manageUsers: (p: Principal) => p.roleKey === "SUPERADMIN",
  manageSettings: (p: Principal) => p.roleKey === "SUPERADMIN",
  manageCompanies: (p: Principal) => ["SUPERADMIN", "DIRECCION"].includes(p.roleKey),
  viewAudit: (p: Principal) => ["SUPERADMIN", "DIRECCION", "AUDITOR"].includes(p.roleKey),
  viewConsolidated: (p: Principal) => ["SUPERADMIN", "DIRECCION", "AUDITOR"].includes(p.roleKey) || visibleCompanyIds(p) === "all",
};

// ---------------------------------------------------------------------------
// Plantillas por rol
// ---------------------------------------------------------------------------
const ALL: GrantFlags = { canView: true, canCreate: true, canEdit: true, canDelete: true, canDownload: true, canValidate: true, canAuthorize: true, canExport: true };
const NONE: GrantFlags = { canView: false, canCreate: false, canEdit: false, canDelete: false, canDownload: false, canValidate: false, canAuthorize: false, canExport: false };
const f = (p: Partial<GrantFlags>): GrantFlags => ({ ...NONE, ...p });
const READ = f({ canView: true, canDownload: true });

type TemplateGrant = Omit<GrantLike, "companyId"> & { companyId?: string | null };

/**
 * Plantilla de concesiones para un rol. `sensitiveCategoryIds` son las categorías
 * restringidas (Certificados) que deben concederse explícitamente.
 */
export function roleTemplate(role: RoleKey, sensitiveCategoryIds: string[]): TemplateGrant[] {
  const g = (module: ModuleKey | null, flags: GrantFlags, categoryId: string | null = null): TemplateGrant => ({ module, categoryId, ...flags });
  const sensitive = (flags: GrantFlags) => sensitiveCategoryIds.map((id) => g("FISCAL", flags, id));
  switch (role) {
    case "SUPERADMIN":
      return [g(null, ALL), ...sensitive(ALL)];
    case "DIRECCION":
      return [g(null, f({ canView: true, canDownload: true, canExport: true, canAuthorize: true, canValidate: true })), ...sensitive(f({ canView: true, canDownload: true, canAuthorize: true }))];
    case "ADMIN_CONTABLE":
      return [g("CONTABLE", ALL), g("AUDITORIA", ALL), g("FISCAL", READ), g("LEGAL", READ)];
    case "ADMIN_FISCAL":
      return [g("FISCAL", ALL), ...sensitive(ALL), g("CONTABLE", READ), g("LEGAL", READ), g("AUDITORIA", READ)];
    case "ADMIN_LEGAL":
      return [g("LEGAL", ALL), g("CONTABLE", READ), g("FISCAL", READ), g("AUDITORIA", READ)];
    case "CAPTURISTA":
      return [g(null, f({ canView: true, canCreate: true, canEdit: true, canDownload: true }))];
    case "REVISOR":
      return [g(null, f({ canView: true, canDownload: true, canValidate: true }))];
    case "CONSULTA":
      return [g(null, f({ canView: true }))];
    case "AUDITOR":
      return [g(null, f({ canView: true, canDownload: true, canExport: true })), ...sensitive(f({ canView: true }))];
    default:
      return [];
  }
}
