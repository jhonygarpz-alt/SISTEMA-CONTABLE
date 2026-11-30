import type { ModuleKey, Periodicity } from "@prisma/client";

export const APP_NAME = "Optima Dual Solutions";
export const APP_SUBTITLE = "Sistema Contable, Fiscal y Legal";
export const APP_VERSION = "v1.0";

export const COMPANY_COOKIE = "odx_empresa";
export const SESSION_COOKIE = "odx_session";

export const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
export const MONTHS_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export const MODULES: { key: ModuleKey; slug: string; name: string; description: string }[] = [
  { key: "CONTABLE", slug: "contable", name: "Contable", description: "Balanzas, bancos, cuentas y registros contables" },
  { key: "FISCAL", slug: "fiscal", name: "Fiscal", description: "Certificados, constancias, opiniones y declaraciones" },
  { key: "LEGAL", slug: "legal", name: "Legal", description: "Volumétricos, actas, asambleas y confirmaciones" },
];

export function moduleBySlug(slug: string) {
  return MODULES.find((m) => m.slug === slug.toLowerCase());
}
export function moduleByKey(key: ModuleKey) {
  return MODULES.find((m) => m.key === key)!;
}

export type CategoryDef = {
  module: ModuleKey;
  code: string;
  name: string;
  periodicity: Periodicity;
  hasAmounts?: boolean;
  financialKey?: string;
  sensitive?: boolean;
  description?: string;
  /** Para ANUAL: mes del ejercicio siguiente en que vence la entrega */
  annualDueMonth?: number;
};

/** 27 categorías documentales (18 contables + 6 fiscales + 3 legales). */
export const CATEGORY_DEFS: CategoryDef[] = [
  // ---- Contable (18)
  { module: "CONTABLE", code: "balanzas-mensuales", name: "Balanzas mensuales", periodicity: "MENSUAL", description: "Balanza de comprobación mensual" },
  { module: "CONTABLE", code: "bancos", name: "Bancos", periodicity: "MENSUAL", hasAmounts: true, financialKey: "BANCOS", description: "Estados de cuenta y saldos bancarios" },
  { module: "CONTABLE", code: "cuentas-por-cobrar", name: "Cuentas por cobrar", periodicity: "MENSUAL", hasAmounts: true, financialKey: "CXC" },
  { module: "CONTABLE", code: "inventario", name: "Inventario", periodicity: "MENSUAL", hasAmounts: true, financialKey: "INVENTARIO" },
  { module: "CONTABLE", code: "nomina", name: "Nómina", periodicity: "MENSUAL", hasAmounts: true, financialKey: "NOMINA" },
  { module: "CONTABLE", code: "pagos-anticipados", name: "Pagos anticipados", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "deudores-diversos", name: "Deudores diversos", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "prestamos", name: "Préstamos", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "interco", name: "INTERCO", periodicity: "MENSUAL", hasAmounts: true, description: "Operaciones intercompañía" },
  { module: "CONTABLE", code: "funcionarios-y-empleados", name: "Funcionarios y empleados", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "anticipo-a-proveedores", name: "Anticipo a proveedores", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "activo-fijo", name: "Activo fijo", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "depositos-en-garantia", name: "Depósitos en garantía", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "cuentas-por-pagar", name: "Cuentas por pagar", periodicity: "MENSUAL", hasAmounts: true, financialKey: "CXP" },
  { module: "CONTABLE", code: "acreedores-diversos", name: "Acreedores diversos", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "anticipo-a-clientes", name: "Anticipo a clientes", periodicity: "MENSUAL", hasAmounts: true },
  { module: "CONTABLE", code: "capital", name: "Capital", periodicity: "ANUAL", hasAmounts: true, annualDueMonth: 3 },
  { module: "CONTABLE", code: "ventas", name: "Ventas", periodicity: "MENSUAL", hasAmounts: true, financialKey: "VENTAS" },
  // ---- Fiscal (6)
  { module: "FISCAL", code: "certificados", name: "Certificados (FIEL, CIEC, e.firma)", periodicity: "VIGENCIA", sensitive: true, description: "Certificados digitales y credenciales fiscales (acceso restringido)" },
  { module: "FISCAL", code: "constancias-situacion-fiscal", name: "Constancias de situación fiscal", periodicity: "VIGENCIA" },
  { module: "FISCAL", code: "opiniones-cumplimiento", name: "Opiniones de cumplimiento", periodicity: "VIGENCIA" },
  { module: "FISCAL", code: "declaraciones-provisionales", name: "Declaraciones provisionales", periodicity: "MENSUAL", hasAmounts: true, financialKey: "IMPUESTOS" },
  { module: "FISCAL", code: "declaracion-anual", name: "Declaración anual", periodicity: "ANUAL", hasAmounts: true, annualDueMonth: 3 },
  { module: "FISCAL", code: "imss-sar-infonavit-isn", name: "IMSS, SAR, INFONAVIT y 3% ISN", periodicity: "MENSUAL", hasAmounts: true, financialKey: "SEGURIDAD_SOCIAL" },
  // ---- Legal (3)
  { module: "LEGAL", code: "volumetricos", name: "Volumétricos", periodicity: "MENSUAL", description: "Controles volumétricos de hidrocarburos" },
  { module: "LEGAL", code: "actas-y-asambleas", name: "Actas y asambleas", periodicity: "ANUAL", annualDueMonth: 4 },
  { module: "LEGAL", code: "confirmacion-abogados-consejo", name: "Confirmación de abogados y consejo", periodicity: "ANUAL", annualDueMonth: 3 },
];

export const COMPANY_SEED = [
  "Fluormex SA de CV",
  "Fluorcell SA de CV",
  "Transenergy Logistics SA de CV",
  "Reyes Enrique Vazques Urrea SA de CV",
  "Traner Transportes SA de CV",
  "Dus Petroleum SA de CV",
  "Autotanques Argo SA de CV",
  "Valudor Products Mexico SA de CV",
  "Teknigrow SA de CV",
  "Equifirst",
  "Jeque Transportation SA de CV",
  "OD servicios profesionales SA de CV",
];

export const ROLE_DEFS = [
  { key: "SUPERADMIN", name: "Superadministrador", description: "Control total del sistema, usuarios, permisos y configuración" },
  { key: "DIRECCION", name: "Dirección general", description: "Consulta consolidada, descarga, exportación y autorización" },
  { key: "ADMIN_CONTABLE", name: "Administrador contable", description: "Gestión completa del módulo contable" },
  { key: "ADMIN_FISCAL", name: "Administrador fiscal", description: "Gestión completa del módulo fiscal, incluidos certificados" },
  { key: "ADMIN_LEGAL", name: "Administrador legal", description: "Gestión completa del módulo legal" },
  { key: "CAPTURISTA", name: "Capturista", description: "Carga de documentos y captura de registros" },
  { key: "REVISOR", name: "Revisor", description: "Validación o rechazo de información enviada a revisión" },
  { key: "CONSULTA", name: "Usuario de consulta", description: "Sólo lectura" },
  { key: "AUDITOR", name: "Auditor", description: "Lectura, descarga, exportación y bitácora de auditoría" },
] as const;

export type RoleKey = (typeof ROLE_DEFS)[number]["key"];

export const ACTIONS = ["view", "create", "edit", "delete", "download", "validate", "authorize", "export"] as const;
export type Action = (typeof ACTIONS)[number];
export const ACTION_LABELS: Record<Action, string> = {
  view: "Visualizar",
  create: "Crear",
  edit: "Editar",
  delete: "Eliminar",
  download: "Descargar",
  validate: "Validar",
  authorize: "Autorizar",
  export: "Exportar",
};
export const ACTION_FIELD: Record<Action, string> = {
  view: "canView",
  create: "canCreate",
  edit: "canEdit",
  delete: "canDelete",
  download: "canDownload",
  validate: "canValidate",
  authorize: "canAuthorize",
  export: "canExport",
};

export const STATUS_LABELS: Record<string, string> = {
  BORRADOR: "Borrador",
  EN_REVISION: "En revisión",
  VALIDADO: "Validado",
  RECHAZADO: "Rechazado",
};

export const OBLIGATION_TYPE_LABELS: Record<string, string> = {
  FISCAL: "Obligación fiscal",
  CERTIFICADO: "Vencimiento de certificado",
  ENTREGA_CONTABLE: "Entrega de información contable",
  DECLARACION_MENSUAL: "Declaración mensual",
  DECLARACION_ANUAL: "Declaración anual",
  RENOVACION: "Renovación",
  REUNION: "Reunión",
  LEGAL: "Compromiso legal",
  ACTIVIDAD: "Actividad asignada",
};

export const ALLOWED_MIME: Record<string, string> = {
  pdf: "application/pdf",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  xml: "application/xml",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
};
export const ALLOWED_EXT = Object.keys(ALLOWED_MIME);

export const DEFAULT_ALERT_DAYS = [30, 15, 7, 3, 1];
