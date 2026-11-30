import { NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";

/**
 * Failed-passcode throttling.
 *
 * Postgres-backed when DATABASE_URL is set (so the limit holds across
 * serverless instances); an in-memory map otherwise (local dev).
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_IP_AND_CLAN = 8;
const MAX_FAILS_PER_CLAN = 40;

const memory = new Map<string, number[]>();
let tableReady: Promise<void> | null = null;

export function ipFromHeaders(h: { get(name: string): string | null }): string {
  // On Vercel the platform sets x-forwarded-for; the first hop is the client.
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim() || "unknown";
  return h.get("x-real-ip") || "unknown";
}

async function ensureTable() {
  const pool = getDbPool();
  if (!pool) return null;
  tableReady ??= pool
    .query(
      `CREATE TABLE IF NOT EXISTS auth_failures (
         key TEXT NOT NULL,
         at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       );
       CREATE INDEX IF NOT EXISTS auth_failures_key_at ON auth_failures (key, at);`
    )
    .then(() => undefined)
    .catch((err) => {
      tableReady = null;
      throw err;
    });
  await tableReady;
  return pool;
}

async function countFails(key: string): Promise<number> {
  const pool = await ensureTable();
  if (pool) {
    const res = await pool.query(
      `SELECT COUNT(*)::int AS n FROM auth_failures
       WHERE key = $1 AND at > NOW() - ($2 || ' milliseconds')::interval`,
      [key, String(WINDOW_MS)]
    );
    return Number(res.rows[0]?.n || 0);
  }
  const cutoff = Date.now() - WINDOW_MS;
  const hits = (memory.get(key) || []).filter((t) => t > cutoff);
  memory.set(key, hits);
  return hits.length;
}

async function addFail(key: string) {
  const pool = await ensureTable();
  if (pool) {
    await pool.query("INSERT INTO auth_failures (key) VALUES ($1)", [key]);
    // opportunistic cleanup keeps the table tiny
    await pool.query(
      "DELETE FROM auth_failures WHERE at < NOW() - INTERVAL '1 day'"
    );
    return;
  }
  const hits = memory.get(key) || [];
  hits.push(Date.now());
  memory.set(key, hits);
}

const keys = (ip: string, slug: string) => ({
  perIp: `pw:${slug}:${ip}`,
  perClan: `pw:${slug}`,
});

/** True if this caller is currently locked out of passcode attempts. */
export async function passcodeThrottle(
  ip: string,
  slug: string
): Promise<NextResponse | null> {
  try {
    const k = keys(ip, slug);
    const [ipFails, clanFails] = await Promise.all([
      countFails(k.perIp),
      countFails(k.perClan),
    ]);
    if (
      ipFails >= MAX_FAILS_PER_IP_AND_CLAN ||
      clanFails >= MAX_FAILS_PER_CLAN
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "TOO_MANY_ATTEMPTS",
          error: "Too many incorrect passcode attempts. Please wait 15 minutes and try again.",
        },
        { status: 429, headers: { "Retry-After": String(WINDOW_MS / 1000) } }
      );
    }
  } catch {
    // If the limiter's store is down, fail open rather than lock families out;
    // the passcode itself is still required.
  }
  return null;
}

export async function recordPasscodeFailure(ip: string, slug: string) {
  try {
    const k = keys(ip, slug);
    await Promise.all([addFail(k.perIp), addFail(k.perClan)]);
  } catch {
    // see above
  }
}
