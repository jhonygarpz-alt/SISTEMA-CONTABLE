import { handler } from "@/lib/api";
import { runAlerts } from "@/lib/services/alerts";
import { getPrincipal } from "@/lib/auth";
import { unauthorized } from "@/lib/errors";

/** Ejecuta la generación de alertas. Autorización: Bearer CRON_SECRET o sesión de superadministrador. */
export const POST = handler(async (req) => {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  const p = await getPrincipal();
  if (!(secret && auth === `Bearer ${secret}`) && p?.roleKey !== "SUPERADMIN") throw unauthorized();
  return runAlerts();
});
export const GET = POST;
