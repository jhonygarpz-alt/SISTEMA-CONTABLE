import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { createSession, verifyCredentials } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { HttpError } from "@/lib/errors";

const schema = z.object({ email: z.string().email("Correo inválido"), password: z.string().min(1, "Ingrese la contraseña") });

export const POST = handler(async (req) => {
  const body = schema.parse(await readJson(req));
  const r = await verifyCredentials(body.email, body.password);
  if (!r.user) {
    await audit({ userId: r.userId ?? null, action: "LOGIN_FALLIDO", entity: "Usuario", summary: `Intento fallido de acceso con ${body.email.toLowerCase()}`, ip: ipOf(req) });
    throw new HttpError(401, r.error!);
  }
  await createSession(r.user.id);
  await audit({ userId: r.user.id, action: "LOGIN", entity: "Usuario", entityId: r.user.id, summary: "Inicio de sesión", ip: ipOf(req) });
  return { ok: true };
});
