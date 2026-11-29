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

const countUnionsOf = (tree, personId) =>
  (tree?.unions || []).filter(
    (u) => u.personAId === personId || u.personBId === personId
  );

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
  // Deliberately NOT merged. A union holding a child and one recorded parent
  // is left exactly as entered: it may be a child from an earlier
  // relationship, and this route cannot tell the difference. Merging on a
  // guess rewrites a family's history to tidy a label.
  const pilarUnions = describe(a2.json.tree, pilar);
  ok(
    "the child's recorded parent is not changed by the later marriage",
    pilarUnions.some(
      (u) => u.partner === null && u.children.includes(`Rico Prueba${stamp}`)
    ),
    JSON.stringify(pilarUnions)
  );
  ok(
    "and the marriage is its own union",
    pilarUnions.some((u) => u.partner === `Nonoy Prueba${stamp}`),
    JSON.stringify(pilarUnions)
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

  // ── 2b. a child from a PAST relationship must never be re-parented ────
  //  This is the case that proves the rule matters. Paul has a child from an
  //  earlier relationship and a recent spouse; Patrick has children with no
  //  mother recorded at all. Both are CORRECT DATA. An earlier version of this
  //  fix folded such children into the later marriage, which rewrote a family's
  //  history to remove an awkward label. Losing this check means losing that.
  const c1 = await call("POST", "/api/tree/member", {
    fullName: `Oscar Prueba${stamp}`,
    newChildren: [{ fullName: `Paolo Prueba${stamp}`, born: "1996" }],
  });
  const oscar = c1.json.person.id;

  // he later marries — his earlier child must NOT be moved into that marriage
  const c2 = await call("POST", "/api/tree/member", {
    fullName: `Vilma Prueba${stamp}`,
    spousePersonId: oscar,
  });
  const oscarUnions = describe(c2.json.tree, oscar);
  ok(
    "a child from an earlier relationship keeps its own one-parent union",
    oscarUnions.length === 2 &&
      oscarUnions.some((u) => u.partner === `Vilma Prueba${stamp}` && u.children.length === 0) &&
      oscarUnions.some((u) => u.partner === null && u.children.includes(`Paolo Prueba${stamp}`)),
    JSON.stringify(oscarUnions)
  );

  // ── 2c. children with no second parent stay that way ───────────────────
  const d1 = await call("POST", "/api/tree/member", {
    fullName: `Patrick Prueba${stamp}`,
    newChildren: [
      { fullName: `Ana P${stamp}`, born: "2001" },
      { fullName: `Ben P${stamp}`, born: "2003" },
    ],
  });
  const patrick = d1.json.person.id;
  const d2 = await call("POST", "/api/tree/member", {
    fullName: `Toni Prueba${stamp}`,
    spousePersonId: patrick,
  });
  const patUnions = describe(d2.json.tree, patrick);
  ok(
    "children recorded without a mother are not given one later",
    patUnions.some(
      (u) =>
        u.partner === null &&
        u.children.includes(`Ana P${stamp}`) &&
        u.children.includes(`Ben P${stamp}`)
    ),
    JSON.stringify(patUnions)
  );

  // ── 3. a placeholder is consumed, not left behind ──────────────────────
  //  A childless one-parent union is a placeholder for a partner who is not on
  //  the tree yet. Once that partner arrives it should be gone — otherwise the
  //  profile shows an empty second household. (Unions that HOLD CHILDREN are
  //  deliberately excluded: those are real, see 2b/2c.)
  const e1 = await call("POST", "/api/tree/member", {
    fullName: `Rene Prueba${stamp}`,
  });
  const rene = e1.json.person.id;
  const e2 = await call("POST", "/api/tree/member", {
    fullName: `Lita Prueba${stamp}`,
    spousePersonId: rene,
  });
  const reneUnions = describe(e2.json.tree, rene);
  ok(
    "a childless placeholder is filled in, not duplicated",
    reneUnions.length === 1 &&
      !reneUnions.some((u) => u.partner === null && u.children.length === 0),
    JSON.stringify(reneUnions)
  );

  // ── 4. a one-parent link is a RELATIONSHIP, not an omission ────────────
  //
  // The rule the whole feature rests on: a child linked to a couple is
  // related to that couple; a child linked to one person is related to that
  // person. Both are complete statements. Nothing anywhere may "helpfully"
  // supply the missing parent, because it cannot know one is missing.
  console.log("\nthe one-parent link is respected everywhere\n");

  const finalTree = (await call("GET", "/api/export?format=json")).json.tree;
  const peopleById = new Map((finalTree.people || []).map((p) => [p.id, p]));

  // Patrick's shape survives a later marriage untouched
  const patrickUnions = countUnionsOf(finalTree, patrick);
  ok(
    "children admitted with one parent keep exactly that parent",
    patrickUnions.some(
      (u) => !u.personBId && u.childrenIds.length === 2
    ),
    JSON.stringify(patrickUnions.map((u) => ({
      b: u.personBId ? peopleById.get(u.personBId)?.fullName : null,
      kids: u.childrenIds.length,
    })))
  );

  // the editor must not silently complete a parent either
  const edited = await call("PATCH", "/api/tree/person", {
    personId: oscar,
    // an ordinary edit that touches no relationship at all
    nickname: "Oskie",
  });
  if (edited.json?.tree) {
    const after = countUnionsOf(edited.json.tree, oscar);
    ok(
      "editing a person never invents a second parent for their children",
      after.some((u) => !u.personBId && u.childrenIds.length >= 1),
      JSON.stringify(after.map((u) => ({
        b: u.personBId ? "has partner" : null,
        kids: u.childrenIds.length,
      })))
    );
  } else {
    ok("editing a person never invents a second parent", false, `status ${edited.status}`);
  }

  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
