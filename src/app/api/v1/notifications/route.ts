import { z } from "zod";
import { handler, readJson } from "@/lib/api";
import { requireApi } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const GET = handler(async (req) => {
  const p = await requireApi();
  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") || 20), 100);
  const onlyUnread = url.searchParams.get("unread") === "1";
  const [items, unread] = await Promise.all([
    prisma.notification.findMany({ where: { userId: p.id, ...(onlyUnread ? { readAt: null } : {}) }, orderBy: { createdAt: "desc" }, take: limit }),
    prisma.notification.count({ where: { userId: p.id, readAt: null } }),
  ]);
  return { items, unread };
});

const patch = z.object({ ids: z.array(z.string()).optional(), all: z.boolean().optional(), unread: z.boolean().optional() });

export const PATCH = handler(async (req) => {
  const p = await requireApi();
  const b = patch.parse(await readJson(req));
  const where = b.all ? { userId: p.id, readAt: null } : { userId: p.id, id: { in: b.ids ?? [] } };
  await prisma.notification.updateMany({ where, data: { readAt: b.unread ? null : new Date() } });
  return { ok: true };
});

export const DELETE = handler(async (req) => {
  const p = await requireApi();
  const b = patch.parse(await readJson(req));
  await prisma.notification.deleteMany({ where: { userId: p.id, ...(b.all ? { readAt: { not: null } } : { id: { in: b.ids ?? [] } }) } });
  return { ok: true };
});
