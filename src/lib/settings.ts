import { prisma } from "./db";
import { DEFAULT_ALERT_DAYS } from "./constants";

export type AppSettings = {
  orgName: string;
  defaultDueDay: number;
  alertDays: number[];
  warnDays: number;
  expiringDays: number;
  segregationOfDuties: boolean;
  maxUploadMb: number;
  csfValidityDays: number;
};

export const DEFAULT_SETTINGS: AppSettings = {
  orgName: "Optima Dual Solutions",
  defaultDueDay: 17,
  alertDays: DEFAULT_ALERT_DAYS,
  warnDays: 7,
  expiringDays: 30,
  segregationOfDuties: true,
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 25),
  csfValidityDays: 90,
};

export async function getSettings(): Promise<AppSettings> {
  const row = await prisma.setting.findUnique({ where: { key: "general" } });
  return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<AppSettings>) || {}) };
}

export async function saveSettings(s: Partial<AppSettings>) {
  const merged = { ...(await getSettings()), ...s };
  await prisma.setting.upsert({ where: { key: "general" }, create: { key: "general", value: merged }, update: { value: merged } });
  return merged;
}
