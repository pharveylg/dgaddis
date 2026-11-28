import { NextRequest, NextResponse } from "next/server";
import {
  computePasscodeToken,
  getExpectedPasscode,
  isPasscodeEnabled,
  isSessionUnlocked,
  PASSCODE_COOKIE_NAME,
  timingSafeMatch,
} from "@/lib/passcode";

export const dynamic = "force-dynamic";

export async function GET() {
  const enabled = isPasscodeEnabled();
  const unlocked = await isSessionUnlocked();
  return NextResponse.json({
    ok: true,
    enabled,
    unlocked,
  });
}

export async function POST(req: NextRequest) {
  try {
    if (!isPasscodeEnabled()) {
      return NextResponse.json({ ok: true, enabled: false, unlocked: true });
    }

    const body = await req.json();
    const submitted = String(body.passcode || "").trim();
    if (!submitted) {
      return NextResponse.json(
        { ok: false, error: "Please enter the family passcode." },
        { status: 400 }
      );
    }

    const expected = getExpectedPasscode();
    if (!timingSafeMatch(submitted, expected)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Incorrect family passcode. Ask your clan coordinator or branch elder for the code.",
        },
        { status: 401 }
      );
    }

    const token = computePasscodeToken(expected);
    const res = NextResponse.json({
      ok: true,
      enabled: true,
      unlocked: true,
    });

    res.cookies.set(PASSCODE_COOKIE_NAME, token, {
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

export async function DELETE() {
  const res = NextResponse.json({
    ok: true,
    enabled: isPasscodeEnabled(),
    unlocked: !isPasscodeEnabled(),
  });
  res.cookies.delete(PASSCODE_COOKIE_NAME);
  return res;
}
