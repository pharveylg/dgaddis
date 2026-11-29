import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { normalizeClanSlug } from "@/lib/family";

/**
 * ── the demo clan, and why it is a reserved word ────────────────────────────
 *
 * The Dela Cruz family is sample data: it exists so a visitor arriving with no
 * clan sees a working site instead of an empty one. It is READ-ONLY. Every
 * write path refuses it, the edit screens replace themselves with a prompt,
 * and nothing can wipe it.
 *
 * Making it a reserved slug rather than a column on `clan_publication` matters:
 * `createClanSpace` already refuses to create "default", and "demo" is exactly
 * the kind of slug a real family would pick. It has to be refused too, or the
 * sample data and somebody's real tree would share a name.
 */
export const DEMO_CLAN_SLUG = "demo";

/** The real clan that used to live in the `default` slot. */
export const PRIMARY_CLAN_SLUG = "dgaddis";

export const ACTIVE_CLAN_COOKIE = "clanroots_active_clan";

/** Slugs that no family may claim, because the product uses them. */
export const RESERVED_CLAN_SLUGS = ["default", DEMO_CLAN_SLUG] as const;

export function isReservedClanSlug(slug: string | null | undefined): boolean {
  const s = normalizeClanSlug(slug);
  return (RESERVED_CLAN_SLUGS as readonly string[]).includes(s);
}

/**
 * Is the request looking at the demo clan?
 *
 * No cookie means the demo: an anonymous visitor, a first-time user, or the
 * root of the site. A cookie naming anything else means a real clan.
 */
export function isDemoRequest(req: NextRequest): boolean {
  const raw = req.cookies.get(ACTIVE_CLAN_COOKIE)?.value || "";
  const slug = normalizeClanSlug(raw);
  return !slug || slug === DEMO_CLAN_SLUG || slug === "default";
}

/**
 * The refusal every write endpoint returns for the demo clan.
 *
 * A 403 with a reason, not a silent no-op. The UI reads `code === "DEMO_READ_ONLY"`
 * and shows the create-or-switch prompt, so a blocked edit becomes a way into
 * the product rather than a dead end.
 */
export function demoReadOnlyResponse(): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      code: "DEMO_READ_ONLY",
      error:
        "This is sample data for the Dela Cruz family. Create your own clan, or switch to one you already have, to make changes.",
      createHref: "/register",
      switchTab: "switch",
    },
    { status: 403 }
  );
}
