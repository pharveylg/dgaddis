import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  CLAN_HEADER,
  clanSlugFromRequest,
  homeSpaceReadOnlyResponse,
  isHomeSpaceRequest,
} from "@/lib/clan-routing";
import {
  ACTIVE_CLAN_COOKIE,
  getClanSecurityRecord,
  upgradeClanPasscodeHash,
} from "@/lib/db";
import { needsRehash, verifyClanPasscodeHash } from "@/lib/passcode-hash";
import { normalizeClanSlug } from "@/lib/family";
import {
  ipFromHeaders,
  passcodeThrottle,
  recordPasscodeFailure,
} from "@/lib/rate-limit";

export const PASSCODE_COOKIE_NAME = "clanroots_family_unlock";

/** How long an unlock cookie is honoured. Enforced server-side, not just by the browser. */
export const UNLOCK_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// Convenience passcode for LOCAL DEVELOPMENT ONLY. Never honoured in production.
const DEV_FAMILY_PASSCODE = "dev-passcode";

/**
 * The passcode for the primary/"default" slot.
 *
 *  - FAMILY_PASSCODE set       → that value (an explicit empty string means "open", dev use)
 *  - unset, not production     → the dev convenience passcode
 *  - unset, production         → `null`: locked. There is no built-in production passcode.
 */
export function getExpectedDefaultPasscode(): string | null {
  const envVal = process.env.FAMILY_PASSCODE;
  if (envVal !== undefined) return envVal.trim();
  if (process.env.NODE_ENV === "production") return null;
  return DEV_FAMILY_PASSCODE;
}

/** Secret used to sign unlock cookies. Required in production; no public fallback. */
function getSigningSecret(): string {
  const secret = process.env.PASSCODE_SIGNING_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "PASSCODE_SIGNING_SECRET is not set. Set it (a long random string) in the deployment environment."
    );
  }
  return "clanroots-dev-only-signing-secret";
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

function signUnlock(slug: string, secretVerifier: string, exp: number): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`unlocked:${slug}:${secretVerifier}:${exp}`)
    .digest("hex");
}

/** `<expiryMs>.<hmac>` — expires on its own, and dies if the clan's passcode changes. */
export function computeClanUnlockToken(
  clanSlug: string,
  secretVerifier: string
): string {
  const slug = normalizeClanSlug(clanSlug);
  const exp = Date.now() + UNLOCK_TTL_MS;
  return `${exp}.${signUnlock(slug, secretVerifier, exp)}`;
}

function isValidUnlockToken(
  clanSlug: string,
  secretVerifier: string,
  token: string
): boolean {
  if (!token || !secretVerifier) return false;
  const dot = token.indexOf(".");
  if (dot < 1) return false;
  const exp = Number(token.slice(0, dot));
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  try {
    const expected = signUnlock(normalizeClanSlug(clanSlug), secretVerifier, exp);
    return timingSafeMatch(token.slice(dot + 1), expected);
  } catch {
    return false; // signing secret missing in production → nobody is unlocked
  }
}

/**
 * Resolves the secret verifier string for a given clan:
 * - If the clan has a custom `passcodeHash` stored in DB, uses that hash.
 * - For the primary/default slot, uses FAMILY_PASSCODE (see getExpectedDefaultPasscode).
 */
export async function getClanExpectedVerifier(clanSlug: string): Promise<{
  enabled: boolean;
  verifier: string;
  usesCustomHash: boolean;
}> {
  const sec = await getClanSecurityRecord(clanSlug);
  if (sec.isDefault) {
    const defPw = getExpectedDefaultPasscode();
    if (defPw === null) {
      // production with no FAMILY_PASSCODE: locked, not open
      return { enabled: true, verifier: "", usesCustomHash: false };
    }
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

async function currentClientIp(): Promise<string> {
  try {
    return ipFromHeaders(await headers());
  } catch {
    return "unknown"; // no request scope (scripts)
  }
}

/**
 * Check a submitted passcode. Every caller — sign-in, clan switching, restore
 * points, the admin endpoint — goes through here, so failed attempts are
 * throttled in one place (per IP and clan, and per clan overall).
 */
export async function verifySubmittedClanPasscode(
  clanSlug: string,
  submittedPasscode: string
): Promise<{ ok: boolean; unlockToken: string; locked?: boolean }> {
  if (!submittedPasscode.trim()) return { ok: false, unlockToken: "" };

  const slug = normalizeClanSlug(clanSlug);
  const ip = await currentClientIp();
  if (await passcodeThrottle(ip, slug)) {
    return { ok: false, unlockToken: "", locked: true };
  }

  const result = await checkPasscode(clanSlug, submittedPasscode);
  if (!result.ok) await recordPasscodeFailure(ip, slug);
  return result;
}

async function checkPasscode(
  clanSlug: string,
  submittedPasscode: string
): Promise<{ ok: boolean; unlockToken: string }> {
  const trimmed = submittedPasscode.trim();
  if (!trimmed) return { ok: false, unlockToken: "" };

  const expected = await getClanExpectedVerifier(clanSlug);
  if (!expected.enabled) {
    return { ok: true, unlockToken: "" };
  }

  // ── no master key across clans ───────────────────────────────────────────
  //
  // There used to be a "Master admin override": FAMILY_PASSCODE was accepted by
  // EVERY clan, which let one family's passcode into another's site. The home space is
  // the single exception, and only because it is public sample data that nobody
  // may write to anyway.
  const isHomeSpace = normalizeClanSlug(clanSlug) === "default";
  const masterPw = getExpectedDefaultPasscode();
  const matchesMaster =
    isHomeSpace &&
    masterPw !== null &&
    masterPw.length > 0 &&
    timingSafeMatch(trimmed, masterPw);

  if (expected.usesCustomHash) {
    const matchesClan =
      expected.verifier.length > 0 &&
      verifyClanPasscodeHash(trimmed, expected.verifier);
    if (!matchesClan && !matchesMaster) {
      return { ok: false, unlockToken: "" };
    }
    // Legacy unsalted hash that just verified: upgrade it to salted scrypt.
    // The unlock token is bound to the stored hash, so sign it with the new one.
    // Best-effort — a failed upgrade must never block a correct passcode.
    let verifier = expected.verifier;
    if (matchesClan && needsRehash(verifier)) {
      try {
        const upgraded = await upgradeClanPasscodeHash(clanSlug, trimmed, verifier);
        if (upgraded) verifier = upgraded;
      } catch {
        // keep the legacy hash; it will be retried on the next sign-in
      }
    }
    return {
      ok: true,
      unlockToken: computeClanUnlockToken(clanSlug, verifier),
    };
  }

  if (!expected.verifier || !timingSafeMatch(trimmed, expected.verifier)) {
    return { ok: false, unlockToken: "" };
  }

  return {
    ok: true,
    unlockToken: computeClanUnlockToken(clanSlug, expected.verifier),
  };
}

/**
 * Throttled passcode check for request handlers: returns a 429 `denied` response
 * when the caller is locked out, records a failure when the passcode is wrong.
 */
export async function verifyPasscodeForRequest(
  _req: NextRequest,
  clanSlug: string,
  submitted: string
): Promise<{
  ok: boolean;
  unlockToken: string;
  denied: NextResponse | null;
}> {
  const slug = normalizeClanSlug(clanSlug);
  const check = await verifySubmittedClanPasscode(slug, submitted);
  if (check.locked) {
    return {
      ok: false,
      unlockToken: "",
      denied: NextResponse.json(
        {
          ok: false,
          code: "TOO_MANY_ATTEMPTS",
          error:
            "Too many incorrect passcode attempts. Please wait 15 minutes and try again.",
        },
        { status: 429, headers: { "Retry-After": "900" } }
      ),
    };
  }
  return { ok: check.ok, unlockToken: check.unlockToken, denied: null };
}

export async function isSessionUnlocked(explicitClanSlug?: string): Promise<boolean> {
  const store = await cookies();
  let resolved = explicitClanSlug;
  if (resolved === undefined) {
    // The middleware stamps the clan on the request. Fall back to the cookie
    // only when there is no request scope at all.
    try {
      resolved = (await headers()).get(CLAN_HEADER) ?? undefined;
    } catch {
      resolved = undefined;
    }
    if (resolved === undefined) {
      resolved = store.get(ACTIVE_CLAN_COOKIE)?.value;
    }
  }
  const slug = normalizeClanSlug(resolved);
  const expected = await getClanExpectedVerifier(slug);
  if (!expected.enabled) return true;
  if (!expected.verifier) return false;

  const cookieVal = store.get(getClanPasscodeCookieName(slug))?.value || "";
  return isValidUnlockToken(slug, expected.verifier, cookieVal);
}

/**
 * Is this API request unlocked for its clan, by signed cookie or by an
 * `x-family-passcode` header? Used to gate private reads as well as writes.
 * Header attempts are throttled; a locked-out caller gets `denied`.
 */
export async function requestUnlockState(
  req: NextRequest,
  slugInput?: string
): Promise<{ unlocked: boolean; denied: NextResponse | null; slug: string }> {
  const slug = normalizeClanSlug(slugInput ?? clanSlugFromRequest(req));
  const expected = await getClanExpectedVerifier(slug);
  if (!expected.enabled) return { unlocked: true, denied: null, slug };

  const headerCode = req.headers.get("x-family-passcode");
  if (headerCode) {
    const check = await verifyPasscodeForRequest(req, slug, headerCode);
    if (check.denied) return { unlocked: false, denied: check.denied, slug };
    if (check.ok) return { unlocked: true, denied: null, slug };
  }

  const cookieVal = req.cookies.get(getClanPasscodeCookieName(slug))?.value || "";
  const unlocked = isValidUnlockToken(slug, expected.verifier, cookieVal);
  return { unlocked, denied: null, slug };
}

/**
 * Verifies that an incoming mutating API request is authorized for its active clan either via:
 * 1. The signed HTTP-only clan unlock cookie, OR
 * 2. An explicit `x-family-passcode` header.
 *
 * Returns `null` if authorized, or a `401` (or `429`) `NextResponse` if not.
 */
export async function requireWritePasscode(
  req: NextRequest
): Promise<NextResponse | null> {
  // The home space is refused BEFORE any credential is examined, so the sample
  // data never answers "wrong passcode" to a correct FAMILY_PASSCODE.
  if (isHomeSpaceRequest(req)) return homeSpaceReadOnlyResponse();

  const state = await requestUnlockState(req);
  if (state.denied) return state.denied;
  if (state.unlocked) return null;

  return NextResponse.json(
    {
      ok: false,
      code: "PASSCODE_REQUIRED",
      clanSlug: state.slug,
      error:
        "Clan passcode required to edit profiles, upload photos, or register.",
    },
    { status: 401 }
  );
}

/** Like requireWritePasscode, for private READS. The home space's data is public sample data, so it passes. */
export async function requireReadPasscode(
  req: NextRequest
): Promise<NextResponse | null> {
  if (isHomeSpaceRequest(req)) return null;

  const state = await requestUnlockState(req);
  if (state.denied) return state.denied;
  if (state.unlocked) return null;

  return NextResponse.json(
    {
      ok: false,
      code: "PASSCODE_REQUIRED",
      clanSlug: state.slug,
      error: "This information is shown to the family, not to the public.",
    },
    { status: 401 }
  );
}
