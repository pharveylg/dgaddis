import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  ACTIVE_CLAN_COOKIE,
  createClanSpace,
  findClansByEmailOrSlug,
  getClanSecurityRecord,
  getSiteConfig,
  updateClanOwnerPasscode,
} from "@/lib/db";
import { formatClanName, normalizeClanSlug } from "@/lib/family";
import {
  getClanExpectedVerifier,
  getClanPasscodeCookieName,
  verifySubmittedClanPasscode,
} from "@/lib/passcode";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";

function maskEmail(email: string): string {
  const clean = email.trim();
  if (!clean || !clean.includes("@")) return "";
  const [local, domain] = clean.split("@");
  if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

function revalidateAll() {
  revalidatePath("/", "layout");
  revalidatePath("/");
  revalidatePath("/tree");
  revalidatePath("/family");
  revalidatePath("/gallery");
  revalidatePath("/register");
  revalidatePath("/reunion");
  revalidatePath("/edit");
}

/**
 * GET /api/clans?q=<email_or_slug>
 * - Without `q`: returns current active clan metadata + masked ownerEmail.
 * - With `q`: searches unlisted clans matching exact owner email or exact clan slug/code.
 */
export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    // The clans that chose to appear on the public Clan Map. The switcher lists
    // them so a visitor can open one without knowing its code. Only PUBLISHED
    // clans are ever returned, and only the fields the Clan Map already shows —
    // no photos, no owner email.
    if (req.nextUrl.searchParams.get("published") === "1") {
      const { getClanMapPayload } = await import("@/lib/clan-map");
      const payload = await getClanMapPayload();
      return NextResponse.json({
        ok: true,
        published: payload.clans.map((c) => ({
          slug: c.slug,
          name: formatClanName(c.displayName || c.surname),
          place: c.place || "",
          memberCount: c.memberCount,
        })),
      });
    }

    const q =
      req.nextUrl.searchParams.get("q")?.trim() ||
      req.nextUrl.searchParams.get("email")?.trim() ||
      req.nextUrl.searchParams.get("slug")?.trim() ||
      "";
    const activeSlug = normalizeClanSlug(
      resolved
    );
    const activeCfg = await getSiteConfig(activeSlug);

    if (!q) {
      return NextResponse.json({
        ok: true,
        activeClan: {
          slug: activeCfg.clan?.slug || "default",
          name: formatClanName(activeCfg.clan?.name || activeCfg.family.surname),
          maskedOwnerEmail: maskEmail(activeCfg.clan?.ownerEmail || ""),
          isDefault: Boolean(activeCfg.clan?.isDefault),
          sharePath:
            activeCfg.clan?.slug && activeCfg.clan.slug !== "default"
              ? `/c/${activeCfg.clan.slug}`
              : "/",
        },
        crossClanMatches: activeCfg.crossClanMatches || [],
      });
    }

    const matches = await findClansByEmailOrSlug(q);
    const mapped = matches.map((m) => ({
      slug: m.slug,
      name: m.name,
      ownerEmail: maskEmail(m.ownerEmail),
      maskedOwnerEmail: maskEmail(m.ownerEmail),
      isDefault: m.isDefault,
      sharePath: m.slug === "default" ? "/" : `/c/${m.slug}`,
    }));
    return NextResponse.json({
      ok: true,
      matches: mapped,
      clans: mapped,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to look up clans.",
      },
      { status: 500 }
    );
  }
}

/**
 * POST /api/clans
 * Creates a brand-new Clan space associated with `ownerEmail` and protected by its own `passcode`,
 * switches the active clan cookie to the new clan, and sets the 30-day unlock cookie immediately!
 */
export async function POST(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const body = await req.json();
    const surname = String(body.surname || "").trim();
    const ownerEmail = String(body.ownerEmail || "").trim().toLowerCase();
    const passcode = String(body.passcode || "").trim();
    const slugInput = String(body.slug || "").trim();
    const origin = String(body.origin || "").trim();

    if (!surname) {
      return NextResponse.json(
        { ok: false, error: "Family / Clan surname is required." },
        { status: 400 }
      );
    }
    if (!ownerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
      return NextResponse.json(
        {
          ok: false,
          error: "A valid owner email address is required to associate this clan.",
        },
        { status: 400 }
      );
    }
    if (passcode.length < 4) {
      return NextResponse.json(
        {
          ok: false,
          error: "Clan passcode must be at least 4 characters long.",
        },
        { status: 400 }
      );
    }

    const created = await createClanSpace({
      slug: slugInput || surname,
      surname,
      origin,
      ownerEmail,
      passcode,
      patriarchFirstName: String(body.patriarchFirstName || "").trim(),
      patriarchMiddleName: String(body.patriarchMiddleName || "").trim(),
      patriarchLastName: String(body.patriarchLastName || "").trim(),
      matriarchFirstName: String(body.matriarchFirstName || "").trim(),
      matriarchMiddleName: String(body.matriarchMiddleName || "").trim(),
      matriarchLastName: String(body.matriarchLastName || "").trim(),
    });

    const verifyCheck = await verifySubmittedClanPasscode(
      created.clan.slug,
      passcode
    );

    const res = NextResponse.json({
      ok: true,
      clan: {
        ...created.clan,
        sharePath: `/c/${created.clan.slug}`,
      },
      config: created.config,
    });

    // Switch active clan cookie
    res.cookies.set(ACTIVE_CLAN_COOKIE, created.clan.slug, {
      httpOnly: false,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 90,
    });

    // Immediately unlock edits for the creator on this device
    if (verifyCheck.ok && verifyCheck.unlockToken) {
      res.cookies.set(
        getClanPasscodeCookieName(created.clan.slug),
        verifyCheck.unlockToken,
        {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        }
      );
    }

    revalidateAll();
    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not create clan.",
      },
      { status: 400 }
    );
  }
}

/**
 * PUT /api/clans
 * Switches the active clan (`{ action: "switch", slug }`).
 */
export async function PUT(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const body = await req.json();
    const targetSlug = normalizeClanSlug(String(body.slug || "default"));

    if (targetSlug !== "default") {
      const sec = await getClanSecurityRecord(targetSlug);
      if (!sec.exists) {
        return NextResponse.json(
          {
            ok: false,
            error: `No clan found with link code '${targetSlug}'. Check the code or search by owner email.`,
          },
          { status: 404 }
        );
      }
    }

    const res = NextResponse.json({
      ok: true,
      slug: targetSlug,
      activeClan: targetSlug,
      sharePath: targetSlug === "default" ? "/" : `/c/${targetSlug}`,
    });

    // The clan is chosen by the address (/c/<slug>), not by a cookie: the
    // middleware deletes the legacy cookie on every request, so setting it here
    // did nothing. Clear any old one and let the client navigate to sharePath.
    res.cookies.delete(ACTIVE_CLAN_COOKIE);

    revalidateAll();
    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Could not switch clan.",
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/clans
 * Self-service passcode update by verifying registered `ownerEmail` + `currentPasscode` -> `newPasscode`.
 */
export async function PATCH(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const body = await req.json();
    const activeSlug = normalizeClanSlug(
      body.slug || resolved
    );

    if (activeSlug === "default") {
      return NextResponse.json(
        {
          ok: false,
          error:
            "The Primary Clan passcode is managed exclusively via the FAMILY_PASSCODE environment variable.",
        },
        { status: 403 }
      );
    }

    const ownerEmail = String(body.ownerEmail || "").trim().toLowerCase();
    const currentPasscode = String(body.currentPasscode || "").trim();
    const newPasscode = String(body.newPasscode || "").trim();

    if (!ownerEmail) {
      return NextResponse.json(
        { ok: false, error: "Please enter the clan owner's email address." },
        { status: 400 }
      );
    }
    if (!currentPasscode) {
      return NextResponse.json(
        { ok: false, error: "Please enter the current passcode." },
        { status: 400 }
      );
    }
    if (newPasscode.length < 4) {
      return NextResponse.json(
        {
          ok: false,
          error: "New passcode must be at least 4 characters long.",
        },
        { status: 400 }
      );
    }

    const check = await verifySubmittedClanPasscode(
      activeSlug,
      currentPasscode
    );
    if (!check.ok) {
      return NextResponse.json(
        { ok: false, error: "Current passcode is incorrect." },
        { status: 401 }
      );
    }

    await updateClanOwnerPasscode({
      clanSlug: activeSlug,
      ownerEmail,
      newPasscode,
    });

    const nextExpected = await getClanExpectedVerifier(activeSlug);
    const nextUnlock = await verifySubmittedClanPasscode(
      activeSlug,
      newPasscode
    );

    const res = NextResponse.json({
      ok: true,
      clanSlug: activeSlug,
      enabled: nextExpected.enabled,
    });

    if (nextUnlock.ok && nextUnlock.unlockToken) {
      res.cookies.set(
        getClanPasscodeCookieName(activeSlug),
        nextUnlock.unlockToken,
        {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        }
      );
    }

    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Could not update passcode.",
      },
      { status: 400 }
    );
  }
}
