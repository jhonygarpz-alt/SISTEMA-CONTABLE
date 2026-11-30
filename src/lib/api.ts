import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./errors";

/** Envoltura para route handlers: errores controlados → JSON con código HTTP. */
export function handler<C = unknown>(fn: (req: Request, ctx: C) => Promise<Response | unknown>) {
  return async (req: Request, ctx: C) => {
    try {
      const res = await fn(req, ctx);
      if (res instanceof Response) return res;
      return NextResponse.json(res ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "Datos inválidos", details: e.flatten() }, { status: 400 });
      console.error(e);
      return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 });
    }
  };
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "Cuerpo JSON inválido");
  }
}

export function ipOf(req: Request) {
  return (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
}

export type RouteCtx<P extends Record<string, string>> = { params: Promise<P> };
