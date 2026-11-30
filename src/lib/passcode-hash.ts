import crypto from "crypto";

/**
 * Clan passcode storage.
 *
 * New hashes are scrypt with a random per-hash salt:  `scrypt$<salt>$<hash>`.
 * Hashes written before this change are a bare unsalted HMAC-SHA256 hex string;
 * they still verify (so no clan is locked out) but are never produced again.
 */

const SCRYPT_PREFIX = "scrypt$";
const KEYLEN = 32;
// N=2^14 is the Node default; stated explicitly so a Node upgrade can't weaken it.
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1 } as const;

/** Legacy HMAC salt — kept only so pre-existing stored hashes keep verifying. */
function legacySalt(): string {
  return process.env.PASSCODE_SIGNING_SECRET || "clanroots-clan-passcode-salt-v1";
}

function legacyHash(passcode: string): string {
  return crypto
    .createHmac("sha256", legacySalt())
    .update(`clan-pw:${passcode.trim()}`)
    .digest("hex");
}

export function hashClanPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16);
  const dk = crypto.scryptSync(passcode.trim(), salt, KEYLEN, SCRYPT_OPTS);
  return `${SCRYPT_PREFIX}${salt.toString("hex")}$${dk.toString("hex")}`;
}

function safeEqualHex(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && ab.length > 0 && crypto.timingSafeEqual(ab, bb);
}

/** Does `candidate` match a stored hash of either format? */
export function verifyClanPasscodeHash(
  candidate: string,
  stored: string
): boolean {
  const pw = candidate.trim();
  if (!pw || !stored) return false;

  if (stored.startsWith(SCRYPT_PREFIX)) {
    const [, saltHex, hashHex] = stored.split("$");
    if (!saltHex || !hashHex) return false;
    const dk = crypto.scryptSync(
      pw,
      Buffer.from(saltHex, "hex"),
      KEYLEN,
      SCRYPT_OPTS
    );
    return safeEqualHex(dk.toString("hex"), hashHex);
  }

  return safeEqualHex(legacyHash(pw), stored);
}

/** Is this stored hash in the legacy (unsalted HMAC) format? */
export function needsRehash(stored: string): boolean {
  return Boolean(stored) && !stored.startsWith(SCRYPT_PREFIX);
}
