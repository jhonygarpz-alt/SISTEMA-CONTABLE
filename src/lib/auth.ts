import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { prisma } from "./db";
import { randomToken, sha256 } from "./crypto";
import { SESSION_COOKIE, type RoleKey } from "./constants";
import type { Principal } from "./permissions";
import { unauthorized } from "./errors";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const ttlHours = () => Number(process.env.SESSION_TTL_HOURS || 8);

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export function validatePasswordStrength(pw: string): string | null {
  if (pw.length < 10) return "La contraseña debe tener al menos 10 caracteres";
  if (!/[A-Z]/.test(pw) || !/[a-z]/.test(pw) || !/\d/.test(pw)) return "La contraseña debe incluir mayúsculas, minúsculas y números";
  return null;
}

export async function clientInfo() {
  const h = await headers();
  return {
    ip: (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || null,
    userAgent: h.get("user-agent")?.slice(0, 300) || null,
  };
}

/** Verifica credenciales con bloqueo por intentos fallidos. Devuelve el usuario o un mensaje de error. */
export async function verifyCredentials(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  const generic = "Correo o contraseña incorrectos";
  if (!user) {
    await bcrypt.compare(password, "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.Y5bF0a1aE6lZrH7m4W0xQe2C3e1a"); // tiempo constante
    return { error: generic };
  }
  if (!user.active) return { error: "Usuario desactivado. Contacte al administrador." };
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { error: `Cuenta bloqueada temporalmente por intentos fallidos. Intente después de las ${user.lockedUntil.toLocaleTimeString("es-MX", { timeZone: "America/Mexico_City", hour: "2-digit", minute: "2-digit" })}.` };
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    const attempts = user.failedAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedAttempts: attempts >= MAX_ATTEMPTS ? 0 : attempts, lockedUntil: attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
    });
    return { error: generic, userId: user.id };
  }
  await prisma.user.update({ where: { id: user.id }, data: { failedAttempts: 0, lockedUntil: null, lastLoginAt: new Date() } });
  return { user };
}

export async function createSession(userId: string) {
  const token = randomToken();
  const { ip, userAgent } = await clientInfo();
  const expiresAt = new Date(Date.now() + ttlHours() * 3600_000);
  await prisma.session.create({ data: { userId, tokenHash: sha256(token), ip, userAgent, expiresAt } });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.updateMany({ where: { tokenHash: sha256(token) }, data: { revokedAt: new Date() } });
  jar.delete(SESSION_COOKIE);
}

/** Usuario autenticado de la petición actual (o null). Cacheado por petición. */
export const getPrincipal = cache(async (): Promise<(Principal & { sessionId: string }) | null> => {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { role: true, grants: true } } },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user.active) return null;
  // Actualiza "última actividad" como máximo cada 5 minutos
  if (Date.now() - session.lastSeenAt.getTime() > 5 * 60_000) {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  const u = session.user;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    roleKey: u.role.key as RoleKey,
    roleName: u.role.name,
    grants: u.grants,
    sessionId: session.id,
  };
});

/** Para páginas: redirige a /login si no hay sesión */
export async function requirePage() {
  const p = await getPrincipal();
  if (!p) redirect("/login");
  return p;
}

/** Para API: lanza 401 si no hay sesión */
export async function requireApi() {
  const p = await getPrincipal();
  if (!p) throw unauthorized();
  return p;
}
