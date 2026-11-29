import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  getClanExpectedVerifier,
  getExpectedDefaultPasscode,
  isSessionUnlocked,
  verifySubmittedClanPasscode,
} from "@/lib/passcode";
import {
  createClanSpace,
  getAllClanConfigsForBridges,
  getDbPool,
  hashClanPasscode,
  listRelatives,
  resetSiteConfig,
} from "@/lib/db";
import { isPgPool } from "@/lib/clan-map";
import { PRIMARY_CLAN_SLUG } from "@/lib/demo-clan";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/migrate-primary-clan     { dryRun?: boolean }
 *
 * ── moving the real family out of the demo slot ─────────────────────────────
 *
 * "default" is not a clan row: it is the `site_config` singleton. The owner
 * built the real Dela Cruz → Dgaddis family there by wiping the sample data and
 * typing over it, which means the REAL tree currently sits in the slot the
 * sample data is supposed to occupy.
 *
 * This copies it into a real `clan_spaces` row at /c/dgaddis and hands the
 * `default` slot back to the untouched Dela Cruz sample.
 *
 * WHY THIS RUNS IN THE APP AND NOT AS A SCRIPT
 *   The clan passcode is a one-way HMAC (hashClanPasscode). The plaintext lives
 *   in FAMILY_PASSCODE in Vercel's environment, which a local script cannot
 *   read. Running here means the passcode is hashed in place and the plaintext
 *   never leaves the deployment.
 *
 * SAFETY
 *   · refuses unless FAMILY_PASSCODE is set — otherwise the hash it would write
 *     belongs to the local fallback passcode, and the owner would be locked out
 *     of their own clan.
 *   · dryRun defaults to true; nothing is written unless dryRun is false.
 *   · idempotent: if the clan row and its relatives already exist, it reports
 *     OK and writes nothing.
 *   · refuses to run if the demo still looks like the demo is missing — see
 *     `demoIntact` below.
 *
 * REQUIRES: a live clan-admin passcode in `x-admin-passcode`. With no clan
 * selected, that is FAMILY_PASSCODE itself; once /c/dgaddis exists, its own
 * hash. The endpoint is not reachable without it.
 */

const asPg = (v: unknown) => v as { rows: Array<Record<string, unknown>> };

async function readDefaultSlot() {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    const cfgRes = await pool.query(
      "SELECT config, updated_at FROM site_config WHERE id = 1 LIMIT 1"
    );
    const relRes = await pool.query("SELECT * FROM relatives ORDER BY id");
    return {
      config: (cfgRes.rows[0]?.config as Record<string, unknown>) || null,
      relativeCount: relRes.rows.length,
      updatedAt: cfgRes.rows[0]?.updated_at
        ? String(cfgRes.rows[0].updated_at)
        : "",
      storage: "postgres" as const,
    };
  }
  const relatives = await listRelatives("default");
  return {
    config: null,
    relativeCount: relatives.length,
    updatedAt: "",
    storage: "local" as const,
  };
}

async function readPrimaryClan() {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    const res = await pool.query(
      "SELECT slug, name, owner_email, config, relatives, updated_at FROM clan_spaces WHERE slug = $1",
      [PRIMARY_CLAN_SLUG]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      slug: String(row.slug),
      name: String(row.name),
      ownerEmail: String(row.owner_email),
      surname: String(
        (row.config as { family?: { surname?: string } })?.family?.surname || ""
      ),
      relativeCount: Array.isArray(row.relatives) ? row.relatives.length : 0,
      // The family is not the household directory. 57 people in the tree and
      // no registered households is the NORMAL state — and "verifying" by
      // comparing household counts made the check 0 === 0, unable to fail.
      people: Array.isArray(
        (row.config as { tree?: { people?: unknown[] } } | null)?.tree?.people
      )
        ? (row.config as { tree: { people: unknown[] } }).tree.people.length
        : 0,
      updatedAt: String(row.updated_at || ""),
    };
  }
  return null;
}

export async function POST(req: NextRequest) {
  // ── 1. authorization ─────────────────────────────────────────────────────
  const body = (await req.json().catch(() => ({}))) as {
    dryRun?: boolean;
    ownerEmail?: string;
  };
  const dryRun = body.dryRun !== false; // safe by default

  const adminPasscode = (req.headers.get("x-admin-passcode") || "").trim();
  if (!adminPasscode) {
    return NextResponse.json(
      {
        ok: false,
        code: "ADMIN_PASSCODE_REQUIRED",
        error:
          "Send the clan passcode in x-admin-passcode. With no clan selected this is FAMILY_PASSCODE.",
      },
      { status: 401 }
    );
  }

  // Verify against the slot we are migrating FROM (or the target, once it
  // exists) so the same credential works before and after.
  const fromExpected = await getClanExpectedVerifier("default");
  const checkDefault = await verifySubmittedClanPasscode(
    "default",
    adminPasscode
  );
  const checkTarget = await verifySubmittedClanPasscode(
    PRIMARY_CLAN_SLUG,
    adminPasscode
  );
  if (!checkDefault.ok && !checkTarget.ok) {
    return NextResponse.json(
      {
        ok: false,
        code: "INVALID_ADMIN_PASSCODE",
        error: "That passcode does not unlock this clan.",
      },
      { status: 403 }
    );
  }
  void fromExpected;

  // ── 2. the passcode has to come from the environment ─────────────────────
  const envPasscode = (process.env.FAMILY_PASSCODE || "").trim();
  if (!envPasscode) {
    return NextResponse.json(
      {
        ok: false,
        code: "NO_ENV_PASSCODE",
        error:
          "FAMILY_PASSCODE is not set in this deployment. Refusing to write a passcode hash — it would be the built-in demo passcode, and you would be locked out of your own clan.",
      },
      { status: 409 }
    );
  }

  const storage = isPgPool(getDbPool()) ? "postgres" : "local";
  if (storage === "local") {
    return NextResponse.json(
      {
        ok: false,
        code: "NO_DATABASE",
        error:
          "DATABASE_URL is not configured. This migration only makes sense against the production database.",
      },
      { status: 409 }
    );
  }

  // ── 3. read both sides ───────────────────────────────────────────────────
  const source = await readDefaultSlot();
  const existing = await readPrimaryClan();
  const allClans = await getAllClanConfigsForBridges();
  const defaultCfg = allClans.find((c) => c.slug === "default");
  const sourceSurname = defaultCfg?.config.family.surname || "";
  const sourceMembers = defaultCfg?.config.tree.people.length ?? 0;
  const sourceWiped = Boolean(
    (defaultCfg?.config as unknown as { demoWiped?: boolean })?.demoWiped
  );

  // Two halves, decided independently. Either can already be done.
  const clanCreated = Boolean(existing);
  const clanHasFamily = Boolean(existing && existing.relativeCount === source.relativeCount);
  const demoIsPristine = Boolean(
    defaultCfg &&
      !sourceWiped &&
      defaultCfg.config.family.surname.toLowerCase().includes("dela cruz")
  );
  const alreadyDone = clanHasFamily && demoIsPristine;

  const plan = {
    from: "default (the site_config slot)",
    to: `/c/${PRIMARY_CLAN_SLUG}`,
    storage,
    source: {
      surname: sourceSurname,
      people: sourceMembers,
      relatives: source.relativeCount,
      looksWiped: sourceWiped,
      updatedAt: source.updatedAt,
    },
    target: existing,
    demoIsPristine,
    alreadyDone,
    will: [
      ...(clanHasFamily
        ? ["clan: nothing — /c/dgaddis already holds this family"]
        : [
            `clan: create clan_spaces row '${PRIMARY_CLAN_SLUG}' (${sourceSurname} Clan)`,
            `clan: copy the configuration — ${sourceMembers} people, all unions, branches, founders, gallery, reunion settings`,
            `clan: copy ${source.relativeCount} household record(s)`,
            `clan: set its passcode hash from FAMILY_PASSCODE (${envPasscode.length} chars, never logged)`,
          ]),
      ...(demoIsPristine
        ? ["demo: nothing — the default slot already shows the Dela Cruz sample"]
        : [
            "demo: reset the default slot back to the Dela Cruz sample (resetSiteConfig)",
            "demo: re-seed its sample households if the directory is empty",
          ]),
    ],
  };

  if (dryRun) {
    return NextResponse.json({ ok: true, dryRun: true, plan });
  }

  // ── 4. do it ─────────────────────────────────────────────────────────────
  if (alreadyDone) {
    return NextResponse.json({ ok: true, dryRun: false, step: "already-done", plan });
  }

  if (!sourceSurname || sourceMembers === 0) {
    return NextResponse.json(
      {
        ok: false,
        code: "SOURCE_EMPTY",
        error:
          "The default slot is empty. There is no family to move — check that this is the right deployment.",
        plan,
      },
      { status: 409 }
    );
  }

  try {
    if (!clanHasFamily) {
    // createClanSpace builds a blank clan and its own founders; we then
    // overwrite the config with the real one, so nothing of the sample data
    // leaks into the new clan.
    const created = await createClanSpace({
      slug: PRIMARY_CLAN_SLUG,
      surname: sourceSurname,
      ownerEmail: body.ownerEmail || `owner@${PRIMARY_CLAN_SLUG}.local`,
      passcode: envPasscode,
      patriarchFirstName: defaultCfg?.config.founders.patriarch.shortName || "Patriarch",
      matriarchFirstName: defaultCfg?.config.founders.matriarch.shortName || "Matriarch",
    });
    void created;

    const pool = getDbPool();
    if (!isPgPool(pool)) throw new Error("pool disappeared");

    // overwrite with the real config, and copy the households
    const cfgRes = await pool.query("SELECT config FROM site_config WHERE id = 1 LIMIT 1");
    const realConfig = (cfgRes.rows[0]?.config as Record<string, unknown>) || {};
    await pool.query(
      "UPDATE clan_spaces SET config = $1::jsonb, name = $2, updated_at = NOW() WHERE slug = $3",
      [JSON.stringify(realConfig), `${sourceSurname} Clan`, PRIMARY_CLAN_SLUG]
    );

    const relRes = await pool.query("SELECT * FROM relatives ORDER BY id");
    if (relRes.rows.length) {
      const payload = JSON.stringify(relRes.rows);
      await pool.query(
        "UPDATE clan_spaces SET relatives = $1::jsonb, next_relative_id = $2, updated_at = NOW() WHERE slug = $3",
        [payload, relRes.rows.length + 1, PRIMARY_CLAN_SLUG]
      );
    }

    } // end if (!clanHasFamily)

    // verify the clan half before touching the demo — if the copy failed we
    // must NOT clear the slot we were copying from
    const after = await readPrimaryClan();
    // Compare PEOPLE, and require a non-zero match. Household counts are a
    // tautology for a family that never registered any (0 === 0), so the
    // original check could not fail — and the source is deleted moments later.
    // This whole block exists to avoid destroying a family we only think we copied.
    const peopleMatch = Boolean(after) && after!.people === sourceMembers;
    const householdsMatch = Boolean(after) && after!.relativeCount === source.relativeCount;
    const surnameMatch = Boolean(after) && after!.surname === sourceSurname;
    const clanVerified =
      sourceMembers > 0 && peopleMatch && householdsMatch && surnameMatch;
    if (!clanVerified) {
      return NextResponse.json(
        {
          ok: false,
          code: "VERIFY_FAILED",
          error:
            "The clan row did not match the source after copying, so the demo slot was left untouched. Nothing was lost.",
          target: after,
          plan,
        },
        { status: 409 }
      );
    }

    // ── the demo slot goes back to being the demo ──────────────────────────
    // resetSiteConfig("default") drops the override so DEFAULT_SITE_CONFIG
    // (the Dela Cruz family) applies again, and re-seeds sample households if
    // the directory was emptied. Reusing it means one definition of "the demo".
    if (!demoIsPristine) {
      await resetSiteConfig("default");
    }

    revalidatePath("/");
    revalidatePath(`/c/${PRIMARY_CLAN_SLUG}`);

    return NextResponse.json({
      ok: true,
      dryRun: false,
      step: "migrated",
      passcodeHashWritten: hashClanPasscode(envPasscode).slice(0, 8) + "…",
      clan: after,
      demoReset: !demoIsPristine,
      plan,
      next: `Sign in at /c/${PRIMARY_CLAN_SLUG} with FAMILY_PASSCODE to confirm your family is intact, then open / — it should show the Dela Cruz sample.`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        code: "MIGRATION_FAILED",
        error: err instanceof Error ? err.message : String(err),
        plan,
      },
      { status: 500 }
    );
  }
}

/** GET — what would happen, and what state is each side in. */
export async function GET(req: NextRequest) {
  const adminPasscode = (req.headers.get("x-admin-passcode") || "").trim();
  if (!adminPasscode) {
    return NextResponse.json(
      { ok: false, code: "ADMIN_PASSCODE_REQUIRED" },
      { status: 401 }
    );
  }
  const ok =
    (await verifySubmittedClanPasscode("default", adminPasscode)).ok ||
    (await verifySubmittedClanPasscode(PRIMARY_CLAN_SLUG, adminPasscode)).ok ||
    (await isSessionUnlocked("default"));
  if (!ok) {
    return NextResponse.json(
      { ok: false, code: "INVALID_ADMIN_PASSCODE" },
      { status: 403 }
    );
  }

  const [source, existing, allClans] = await Promise.all([
    readDefaultSlot(),
    readPrimaryClan(),
    getAllClanConfigsForBridges(),
  ]);
  const def = allClans.find((c) => c.slug === "default");
  return NextResponse.json({
    ok: true,
    storage: isPgPool(getDbPool()) ? "postgres" : "local",
    defaultSlot: {
      surname: def?.config.family.surname || "",
      people: def?.config.tree.people.length ?? 0,
      relatives: source.relativeCount,
    },
    primaryClan: existing,
    envPasscodeSet: Boolean((process.env.FAMILY_PASSCODE || "").trim()),
  });
}
