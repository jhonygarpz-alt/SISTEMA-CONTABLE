import { prisma } from "@/lib/db";
import { storageDriverName } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", db: "ok", storage: storageDriverName(), time: new Date().toISOString() });
  } catch {
    return Response.json({ status: "error", db: "unreachable" }, { status: 503 });
  }
}
