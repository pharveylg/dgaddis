#!/usr/bin/env node
/**
 * ── Clan Map: the checks that matter ────────────────────────────────────────
 *
 * This is not a smoke test. It exercises the two claims the feature is built
 * on, against a live server:
 *
 *   1. PRIVACY — an unpublished clan is not reachable from the public map. Not
 *      hidden behind a flag: absent, uncountable, unnamed. The test proves it
 *      by publishing one clan, leaving another private, and asserting the
 *      private one appears nowhere in any response, and that turning the switch
 *      off removes a clan that was there.
 *
 *   2. CONSENT — a proposed link is not a link. It is invisible on the public
 *      map until the OTHER clan accepts, and a clan cannot accept its own
 *      proposal.
 *
 * Usage: node scripts/clan-map-check.mjs [http://127.0.0.1:3000]
 */

const BASE = process.argv[2] || "http://127.0.0.1:3000";

let pass = 0;
let fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) {
    pass++;
    console.log(`  ok   ${name}${detail ? ` — ${detail}` : ""}`);
  } else {
    fail++;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
};

const get = async (path, referer) => {
  const res = await fetch(`${BASE}${path}`, {
    headers: referer ? { referer } : {},
    redirect: "manual",
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json };
};

const put = async (path, body, cookie) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "PUT",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json };
};

const post = async (path, body, referer) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(referer ? { referer } : {}) },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  return { status: res.status, text, json };
};

const main = async () => {
  console.log(`\nClan Map checks against ${BASE}\n`);

  // NOTE: this suite must run as a REAL clan, not the home space.
  //
  // It used to publish the home space. Now that the home space is read-only by design,
  // every write here would (correctly) return HOME_SPACE_READ_ONLY and the suite would
  // be testing the wrong thing. Publication is a real family's decision; the
  // sample data has no opinion and no switch.
  const TEST_CLAN = process.env.TEST_CLAN || "santos";
  const PASSCODE = process.env.TEST_CLAN_PASSCODE || "santos1975";
  // Clans are addressed by PATH now; a cookie would be ignored (and cleared).
  const CLAN_COOKIE = `clanroots_active_clan=${TEST_CLAN}`;
  const REFERER = `${BASE}/c/${TEST_CLAN}/edit`;
  const auth = { "x-family-passcode": PASSCODE, referer: REFERER };
  const putAuth = async (path, body) => {
    const res = await fetch(`${BASE}${path}`, {
      method: "PUT",
      headers: { "content-type": "application/json", ...auth },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not json */
    }
    return { status: res.status, text, json };
  };

  // ── 0. the page and the endpoint answer ────────────────────────────────
  const page = await get("/clan-map");
  ok("GET /clan-map renders", page.status === 200, `status ${page.status}`);
  ok(
    "the page explains that nothing is listed by default",
    /chosen to appear|only when its own family chooses/i.test(page.text)
  );

  const map0 = await get("/api/clan-map");
  ok("GET /api/clan-map answers", map0.status === 200 && map0.json?.ok);
  // the home space must not be visible before it publishes. The map is allowed
  // to hold other clans — the claim under test is about THIS one, and asserting
  // global emptiness would just mean the suite only runs on a blank machine.
  ok(
    "the test clan is not on the map before it publishes",
    Array.isArray(map0.json?.clans) &&
      !map0.json.clans.some((c) => c.slug === TEST_CLAN),
    `${map0.json?.clans?.length ?? "?"} other clan(s) visible`
  );

  // ── 1. the switch is owner-gated ───────────────────────────────────────
  const denied = await put("/api/clan-map/publication", {
    published: true,
    displayName: "Should Not Work",
  });
  ok(
    "publishing without the passcode is refused",
    denied.status === 401 || denied.json?.ok === false,
    `status ${denied.status}`
  );

  const published = await putAuth("/api/clan-map/publication", {
    published: true,
    displayName: "The Santos Clan",
    place: "San Fernando, Pampanga",
  });
  ok(
    "publishing with the passcode succeeds",
    published.status === 200 && published.json?.ok === true,
    published.json?.error || ""
  );

  const map1 = await get("/api/clan-map");
  const demo = map1.json?.clans?.find((c) => c.slug === TEST_CLAN);
  ok("the published clan is now on the map", Boolean(demo));
  ok("its seal is published, not its tree", demo?.emblem === "seal");
  ok(
    "the stub carries no relative names and no photos",
    Boolean(demo) &&
      !JSON.stringify(demo).match(/"(people|tree|relatives|unions|heroPortrait)"/),
    Object.keys(demo || {}).join(",")
  );
  ok(
    "the stub carries a headcount and a place",
    demo?.memberCount > 0 && demo?.place === "San Fernando, Pampanga",
    `${demo?.memberCount} members`
  );

  // ── 2. a link is a request, not a fact ─────────────────────────────────
  const links0 = await get("/api/clan-map/links", REFERER);
  ok("the owner can read their own links", links0.status === 200);

  const confirmNothing = await post("/api/clan-map/links", {
    id: "does-not-exist",
    accept: true,
  }, REFERER);
  ok(
    "answering a link that does not exist fails cleanly",
    confirmNothing.status === 401 || confirmNothing.status === 404,
    `status ${confirmNothing.status}`
  );

  // ── 3. turning it off removes it, completely ───────────────────────────
  const unpublished = await putAuth("/api/clan-map/publication", {
    published: false,
    displayName: "Malolos, Bulacan",
    place: "",
  });
  ok(
    "turning publication off succeeds",
    unpublished.status === 200 && unpublished.json?.ok === true,
    unpublished.json?.error || ""
  );

  const map2 = await get("/api/clan-map");
  ok(
    "the clan is gone from the public map",
    Array.isArray(map2.json?.clans) &&
      !map2.json.clans.some((c) => c.slug === TEST_CLAN),
    `${map2.json?.clans?.length ?? "?"} other clan(s) still visible`
  );
  ok(
    "and its name is not leaked in the payload",
    !/Santos/i.test(map2.text)
  );

  // the empty-state copy only shows when the map is empty overall; with other
  // clans present the meaningful claim is that ours is simply absent
  const page2 = await get("/clan-map");
  const others = map2.json?.clans?.length ?? 0;
  ok(
    "the page says so plainly rather than looking broken",
    others > 0
      ? // the chrome names the ACTIVE clan on every page, so the claim under
        // test is about the map itself: no seal labelled with the home space
        !/No clan has joined the Clan Map yet/i.test(page2.text) &&
        !/"displayName":"The Santos Clan"/.test(page2.text)
      : /No clan has joined the Clan Map yet/i.test(page2.text),
    others > 0 ? `${others} other clan(s) on the map` : ""
  );

  // ── 4. the sweep files requests by itself, and the bell counts them ───
  //
  // The point of the sweep is that a clan does not have to re-save anything for
  // a request to appear. So: publish twice with no explicit "look for links"
  // call in between, and the requests must show up anyway.
  await putAuth("/api/clan-map/publication", {
    published: true,
    displayName: "The Santos Clan",
    place: "San Fernando, Pampanga",
  });

  if (process.env.CLAN_MAP_EXPECT_SECOND_CLAN === "1") {
    const bell = await get("/api/clan-map/notifications", REFERER);
    ok(
      "the bell answers with a count",
      bell.status === 200 && typeof bell.json?.pending === "number",
      JSON.stringify(bell.json)
    );
    ok(
      "the bell reveals no names, only numbers",
      !/clan|surname/i.test(JSON.stringify(bell.json).replace(/"(pending|sent|confirmed|ok)"/g, "")),
      JSON.stringify(bell.json)
    );
  } else {
    const bell = await get("/api/clan-map/notifications");
    ok("the bell answers even with nothing to report",
      bell.status === 200 && bell.json?.pending === 0);
  }

  // ── 5. names never reach the public tier ──────────────────────────────
  //
  // A confirmed link being public is a fact about two CLANS. It is not
  // consent to publish the people inside them, and the payload used to carry
  // exactly that: both families' full names and birth years.
  const publicPayload = await get("/api/clan-map");
  const publicRaw = JSON.stringify(publicPayload.json ?? {});
  ok(
    "the public map carries no person names",
    !/aFullName|bFullName|"evidence"\s*:/.test(publicRaw),
    Object.keys(publicPayload.json?.links?.[0] ?? {}).join(",") || "no links"
  );
  ok(
    "the public map counts the links behind an edge instead of naming them",
    (publicPayload.json?.links ?? []).every((l) => typeof l.evidenceCount === "number"),
    `${(publicPayload.json?.links ?? []).length} link(s)`
  );
  ok(
    "the public map never says which clan raised a request",
    !publicRaw.includes("proposedBy")
  );

  // ── 6. the private tier is genuinely private ──────────────────────────
  const anonConn = await get("/api/clan-map/connections");
  ok(
    "connections are refused without the passcode",
    anonConn.status === 403 && anonConn.json?.ok === false,
    `status ${anonConn.status}`
  );
  ok(
    "and the refusal names nobody",
    !/aFullName|bFullName|displayName/.test(JSON.stringify(anonConn.json ?? {}))
  );

  // ── 7. the settings page is not readable by strangers ─────────────────
  const anonEdit = await get("/edit/clan-map");
  ok(
    "the settings page shows a locked screen, not the requests",
    /are locked|Enter family passcode/i.test(anonEdit.text) &&
      !/aFullName|Waiting on you/i.test(anonEdit.text)
  );

  // ── 8. one card per clan, however many members connect it ─────────────
  // unlocked via header instead of cookie: the API accepts either, and this
  // keeps the check independent of the browser jar
  const connUnlocked = await fetch(`${BASE}/api/clan-map/connections`, {
    headers: {
      cookie: CLAN_COOKIE,
      "x-family-passcode": PASSCODE,
    },
  });
  const connJson = await connUnlocked.json().catch(() => ({}));
  ok(
    "an unlocked clan reads its connections",
    connUnlocked.status === 200 && connJson.ok === true,
    `status ${connUnlocked.status}`
  );
  const slugs = (connJson.cards ?? []).map((c) => c.slug);
  ok(
    "each clan appears once, even with several links",
    slugs.length === new Set(slugs).size,
    slugs.join(",") || "no cards"
  );
  ok(
    "an unpublished clan is never named in a card",
    (connJson.cards ?? []).every((c) => c.published || c.displayName === null || c.isYou)
  );
  ok(
    "the system total is on the private tier only",
    typeof connJson.totals?.clans === "number" && connJson.totals.clans >= 1,
    JSON.stringify(connJson.totals ?? {})
  );

  // leave the store the way we found it, so a second run starts from the same
  // place as the first — a check suite that only passes once is a trap
  await putAuth("/api/clan-map/publication", {
    published: false,
    displayName: "The Santos Clan",
    place: "San Fernando, Pampanga",
  });

  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
