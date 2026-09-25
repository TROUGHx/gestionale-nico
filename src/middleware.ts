import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, sessioneDalToken } from "@/lib/auth";

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // /prenota e' la pagina pubblica: chi si prenota non ha (ne' deve avere)
  // le credenziali del gestionale.
  if (pathname.startsWith("/login") || pathname.startsWith("/prenota")) {
    return NextResponse.next();
  }

  const sessione = await sessioneDalToken(req.cookies.get(COOKIE)?.value);
  if (sessione) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?da=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Tutto tranne gli asset statici di Next e la favicon.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
};
