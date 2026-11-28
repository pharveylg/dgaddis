import { NextRequest, NextResponse } from "next/server";
import { normalizeClanSlug } from "@/lib/family";

const ACTIVE_CLAN_COOKIE = "clanroots_active_clan";

/**
 * Middleware handles:
 * 1. Shareable clan links `/c/<slug>` -> sets `clanroots_active_clan=<slug>` cookie and redirects cleanly to `/`
 *    (or `/c/<slug>/tree` -> redirects to `/tree` with that clan active!).
 * 2. `?clan=<slug>` query parameter on any page -> sets `clanroots_active_clan=<slug>` cookie and strips `?clan=` cleanly.
 */
export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;

  // 1. Handle /c/<slug> or /c/<slug>/<subpath>
  if (pathname === "/c" || pathname.startsWith("/c/")) {
    const rest = pathname.slice("/c/".length);
    const segments = rest.split("/").filter(Boolean);
    const rawSlug = segments[0] || "default";
    const subPath = segments.length > 1 ? `/${segments.slice(1).join("/")}` : "/";
    const slug = normalizeClanSlug(rawSlug);

    const dest = req.nextUrl.clone();
    dest.pathname = subPath;
    dest.searchParams.delete("clan");

    const res = NextResponse.redirect(dest);
    if (slug === "default") {
      res.cookies.delete(ACTIVE_CLAN_COOKIE);
    } else {
      res.cookies.set(ACTIVE_CLAN_COOKIE, slug, {
        httpOnly: false,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 90,
      });
    }
    return res;
  }

  // 2. Handle ?clan=<slug> on any route
  if (searchParams.has("clan")) {
    const slug = normalizeClanSlug(searchParams.get("clan"));
    const dest = req.nextUrl.clone();
    dest.searchParams.delete("clan");

    const res = NextResponse.redirect(dest);
    if (slug === "default") {
      res.cookies.delete(ACTIVE_CLAN_COOKIE);
    } else {
      res.cookies.set(ACTIVE_CLAN_COOKIE, slug, {
        httpOnly: false,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 90,
      });
    }
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/c", "/c/:path*", "/((?!api|_next/static|_next/image|images|favicon.ico).*)"],
};
