import { prisma } from "./db";
import type { Prisma } from "@prisma/client";

export type AuditInput = {
  userId?: string | null;
  action: string; // CREAR, EDITAR, ELIMINAR, VALIDAR, RECHAZAR, DESCARGAR, LOGIN...
  entity: string; // Documento, Registro, Empresa, Usuario...
  entityId?: string | null;
  companyId?: string | null;
  summary: string;
  details?: Prisma.InputJsonValue;
  ip?: string | null;
};

export async function audit(input: AuditInput) {
  try {
    await prisma.auditLog.create({ data: { ...input } });
  } catch (e) {
    console.error("No se pudo registrar la bitácora", e);
  }
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  LOGIN: "Inicio de sesión",
  LOGIN_FALLIDO: "Intento fallido",
  LOGOUT: "Cierre de sesión",
  CREAR: "Creación",
  EDITAR: "Edición",
  ELIMINAR: "Eliminación",
  RESTAURAR: "Restauración",
  PURGAR: "Eliminación definitiva",
  CARGAR: "Carga de archivo",
  NUEVA_VERSION: "Nueva versión",
  ENVIAR_REVISION: "Envío a revisión",
  VALIDAR: "Validación",
  RECHAZAR: "Rechazo",
  DESCARGAR: "Descarga",
  EXPORTAR: "Exportación",
  VER_SECRETO: "Consulta de dato cifrado",
  PERMISOS: "Cambio de permisos",
  SESION_REVOCADA: "Sesión revocada",
  CONFIGURACION: "Configuración",
  RESPALDO: "Respaldo",
};
