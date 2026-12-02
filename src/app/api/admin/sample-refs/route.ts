import { NextRequest, NextResponse } from "next/server";
import { getDbPool } from "@/lib/db";
import { getExpectedDefaultPasscode, timingSafeMatch } from "@/lib/passcode";

export const dynamic = "force-dynamic";

/**
 * One-off, READ-ONLY check: which stored records still point at the removed
 * built-in sample photos (/images/sample_00N.jpg)?
 *
 * Operator only: POST with the FAMILY_PASSCODE in the JSON body. Returns clan
 * slugs and counts, never record contents. Delete this route once the check
 * has been run.
 */
export async function POST(req: NextRequest) {
  const expected = getExpectedDefaultPasscode();
  let submitted = "";
  try {
    const body = await req.json();
    if (body && typeof body.passcode === "string") submitted = body.passcode.trim();
  } catch {
    // no body
  }
  if (!expected || !submitted || !timingSafeMatch(submitted, expected)) {
    return NextResponse.json({ ok: false, error: "Operator passcode required." }, { status: 401 });
  }

  const pool = getDbPool();
  if (!pool) {
    return NextResponse.json({
      ok: true,
      storage: "local-file",
      note: "No DATABASE_URL: nothing to check in a database.",
    });
  }

  const like = "%/images/sample_0%";
  try {
    const clans = await pool.query(
      `SELECT slug,
              (config::text LIKE $1) AS in_config,
              (relatives::text LIKE $1) AS in_households
         FROM clan_spaces
        WHERE config::text LIKE $1 OR relatives::text LIKE $1
        ORDER BY slug`,
      [like]
    );
    const root = await pool.query(
      `SELECT COUNT(*)::int AS n FROM site_config WHERE config::text LIKE $1`,
      [like]
    );
    const rootRelatives = await pool.query(
      `SELECT COUNT(*)::int AS n FROM relatives WHERE avatar_url LIKE $1`,
      [like]
    );
    const total = await pool.query(`SELECT COUNT(*)::int AS n FROM clan_spaces`);

    return NextResponse.json({
      ok: true,
      storage: "postgres",
      clansChecked: total.rows[0]?.n ?? 0,
      clansReferencingSamples: clans.rows.map((r) => ({
        slug: String(r.slug),
        inConfig: Boolean(r.in_config),
        inHouseholds: Boolean(r.in_households),
      })),
      rootConfigReferences: root.rows[0]?.n ?? 0,
      rootHouseholdReferences: rootRelatives.rows[0]?.n ?? 0,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Query failed." },
      { status: 500 }
    );
  }
}
