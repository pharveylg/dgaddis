import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { normalizeClanSlug } from "@/lib/family";

/**
 * ── the home space, and how the site is addressed ────────────────────────────
 *
 * ClanRoots serves one family at a time. Which one is decided by the PATH, not
 * by a remembered choice:
 *
 *   clanroots.vercel.app                the ClanRoots home space, read-only
 *   clanroots.vercel.app/c/<slug>      a clan's home
 *   clanroots.vercel.app/c/<slug>/tree its family tree
 *
 * The root is ALWAYS the home space. That is the point: the front door shows no family
 * of its own, only "select a clan", and a real family's site has an address you can
 * write down. Nothing is remembered between visits, so a shared link means the
 * same thing to everyone who opens it, and a lapsed visitor is never silently
 * dropped into somebody's family.
 *
 * This replaced a cookie-based scheme where `/c/<slug>` set a 90-day cookie
 * and redirected to `/`. That made the address bar say `/` for every clan —
 * the one thing an address bar must not do — and it meant "which family am I
 * looking at" lived in a thing that expires.
 */

/** The ClanRoots home space. Never writable, never claimable. */
export const HOME_SPACE_SLUG = "demo";

/**
 * Where the home space's data actually lives.
 *
 * The home space predates clan rows: it is the `site_config` singleton, historically
 * addressed as "default". URLs say `demo`; storage says `default`. Keeping the
 * two names is deliberate — renaming the storage key would touch every row for
 * no user-visible gain, and "default" would then have to become reserved again.
 */
export const HOME_STORAGE_SLUG = "default";


/**
 * Slugs no family may claim, because the product uses them.
 *
 * "demo" is exactly the slug a real family would pick, so it has to be refused
 * or the sample data and somebody's real tree would share a name.
 */
export const RESERVED_CLAN_SLUGS = ["default", HOME_SPACE_SLUG] as const;

/** Request header the middleware uses to tell the server which clan this is. */
export const CLAN_HEADER = "x-clan-slug";

export function isReservedClanSlug(slug: string | null | undefined): boolean {
  const s = normalizeClanSlug(slug);
  return (RESERVED_CLAN_SLUGS as readonly string[]).includes(s);
}

/** Is this slug the home space? Empty, "demo", and the legacy storage key all are. */
export function isHomeSpaceSlug(slug: string | null | undefined): boolean {
  const s = normalizeClanSlug(slug);
  return !s || s === HOME_SPACE_SLUG || s === HOME_STORAGE_SLUG;
}

/** Public slug → storage slug. The home space is stored under its legacy key. */
export function toStorageSlug(publicSlug: string | null | undefined): string {
  const s = normalizeClanSlug(publicSlug);
  return !s || s === HOME_SPACE_SLUG ? HOME_STORAGE_SLUG : s;
}

/** Storage slug → public slug, for building links. */
export function toPublicSlug(storageSlug: string | null | undefined): string {
  const s = normalizeClanSlug(storageSlug);
  return !s || s === HOME_STORAGE_SLUG ? HOME_SPACE_SLUG : s;
}

/**
 * Build a link that stays inside a clan.
 *
 * `/c/<slug>` + `/tree` → `/c/<slug>/tree`. The home space has no prefix: its
 * address is the bare root, which is what a first-time visitor should see.
 */
export function clanHref(storageSlug: string | null | undefined, path: string) {
  const s = toPublicSlug(storageSlug);
  if (s === HOME_SPACE_SLUG) return path || "/";
  const clean = path === "/" ? "" : path.startsWith("/") ? path : `/${path}`;
  return `/c/${s}${clean}`;
}

/**
 * Split `/c/<slug>/<rest>` into its parts. Returns null for non-clan paths.
 * A trailing path is preserved: `/c/<slug>/tree` → { slug: "<slug>", rest: "/tree" }.
 */
export function parseClanPath(pathname: string): {
  slug: string;
  rest: string;
} | null {
  if (pathname !== "/c" && !pathname.startsWith("/c/")) return null;
  const segments = pathname.slice("/c/".length).split("/").filter(Boolean);
  const slug = normalizeClanSlug(segments[0] || "");
  const rest = segments.length > 1 ? `/${segments.slice(1).join("/")}` : "/";
  return { slug, rest };
}

/**
 * Which clan is this request for?
 *
 * Order matters. The header is set by the middleware and is authoritative: it
 * has already validated the slug. The cookie is only a legacy fallback for
 * requests that never passed through middleware.
 */
export function clanSlugFromRequest(req: NextRequest): string {
  const fromHeader = req.headers.get(CLAN_HEADER);
  if (fromHeader) return toStorageSlug(fromHeader);

  const path = parseClanPath(req.nextUrl.pathname);
  if (path) return toStorageSlug(path.slug);

  const fromCookie = req.cookies.get(ACTIVE_CLAN_COOKIE)?.value || "";
  return toStorageSlug(fromCookie);
}

/** Legacy cookie name. No longer set; still read so old links don't break. */
export const ACTIVE_CLAN_COOKIE = "clanroots_active_clan";

/**
 * Is the request looking at the home space?
 *
 * The home space is refused BEFORE any credential is examined: checking the passcode
 * first would answer "wrong passcode" to a correct FAMILY_PASSCODE, which reads
 * as a bug rather than a rule — and would leave the sample data writable to
 * anyone holding the shared code.
 */
export function isHomeSpaceRequest(req: NextRequest): boolean {
  return isHomeSpaceSlug(clanSlugFromRequest(req));
}

/**
 * The refusal every write endpoint returns for the home space.
 *
 * A 403 with a reason, not a silent no-op. The UI reads `code === "HOME_SPACE_READ_ONLY"`
 * and shows the create-or-switch prompt, so a blocked edit becomes a way into
 * the product rather than a dead end.
 */
export function homeSpaceReadOnlyResponse(): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      code: "HOME_SPACE_READ_ONLY",
      error:
        "This is the ClanRoots home space, which has no family of its own to edit. Create your own clan, or switch to one you already have, to make changes.",
      createHref: "/register",
      switchTab: "switch",
    },
    { status: 403 }
  );
}
