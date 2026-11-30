export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}
export const forbidden = (msg = "No cuenta con permisos para realizar esta acción") => new HttpError(403, msg);
export const notFound = (msg = "Recurso no encontrado") => new HttpError(404, msg);
export const badRequest = (msg: string, details?: unknown) => new HttpError(400, msg, details);
export const unauthorized = (msg = "Sesión no válida o expirada") => new HttpError(401, msg);
