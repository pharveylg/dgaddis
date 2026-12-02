import { NextRequest, NextResponse } from "next/server";
import { normalizeClanSlug } from "@/lib/family";
import {
  CLAN_HEADER,
  HOME_SPACE_SLUG,
  RESERVED_CLAN_SLUGS,
  parseClanPath,
} from "@/lib/clan-routing";

/**
 * ── how the site is addressed ───────────────────────────────────────────────
 *
 *   /                    the ClanRoots home space (read-only)
 *   /c/<slug>           that clan's home
 *   /c/<slug>/tree      that clan's tree
 *   /tree                the home space's tree — NEVER a remembered clan's
 *
 * The clan lives in the PATH, and the path is rewritten away before the page
 * runs: `/c/<slug>/tree` becomes `/tree` plus an `x-clan-slug: <slug>`
 * header. Pages therefore never learn that clans have URLs, and all 77
 * internal links keep working untouched.
 *
 * The root is ALWAYS the home space. We do not read a "remembered clan" cookie here,
 * because that would mean the front door sometimes shows a private family to
 * whoever last used the browser — and the requirement is the opposite: land on
 * the sample, then choose.
 *
 * A slug that does not exist is treated as the home space on purpose. A mistyped
 * link should look like a working sample site with "select a clan", not like a
 * broken product — and never like an empty one, which would suggest a family
 * deleted their tree.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 0. API routes: the clan is not in the path, so it comes from the page that
  //    issued the request. A browser sends Referer on same-origin fetches, which
  //    is enough to know that a save made from /c/santos/edit belongs to santos.
  //
  //    Without this, every API call would resolve to the home space and every real
  //    clan would be read-only — the bug this branch exists to prevent, arrived
  //    at from the opposite direction.
  if (pathname.startsWith("/api/")) {
    const referer = req.headers.get("referer") || "";
    let fromPage = "";
    try {
      const url = new URL(referer);
      // only trust a referer that points at us
      if (!req.headers.get("host") || url.host === req.headers.get("host")) {
        const claimed = parseClanPath(url.pathname);
        if (claimed) fromPage = claimed.slug;
      }
    } catch {
      // no or malformed referer — fall through to the explicit header below
    }

    const explicit = req.headers.get(CLAN_HEADER) || "";
    const slug = normalizeClanSlug(explicit || fromPage) || HOME_SPACE_SLUG;

    const headers = new Headers(req.headers);
    headers.set(CLAN_HEADER, slug);
    return NextResponse.next({ request: { headers } });
  }

  // 1. Clan-addressed path: /c/<slug>[/<rest>]
  const claimed = parseClanPath(pathname);
  if (claimed) {
    const { slug, rest } = claimed;

    // The home space has no prefix; its address is the bare root.
    if (!slug || slug === HOME_SPACE_SLUG || slug === "default") {
      return passThrough(req, rest, HOME_SPACE_SLUG);
    }

    // A reserved slug is the product's, not a family's.
    if ((RESERVED_CLAN_SLUGS as readonly string[]).includes(slug)) {
      return passThrough(req, rest, HOME_SPACE_SLUG);
    }

    // An unknown clan is shown as the home space. We do NOT verify existence here:
    // the middleware runs on the Edge before any database client exists, and a
    // round trip on every page load to decide a status code is the wrong trade.
    // The page-level lookup renders the home space for a slug it cannot resolve, so
    // the promise "you never see an empty site" holds either way.
    return passThrough(req, rest, slug);
  }

  // 2. Every other path belongs to the home space. /tree is the home space's tree.
  return passThrough(req, pathname, HOME_SPACE_SLUG);
}

/**
 * Rewrite `to` while carrying the clan in a header, and remember nothing.
 *
 * The legacy clan cookie is cleared so that a browser still holding one from
 * the previous scheme cannot influence which family a later request resolves
 * to. That is the entire fix: the old cookie WAS the ambiguity.
 */
/** Pages that show a family's people. The root belongs to no family, so it has none. */
const FAMILY_PAGES = ["/tree", "/gallery", "/family", "/reunion"];

function isFamilyPage(path: string) {
  return FAMILY_PAGES.some((p) => path === p || path.startsWith(p + "/"));
}

function passThrough(req: NextRequest, to: string, slug: string) {
  // The old sample family used to answer here. It is gone: a visitor who follows
  // an old /tree or /gallery link lands on the front door instead of on
  // somebody else's sample data.
  if (slug === HOME_SPACE_SLUG && isFamilyPage(to)) {
    const home = req.nextUrl.clone();
    home.pathname = "/";
    home.search = "";
    return NextResponse.redirect(home);
  }

  const url = req.nextUrl.clone();
  url.pathname = to || "/";

  const headers = new Headers(req.headers);
  headers.set(CLAN_HEADER, normalizeClanSlug(slug) || HOME_SPACE_SLUG);

  const res = NextResponse.rewrite(url, { request: { headers } });
  if (req.cookies.has("clanroots_active_clan")) {
    res.cookies.delete("clanroots_active_clan");
  }
  return res;
}

export const config = {
  matcher: [
    "/api/:path*",
    "/c",
    "/c/:path*",
    "/((?!api|_next/static|_next/image|images|favicon.ico).*)",
  ],
};
