import { NextResponse, type NextRequest } from "next/server";

/**
 * Filtro rápido en el borde: si no existe cookie de sesión redirige a /login.
 * La validación real de la sesión (BD, expiración, revocación) y de permisos ocurre en el servidor
 * (getPrincipal / requireApi) en cada página y endpoint.
 */
const PUBLIC = ["/login", "/api/v1/auth/login", "/api/v1/health", "/api/v1/cron", "/icon.svg", "/brand/", "/_next", "/favicon"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (!req.cookies.get("odx_session")) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sesión no válida o expirada" }, { status: 401 });
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname !== "/" ? `?next=${encodeURIComponent(pathname)}` : "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
