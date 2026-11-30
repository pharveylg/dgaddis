#!/usr/bin/env node
/**
 * ── the demo clan is read-only ──────────────────────────────────────────────
 *
 * The Dela Cruz family is sample data that anyone can see. If it can also be
 * EDITED, three things go wrong at once: visitors can vandalise the shop
 * window, the wipe button destroys the sample a stranger is looking at, and
 * "start your own clan" becomes optional rather than the next step.
 *
 * This proves the wall holds even when the caller presents the correct
 * passcode — the interesting case, because it shows the refusal is about the
 * clan and not about credentials.
 *
 * Usage: node scripts/demo-readonly-check.mjs [http://127.0.0.1:3000]
 */
const BASE = process.argv[2] || "http://127.0.0.1:3000";
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? ` — ${detail}` : ""}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};

const WRITE = "/api/gallery";
const hit = async (method, path, headers = {}, body = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
};

const main = async () => {
  console.log(`\nDemo read-only checks against ${BASE}\n`);
  const PW = process.env.FAMILY_PASSCODE || "delacruz1928";
  const demo = { "x-family-passcode": PW };
  // A real clan is now addressed by PATH, not a cookie.
  const realClan = { "x-family-passcode": "santos1975", referer: `${BASE}/c/santos/edit` };

  // ── 1. the demo refuses writes, WITH the right passcode ────────────────
  const g = await hit("POST", WRITE, demo, {});
  ok("the demo refuses a write", g.status === 403, `status ${g.status}`);
  ok("and says why, in a code the UI can act on", g.json?.code === "DEMO_READ_ONLY", g.json?.code || "");

  const wipe = await hit("DELETE", "/api/customise?mode=wipe", demo, { passcode: PW });
  ok("the demo cannot be wiped", wipe.status === 403 && wipe.json?.code === "DEMO_READ_ONLY", `status ${wipe.status}`);

  // ── 2. the refusal is about the clan, not the passcode ─────────────────
  const real = await hit("POST", WRITE, realClan, {});
  ok(
    "a real clan is not blocked by the same guard",
    real.json?.code !== "DEMO_READ_ONLY",
    real.json?.code || `status ${real.status}`
  );

  // ── 3. every /edit screen shows the prompt, and none of them leak data ─
  for (const p of ["/edit", "/edit/family", "/edit/tree", "/edit/founders", "/edit/reunion", "/edit/clan-map", "/edit/branches/daniel"]) {
    const res = await fetch(`${BASE}${p}`);
    const html = await res.text();
    const showsPrompt = /Nothing to edit here/i.test(html);
    // the edit screens must not ship the tree to the browser for a read-only clan
    const leaksTree = /"tree"\s*:\s*\{\s*"rootUnionId"/.test(html);
    ok(`${p} shows the prompt instead of the editor`, showsPrompt, `status ${res.status}`);
    if (showsPrompt) {
      ok(`${p} ships no tree with it`, !leaksTree);
    }
  }

  // ── 4. a real clan still reaches its editor ────────────────────────────
  const realEdit = await fetch(`${BASE}/c/santos/edit`);
  const realHtml = await realEdit.text();
  ok("a real clan still gets its edit screen", !/Nothing to edit here/i.test(realHtml));

  // ── 4b. the demo surface must not offer what it will refuse ────────────
  const home = await fetch(`${BASE}/`);
  const homeHtml = await home.text();
  for (const [label, needle] of [
    ["Add / Update Member", /Add \/ Update Member/],
    ["Edit Progenitors", /Edit Progenitors/],
    ["Edit hero & identity", /Edit hero/],
    ["+ Add 1st Gen Child", /Add 1st Gen/],
  ]) {
    ok(`the demo home offers no "${label}"`, !needle.test(homeHtml));
  }
  ok(
    "but it still offers the things a visitor CAN do",
    /Start a new clan/.test(homeHtml) && /Explore the public Clan Map/.test(homeHtml)
  );

  // ── 5. 'demo' cannot be claimed as a slug ─────────────────────────────
  const claim = await hit("POST", "/api/clans", demo, { surname: "Demo", passcode: "x", ownerEmail: "a@b.c" });
  ok(
    "'demo' is reserved and cannot be taken by a real family",
    claim.status !== 200 || !claim.json?.ok,
    `status ${claim.status}`
  );

  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
};
main().catch((e) => { console.error(e); process.exit(1); });
