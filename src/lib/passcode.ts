import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

export const PASSCODE_COOKIE_NAME = "clanroots_family_unlock";

// Default built-in passcode when FAMILY_PASSCODE is not overridden in environment variables
const DEFAULT_FAMILY_PASSCODE = "delacruz1928";

export function getExpectedPasscode(): string {
  const envVal = process.env.FAMILY_PASSCODE;
  if (envVal !== undefined) {
    return envVal.trim();
  }
  return DEFAULT_FAMILY_PASSCODE;
}

export function isPasscodeEnabled(): boolean {
  return getExpectedPasscode().length > 0;
}

export function computePasscodeToken(passcode: string): string {
  const secretSalt =
    process.env.PASSCODE_SIGNING_SECRET || "clanroots-family-hmac-v1";
  return crypto
    .createHmac("sha256", secretSalt)
    .update(`unlocked:${passcode}`)
    .digest("hex");
}

export function timingSafeMatch(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate.trim(), "utf8");
  const b = Buffer.from(expected.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function isSessionUnlocked(): Promise<boolean> {
  if (!isPasscodeEnabled()) return true;
  const expectedToken = computePasscodeToken(getExpectedPasscode());
  const store = await cookies();
  const cookieVal = store.get(PASSCODE_COOKIE_NAME)?.value || "";
  return timingSafeMatch(cookieVal, expectedToken);
}

/**
 * Verifies that an incoming mutating API request is authorized either via:
 * 1. The signed HTTP-only family unlock cookie, OR
 * 2. An explicit `x-family-passcode` header (handy for scripts/tests).
 *
 * Returns `null` if authorized, or a `401 NextResponse` if locked.
 */
export async function requireWritePasscode(
  req: NextRequest
): Promise<NextResponse | null> {
  if (!isPasscodeEnabled()) return null;

  const expectedPasscode = getExpectedPasscode();
  const headerCode = req.headers.get("x-family-passcode");
  if (headerCode && timingSafeMatch(headerCode, expectedPasscode)) {
    return null;
  }

  const expectedToken = computePasscodeToken(expectedPasscode);
  const cookieVal = req.cookies.get(PASSCODE_COOKIE_NAME)?.value || "";
  if (cookieVal && timingSafeMatch(cookieVal, expectedToken)) {
    return null;
  }

  return NextResponse.json(
    {
      ok: false,
      code: "PASSCODE_REQUIRED",
      error:
        "Family passcode required to edit profiles, upload photos, or register.",
    },
    { status: 401 }
  );
}
