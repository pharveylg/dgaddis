import crypto from "crypto";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { demoReadOnlyResponse, isDemoRequest } from "@/lib/demo-clan";
import {
  ACTIVE_CLAN_COOKIE,
  getClanSecurityRecord,
  hashClanPasscode,
} from "@/lib/db";
import { normalizeClanSlug } from "@/lib/family";

export const PASSCODE_COOKIE_NAME = "clanroots_family_unlock";

// Default built-in passcode for the primary ("default") clan when FAMILY_PASSCODE is not overridden
const DEFAULT_FAMILY_PASSCODE = "delacruz1928";

export function getExpectedDefaultPasscode(): string {
  const envVal = process.env.FAMILY_PASSCODE;
  if (envVal !== undefined) {
    return envVal.trim();
  }
  return DEFAULT_FAMILY_PASSCODE;
}

export function getClanPasscodeCookieName(clanSlug: string): string {
  const slug = normalizeClanSlug(clanSlug);
  return slug === "default"
    ? PASSCODE_COOKIE_NAME
    : `clanroots_unlock_${slug}`;
}

export function timingSafeMatch(candidate: string, expected: string): boolean {
  const a = Buffer.from(candidate.trim(), "utf8");
  const b = Buffer.from(expected.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function computeClanUnlockToken(
  clanSlug: string,
  secretVerifier: string
): string {
  const secretSalt =
    process.env.PASSCODE_SIGNING_SECRET || "clanroots-family-hmac-v1";
  const slug = normalizeClanSlug(clanSlug);
  return crypto
    .createHmac("sha256", secretSalt)
    .update(`unlocked:${slug}:${secretVerifier}`)
    .digest("hex");
}

/**
 * Resolves the secret verifier string for a given clan:
 * - If the clan has a custom `passcodeHash` stored in DB (all newly created clans, or default clan if customized), uses that hash.
 * - Otherwise for `"default"`, uses `FAMILY_PASSCODE` / `delacruz1928`.
 */
export async function getClanExpectedVerifier(clanSlug: string): Promise<{
  enabled: boolean;
  verifier: string;
  usesCustomHash: boolean;
}> {
  const sec = await getClanSecurityRecord(clanSlug);
  if (sec.isDefault) {
    const defPw = getExpectedDefaultPasscode();
    return {
      enabled: defPw.length > 0,
      verifier: defPw,
      usesCustomHash: false,
    };
  }
  if (sec.passcodeHash) {
    return {
      enabled: true,
      verifier: sec.passcodeHash,
      usesCustomHash: true,
    };
  }
  return {
    enabled: true,
    verifier: "",
    usesCustomHash: true,
  };
}

export async function verifySubmittedClanPasscode(
  clanSlug: string,
  submittedPasscode: string
): Promise<{ ok: boolean; unlockToken: string }> {
  const trimmed = submittedPasscode.trim();
  if (!trimmed) return { ok: false, unlockToken: "" };

  const expected = await getClanExpectedVerifier(clanSlug);
  if (!expected.enabled) {
    return { ok: true, unlockToken: "" };
  }

  // Master admin override via FAMILY_PASSCODE always works if set
  const masterPw = getExpectedDefaultPasscode();
  const matchesMaster =
    masterPw.length > 0 && timingSafeMatch(trimmed, masterPw);

  if (expected.usesCustomHash) {
    const candidateHash = hashClanPasscode(trimmed);
    const matchesClan =
      expected.verifier.length > 0 &&
      timingSafeMatch(candidateHash, expected.verifier);
    if (!matchesClan && !matchesMaster) {
      return { ok: false, unlockToken: "" };
    }
    return {
      ok: true,
      unlockToken: computeClanUnlockToken(clanSlug, expected.verifier),
    };
  }

  if (!timingSafeMatch(trimmed, expected.verifier)) {
    return { ok: false, unlockToken: "" };
  }

  return {
    ok: true,
    unlockToken: computeClanUnlockToken(clanSlug, expected.verifier),
  };
}

export async function isSessionUnlocked(explicitClanSlug?: string): Promise<boolean> {
  const store = await cookies();
  const slug = normalizeClanSlug(
    explicitClanSlug ?? store.get(ACTIVE_CLAN_COOKIE)?.value
  );
  const expected = await getClanExpectedVerifier(slug);
  if (!expected.enabled) return true;
  if (!expected.verifier) return false;

  const expectedToken = computeClanUnlockToken(slug, expected.verifier);
  const cookieName = getClanPasscodeCookieName(slug);
  const cookieVal = store.get(cookieName)?.value || "";
  return Boolean(cookieVal) && timingSafeMatch(cookieVal, expectedToken);
}

/**
 * Verifies that an incoming mutating API request is authorized for its active clan either via:
 * 1. The signed HTTP-only clan unlock cookie, OR
 * 2. An explicit `x-family-passcode` header.
 *
 * Returns `null` if authorized, or a `401 NextResponse` if locked.
 */
export async function requireWritePasscode(
  req: NextRequest
): Promise<NextResponse | null> {
  // The demo clan is refused BEFORE any credential is examined. Checking the
  // passcode first would mean the sample data answers "wrong passcode" to a
  // correct FAMILY_PASSCODE, which reads as a bug rather than a rule — and it
  // would leave the demo writable to anyone who knew the shared passcode.
  if (isDemoRequest(req)) return demoReadOnlyResponse();

  const activeSlug = normalizeClanSlug(
    req.cookies.get(ACTIVE_CLAN_COOKIE)?.value
  );
  const expected = await getClanExpectedVerifier(activeSlug);
  if (!expected.enabled) return null;

  const headerCode = req.headers.get("x-family-passcode");
  if (headerCode) {
    const check = await verifySubmittedClanPasscode(activeSlug, headerCode);
    if (check.ok) return null;
  }

  const cookieName = getClanPasscodeCookieName(activeSlug);
  const cookieVal = req.cookies.get(cookieName)?.value || "";
  const expectedToken = computeClanUnlockToken(activeSlug, expected.verifier);
  if (cookieVal && expected.verifier && timingSafeMatch(cookieVal, expectedToken)) {
    return null;
  }

  return NextResponse.json(
    {
      ok: false,
      code: "PASSCODE_REQUIRED",
      clanSlug: activeSlug,
      error:
        "Clan passcode required to edit profiles, upload photos, or register.",
    },
    { status: 401 }
  );
}
