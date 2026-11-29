#!/usr/bin/env node
/**
 * ── households have two parents, whichever order you type them in ──────────
 *
 * A union is a household. It holds at most two partners and any number of
 * children, and the profile screen labels a union with no second partner
 * "Single Parent Household".
 *
 * That label is correct when it is true and a lie when it is not. The lie is
 * easy to produce: add a relative before their partner exists, then add the
 * partner afterwards. Two separate code paths could leave the children on a
 * one-parent union while a second, childless union carries the marriage — the
 * profile then shows "Single Parent Household" directly above the spouse's
 * name, and the tree draws a couple with no children.
 *
 * These are the four orders that matter. Each must end with exactly ONE union
 * holding both partners and the children.
 *
 * Usage: node scripts/household-pairing-check.mjs [http://127.0.0.1:3000]
 */
const BASE = process.argv[2] || "http://127.0.0.1:3000";
const CLAN = process.env.TEST_CLAN || "santos";
const PASSCODE = process.env.TEST_CLAN_PASSCODE || "santos1975";

let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? ` — ${detail}` : ""}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};

const call = async (method, path, body) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      referer: `${BASE}/c/${CLAN}/edit`,
      "x-family-passcode": PASSCODE,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
};

const unionsOf = (tree, personId) =>
  (tree?.unions || []).filter(
    (u) => u.personAId === personId || u.personBId === personId
  );

const describe = (tree, personId) => {
  const people = new Map((tree?.people || []).map((p) => [p.id, p]));
  return unionsOf(tree, personId).map((u) => {
    const other = u.personAId === personId ? u.personBId : u.personAId;
    return {
      partner: other ? people.get(other)?.fullName || "(missing)" : null,
      children: u.childrenIds
        .map((c) => people.get(c)?.fullName)
        .filter(Boolean),
    };
  });
};

/** One union, with a second partner and every child still attached. */
const correctlyPair = (tree, personId, partnerName, childNames) => {
  const us = describe(tree, personId);
  if (us.length !== 1) return false;
  const u = us[0];
  if (u.partner !== partnerName) return false;
  return childNames.every((c) => u.children.includes(c));
};

const main = async () => {
  console.log(`\nHousehold pairing checks against ${BASE} (clan: ${CLAN})\n`);
  const stamp = Date.now().toString(36).slice(-4);

  // ── 1. the reported workflow: relative first, partner later ────────────
  const tree0 = (await call("GET", "/api/export?format=json")).json.tree;
  const rootId = tree0.unions[0].id;

  const a1 = await call("POST", "/api/tree/member", {
    fullName: `Pilar Prueba${stamp}`,
    parentMode: "union",
    parentUnionId: rootId,
    newChildren: [{ fullName: `Rico Prueba${stamp}`, born: "2005" }],
  });
  ok("a relative can be added with a child and no partner yet", a1.json?.ok === true);
  const pilar = a1.json.person.id;
  ok(
    "and they land in a one-parent union, children attached",
    describe(a1.json.tree, pilar).length === 1 &&
      describe(a1.json.tree, pilar)[0].children.length === 1
  );

  const a2 = await call("POST", "/api/tree/member", {
    fullName: `Nonoy Prueba${stamp}`,
    spousePersonId: pilar,
  });
  ok("the partner can be added afterwards", a2.json?.ok === true);
  ok(
    "the pair ends up as ONE union, not two",
    unionsOf(a2.json.tree, pilar).length === 1,
    `${unionsOf(a2.json.tree, pilar).length} union(s)`
  );
  ok(
    "with both partners and the earlier child together",
    correctlyPair(a2.json.tree, pilar, `Nonoy Prueba${stamp}`, [`Rico Prueba${stamp}`]),
    JSON.stringify(describe(a2.json.tree, pilar))
  );

  // ── 2. the reverse order: married first, child added later ─────────────
  const b1 = await call("POST", "/api/tree/member", {
    fullName: `Ester Prueba${stamp}`,
  });
  const ester = b1.json.person.id;
  const b2 = await call("POST", "/api/tree/member", {
    fullName: `Dado Prueba${stamp}`,
    spousePersonId: ester,
  });
  ok("a couple can be formed first", b2.json?.ok === true);

  const b3 = await call("POST", "/api/tree/member", {
    fullName: `Mia Prueba${stamp}`,
    parentMode: "single_or_pair",
    parentPersonAId: ester,
    parentPersonBId: "",
  });
  ok(
    "a child added from one parent's profile joins the EXISTING couple",
    correctlyPair(b3.json.tree, ester, `Dado Prueba${stamp}`, [`Mia Prueba${stamp}`]),
    JSON.stringify(describe(b3.json.tree, ester))
  );

  // ── 3. never invent an empty second household ──────────────────────────
  const all = (await call("GET", "/api/export?format=json")).json.tree;
  const emptySingle = (all.unions || []).filter(
    (u) => !u.personBId && (u.childrenIds || []).length === 0
  );
  ok(
    "no union is left with one partner and no children",
    emptySingle.length === 0,
    emptySingle.length ? `${emptySingle.length} empty union(s): ${emptySingle.slice(0, 3).map((u) => u.id).join(", ")}` : ""
  );

  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
