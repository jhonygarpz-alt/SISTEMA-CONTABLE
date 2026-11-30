import { z } from "zod";
import { handler, ipOf, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { systemPerms } from "@/lib/permissions";
import { forbidden } from "@/lib/errors";
import { getSettings, saveSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  await requireApi();
  return getSettings();
});

const schema = z.object({
  orgName: z.string().min(2).max(120).optional(),
  defaultDueDay: z.number().int().min(1).max(28).optional(),
  alertDays: z.array(z.number().int().min(0).max(365)).min(1).max(10).optional(),
  warnDays: z.number().int().min(0).max(60).optional(),
  expiringDays: z.number().int().min(1).max(180).optional(),
  segregationOfDuties: z.boolean().optional(),
  maxUploadMb: z.number().int().min(1).max(100).optional(),
  csfValidityDays: z.number().int().min(1).max(365).optional(),
});

export const PUT = handler(async (req) => {
  const p = await requireApi();
  if (!systemPerms.manageSettings(p)) throw forbidden();
  const b = schema.parse(await readJson(req));
  const s = await saveSettings(b);
  await audit({ userId: p.id, action: "CONFIGURACION", entity: "Sistema", summary: "Actualizó la configuración general", details: b, ip: ipOf(req) });
  return s;
});
