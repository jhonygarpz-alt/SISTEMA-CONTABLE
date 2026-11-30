import { handler, ipOf } from "@/lib/api";
import { destroySession, getPrincipal } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const POST = handler(async (req) => {
  const p = await getPrincipal();
  await destroySession();
  if (p) await audit({ userId: p.id, action: "LOGOUT", entity: "Usuario", entityId: p.id, summary: "Cierre de sesión", ip: ipOf(req) });
  return { ok: true };
});
