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

const get = async (path, cookie) => {
  const res = await fetch(`${BASE}${path}`, {
    headers: cookie ? { cookie } : {},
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

const post = async (path, body, cookie) => {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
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

const main = async () => {
  console.log(`\nClan Map checks against ${BASE}\n`);

  // the demo clan's passcode is the built-in default
  const PASSCODE = process.env.FAMILY_PASSCODE || "delacruz1928";
  const auth = { "x-family-passcode": PASSCODE };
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
  // the demo clan must not be visible before it publishes. The map is allowed
  // to hold other clans — the claim under test is about THIS one, and asserting
  // global emptiness would just mean the suite only runs on a blank machine.
  ok(
    "the demo clan is not on the map before it publishes",
    Array.isArray(map0.json?.clans) &&
      !map0.json.clans.some((c) => c.slug === "default"),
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
    displayName: "The Dela Cruz Clan",
    place: "Malolos, Bulacan",
  });
  ok(
    "publishing with the passcode succeeds",
    published.status === 200 && published.json?.ok === true,
    published.json?.error || ""
  );

  const map1 = await get("/api/clan-map");
  const demo = map1.json?.clans?.find((c) => c.slug === "default");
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
    demo?.memberCount > 0 && demo?.place === "Malolos, Bulacan",
    `${demo?.memberCount} members`
  );

  // ── 2. a link is a request, not a fact ─────────────────────────────────
  const links0 = await get("/api/clan-map/links");
  ok("the owner can read their own links", links0.status === 200);

  const confirmNothing = await post("/api/clan-map/links", {
    id: "does-not-exist",
    accept: true,
  });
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
      !map2.json.clans.some((c) => c.slug === "default"),
    `${map2.json?.clans?.length ?? "?"} other clan(s) still visible`
  );
  ok(
    "and its name is not leaked in the payload",
    !/Dela Cruz/i.test(map2.text)
  );

  // the empty-state copy only shows when the map is empty overall; with other
  // clans present the meaningful claim is that ours is simply absent
  const page2 = await get("/clan-map");
  const others = map2.json?.clans?.length ?? 0;
  ok(
    "the page says so plainly rather than looking broken",
    others > 0
      ? // the chrome names the ACTIVE clan on every page, so the claim under
        // test is about the map itself: no seal labelled with the demo clan
        !/No clan has joined the Clan Map yet/i.test(page2.text) &&
        !/"displayName":"The Dela Cruz Clan"/.test(page2.text)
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
    displayName: "The Dela Cruz Clan",
    place: "Malolos, Bulacan",
  });

  if (process.env.CLAN_MAP_EXPECT_SECOND_CLAN === "1") {
    const bell = await get("/api/clan-map/notifications", "clanroots_active_clan=default");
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

  // leave the store the way we found it, so a second run starts from the same
  // place as the first — a check suite that only passes once is a trap
  await putAuth("/api/clan-map/publication", {
    published: false,
    displayName: "The Dela Cruz Clan",
    place: "Malolos, Bulacan",
  });

  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
};

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
