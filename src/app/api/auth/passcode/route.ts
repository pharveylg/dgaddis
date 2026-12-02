import { NextRequest, NextResponse } from "next/server";
import { normalizeClanSlug } from "@/lib/family";
import {
  getClanExpectedVerifier,
  getClanPasscodeCookieName,
  isSessionUnlocked,
  verifyPasscodeForRequest,
} from "@/lib/passcode";
import { clanSlugFromRequest } from "@/lib/clan-routing";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const activeSlug = normalizeClanSlug(
    resolved
  );
  const expected = await getClanExpectedVerifier(activeSlug);
  const unlocked = await isSessionUnlocked(activeSlug);
  return NextResponse.json({
    ok: true,
    clanSlug: activeSlug,
    enabled: expected.enabled,
    unlocked,
  });
}

export async function POST(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  try {
    const activeSlug = normalizeClanSlug(
      resolved
    );
    const expected = await getClanExpectedVerifier(activeSlug);
    if (!expected.enabled) {
      return NextResponse.json({
        ok: true,
        clanSlug: activeSlug,
        enabled: false,
        unlocked: true,
      });
    }

    const body = await req.json();
    const submitted = String(body.passcode || "").trim();
    if (!submitted) {
      return NextResponse.json(
        { ok: false, error: "Please enter the clan passcode." },
        { status: 400 }
      );
    }

    const check = await verifyPasscodeForRequest(req, activeSlug, submitted);
    if (check.denied) return check.denied;
    if (!check.ok) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Incorrect clan passcode. Ask your clan creator or coordinator for this clan's passcode.",
        },
        { status: 401 }
      );
    }

    const cookieName = getClanPasscodeCookieName(activeSlug);
    const res = NextResponse.json({
      ok: true,
      clanSlug: activeSlug,
      enabled: true,
      unlocked: true,
    });

    res.cookies.set(cookieName, check.unlockToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });

    return res;
  } catch (err: unknown) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Failed to verify passcode.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const resolved = normalizeClanSlug(clanSlugFromRequest(req));

  const activeSlug = normalizeClanSlug(
    resolved
  );
  const expected = await getClanExpectedVerifier(activeSlug);
  const cookieName = getClanPasscodeCookieName(activeSlug);
  const res = NextResponse.json({
    ok: true,
    clanSlug: activeSlug,
    enabled: expected.enabled,
    unlocked: !expected.enabled,
  });
  res.cookies.delete(cookieName);
  return res;
}
