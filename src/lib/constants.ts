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
export const QUARTERS = [
  { q: 1, label: "1er trimestre (Ene–Mar)", short: "T1", lastMonth: 3 },
  { q: 2, label: "2º trimestre (Abr–Jun)", short: "T2", lastMonth: 6 },
  { q: 3, label: "3er trimestre (Jul–Sep)", short: "T3", lastMonth: 9 },
  { q: 4, label: "4º trimestre (Oct–Dic)", short: "T4", lastMonth: 12 },
];
export const MONTHS_SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

export const MODULES: { key: ModuleKey; slug: string; name: string; description: string }[] = [
  { key: "CONTABLE", slug: "contable", name: "Contable", description: "Balanzas, bancos, cuentas y registros contables" },
  { key: "FISCAL", slug: "fiscal", name: "Fiscal", description: "Certificados, constancias, opiniones y declaraciones" },
  { key: "LEGAL", slug: "legal", name: "Legal", description: "Volumétricos, actas, asambleas y confirmaciones" },
  { key: "AUDITORIA", slug: "auditoria", name: "Auditoría externa", description: "Archivos de auditorías externas: informes, requerimientos y observaciones" },
];

export function moduleBySlug(slug: string) {
  return MODULES.find((m) => m.slug === slug.toLowerCase());
}
export function moduleByKey(key: ModuleKey) {
  return MODULES.find((m) => m.key === key)!;
}

/** Empresas del ramo de combustibles (volumétricos y dictamen de calidad) */
export const FUEL = /petroleum|autotanques|transenergy|reyes enrique|revusa|torch industrial/i;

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
  /** Para MENSUAL: día límite del mes siguiente (si difiere del general) */
  defaultDueDay?: number;
  /** Empresas a las que aplica por defecto (si se omite, aplica a todas) */
  appliesTo?: RegExp;
};

/**
 * Categorías documentales.
 * Base solicitada: 27 (18 contables + 6 fiscales + 3 legales).
 * Ampliación solicitada por el equipo: Comercio exterior (contable); Buzón tributario, DIOT /
 * Contabilidad electrónica y Saldos a favor (fiscal); módulo de Auditoría externa (3).
 */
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
  { module: "CONTABLE", code: "comercio-exterior-pedimentos", name: "Comercio exterior (pedimentos)", periodicity: "EVENTUAL", hasAmounts: true, appliesTo: /fluormex/i, description: "Pedimentos y su documentación: factura comercial, COVE, guía o BL, cuenta de gastos del agente aduanal y pago de contribuciones" },
  // ---- Fiscal (6)
  { module: "FISCAL", code: "certificados", name: "Certificados (FIEL, CIEC, e.firma)", periodicity: "VIGENCIA", sensitive: true, description: "Certificados digitales y credenciales fiscales (acceso restringido)" },
  { module: "FISCAL", code: "constancias-situacion-fiscal", name: "Constancias de situación fiscal", periodicity: "VIGENCIA" },
  { module: "FISCAL", code: "opiniones-cumplimiento", name: "Opiniones de cumplimiento", periodicity: "VIGENCIA" },
  { module: "FISCAL", code: "declaraciones-provisionales", name: "Declaraciones provisionales", periodicity: "MENSUAL", hasAmounts: true, financialKey: "IMPUESTOS" },
  { module: "FISCAL", code: "declaracion-anual", name: "Declaración anual", periodicity: "ANUAL", hasAmounts: true, annualDueMonth: 3 },
  { module: "FISCAL", code: "imss-sar-infonavit-isn", name: "IMSS, SAR, INFONAVIT y 3% ISN", periodicity: "MENSUAL", hasAmounts: true, financialKey: "SEGURIDAD_SOCIAL" },
  { module: "FISCAL", code: "diot-contabilidad-electronica", name: "DIOT / Contabilidad electrónica", periodicity: "MENSUAL", defaultDueDay: 28, description: "DIOT, balanza de comprobación y catálogo de cuentas en XML, con sus acuses" },
  { module: "FISCAL", code: "buzon-tributario", name: "Buzón tributario / Actos administrativos activos", periodicity: "EVENTUAL", description: "Notificaciones, requerimientos, cartas invitación y actos de autoridad en proceso (registre la fecha límite de atención en Vigencia)" },
  { module: "FISCAL", code: "saldos-a-favor", name: "Saldos a favor (vaciados)", periodicity: "EVENTUAL", hasAmounts: true, description: "Vaciados y papeles de trabajo de saldos a favor, devoluciones y compensaciones" },
  // ---- Legal (3)
  { module: "LEGAL", code: "volumetricos", name: "Volumétricos", periodicity: "MENSUAL", defaultDueDay: 17, appliesTo: FUEL, description: "Reporte mensual de controles volumétricos de hidrocarburos (vence el día 17 del mes siguiente)" },
  { module: "LEGAL", code: "dictamen-calidad-volumetricos", name: "Dictamen de calidad (volumétricos)", periodicity: "TRIMESTRAL", defaultDueDay: 17, appliesTo: FUEL, description: "Dictamen trimestral de calidad de hidrocarburos (vence el día 17 del mes siguiente a cada trimestre)" },
  { module: "LEGAL", code: "actas-y-asambleas", name: "Actas y asambleas", periodicity: "ANUAL", annualDueMonth: 4 },
  { module: "LEGAL", code: "confirmacion-abogados-consejo", name: "Confirmación de abogados y consejo", periodicity: "ANUAL", annualDueMonth: 3 },
  // ---- Auditoría externa (3)
  { module: "AUDITORIA", code: "auditoria-informe", name: "Informe / dictamen de auditoría", periodicity: "ANUAL", annualDueMonth: 6, description: "Estados financieros dictaminados, informe del auditor y carta de gerencia" },
  { module: "AUDITORIA", code: "auditoria-requerimientos", name: "Requerimientos y entregables al auditor", periodicity: "EVENTUAL", description: "Solicitudes del auditor externo y la información entregada" },
  { module: "AUDITORIA", code: "auditoria-observaciones", name: "Observaciones y seguimiento", periodicity: "EVENTUAL", description: "Cartas de observaciones, recomendaciones y su atención" },
];

/** Catálogo inicial (sólo para bases nuevas). Razones sociales según constancia fiscal cuando existe. */
export const COMPANY_SEED = [
  "OD SOLUTIONS SA DE CV",
  "Fluormex SA de CV",
  "Fluorcell SA de CV",
  "TRANSENERGY LOGISTICS SA DE CV",
  "Reyes Enrique Vazques Urrea SA de CV",
  "TRANER TRANSPORTES SAPI DE CV",
  "DUS PETROLEUM SA DE CV",
  "AUTOTANQUES ARGO SA DE CV",
  "VALUDOR PRODUCTS MEXICO S DE RL DE CV",
  "Teknigrow SA de CV",
  "EQUIFIRST SAPI DE CV, SOFOM, ENR",
  "JEQUE TRANSPORTATION SA DE CV",
  "OD SERVICIOS PROFESIONALES SA DE CV",
  "CHEW CORPORACION SA DE CV",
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
  AUDITORIA: "Auditoría externa",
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

export const PERIODICITY_LABELS: Record<string, string> = {
  MENSUAL: "Entrega mensual",
  TRIMESTRAL: "Entrega trimestral",
  ANUAL: "Entrega anual",
  VIGENCIA: "Control de vigencia",
  EVENTUAL: "Registro por evento",
};
