#!/usr/bin/env node
/**
 * ── the site's address book ─────────────────────────────────────────────────
 *
 * The contract, in the user's words:
 *
 *   clanroots.vercel.app            shows the read-only ClanRoots home space
 *   clanroots.vercel.app/c/<slug>  takes you to that clan
 *
 * Three claims are load-bearing and each is easy to break:
 *
 *   1. The root is ALWAYS the home space. Not "the last clan you looked at" — a
 *      lapsed visitor must never land inside somebody's family.
 *   2. A clan keeps its address. /c/<slug>/tree is the clan's tree, not the
 *      home space's tree reached by a detour.
 *   3. Which clan a WRITE belongs to is decided the same way as which clan a
 *      READ shows. When those two disagree the result is either a broken edit
 *      or a cross-clan leak; this suite exists to keep them in step.
 *
 * Usage: node scripts/addressing-check.mjs [http://127.0.0.1:3000]
 */
const BASE = process.argv[2] || "http://127.0.0.1:3000";
let pass = 0, fail = 0;
const ok = (name, cond, detail = "") => {
  if (cond) { pass++; console.log(`  ok   ${name}${detail ? ` — ${detail}` : ""}`); }
  else { fail++; console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`); }
};

const title = async (path) => {
  const res = await fetch(`${BASE}${path}`, { redirect: "manual" });
  const html = await res.text();
  const m = /<title>(.*?)<\/title>/.exec(html);
  return { status: res.status, title: m ? m[1] : "", html };
};

const main = async () => {
  console.log(`\nAddressing checks against ${BASE}\n`);
  const ROOT_PW = process.env.FAMILY_PASSCODE || "";
  const REAL = process.env.TEST_CLAN || "";
  const REAL_PW = process.env.TEST_CLAN_PASSCODE || "";
  if (!REAL || !REAL_PW) {
    console.error("Set TEST_CLAN and TEST_CLAN_PASSCODE (and FAMILY_PASSCODE) to run this check.");
    process.exit(2);
  }

  // ── 1. every address arrives somewhere real, never via a detour ────────
  console.log("first, the addresses never bounce you to a different one");
  for (const p of ["/", `/c/${REAL}`, `/c/${REAL}/tree`, "/tree"]) {
    const res = await fetch(`${BASE}${p}`, { redirect: "manual" });
    ok(`${p} answers in place (no redirect)`, res.status === 200, `status ${res.status}`);
  }

  // ── 2. the root is the home space, and the home space is read-only ─────────────────────
  const root = await title("/");
  const real = await title(`/c/${REAL}`);
  ok("the root does not show the real clan", !root.title.includes("Santos"));
  ok(
    "the root is NOT the real clan",
    real.title.includes("Santos") && !root.title.includes("Santos"),
    `root: "${root.title.slice(0, 24)}…"`
  );

  // ── 3. a clan keeps its sub-pages ──────────────────────────────────────
  for (const sub of ["/tree", "/gallery", "/family"]) {
    const page = await title(`/c/${REAL}${sub}`);
    ok(
      `/c/${REAL}${sub} still belongs to ${REAL}`,
      page.title.includes("Santos"),
      `"${page.title.slice(0, 30)}…"`
    );
  }

  // ── 4. /c/demo and unknown slugs are the home space, not a 404 and not a clan ─
  for (const p of ["/c/demo", "/c/nonsense-xyz", "/c/default"]) {
    const page = await title(p);
    ok(`${p} falls back to the home space`, page.status === 200 && !page.title.includes("Santos"));
  }

  // ── 5. NOTHING remembers a clan across requests ────────────────────────
  //     The old scheme set a 90-day cookie; a browser from that era still has
  //     one. It must change nothing about which clan you see, AND it must be
  //     cleared, or the ambiguity survives in the browser forever.
  const stale = await fetch(`${BASE}/`, {
    headers: { cookie: `clanroots_active_clan=${REAL}` },
  });
  const staleHtml = await stale.text();
  const staleTitle = /<title>(.*?)<\/title>/.exec(staleHtml)?.[1] ?? "";
  ok(
    "a stale clan cookie does not change which clan / shows",
    !staleTitle.includes("Santos"),
    `"${staleTitle.slice(0, 30)}…"`
  );
  ok(
    "and that stale cookie is deleted",
    /clanroots_active_clan=;/.test(stale.headers.get("set-cookie") || ""),
    (stale.headers.get("set-cookie") || "(none)").slice(0, 40)
  );

  // ── 5b. an engagement inside a clan stays inside it ────────────────────
  //  The seam: pages are rendered from a rewritten path, so anything that
  //  builds links from usePathname() alone silently drops the clan. Every
  //  anchor a visitor can click must carry the prefix.
  console.log("\nthen, that clicking around a clan never drops you into the home space");
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ||
      `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`,
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage();
  const collect = async (path) => {
    await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    await page.evaluate(() => sessionStorage.setItem("cr_welcome_choice_done", "1"));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    return page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
  };

  let leaked = [];
  for (const p of ["/c/"+REAL, `/c/${REAL}/tree`, `/c/${REAL}/family`, `/c/${REAL}/gallery`]) {
    const links = await collect(p);
    leaked.push(
      ...new Set(links.filter((h) => h && h.startsWith("/") && !h.startsWith("/api/") && !h.startsWith(`/c/${REAL}`)))
    );
  }
  ok("no link inside a clan points back at the home space", leaked.length === 0, leaked.slice(0, 4).join(" "));

  let overreached = [];
  for (const p of ["/", "/tree", "/family"]) {
    const links = await collect(p);
    overreached.push(...new Set(links.filter((h) => h && h.startsWith("/c/"))));
  }
  ok("and the home space's own links stay plain", overreached.length === 0, overreached.slice(0, 4).join(" "));
  await browser.close();

  // ── 6. writes follow the same clan as the page ─────────────────────────
  console.log("\nthen, that a write lands where the page said it would");
  const writeAs = async (referer, passcode) => {
    const res = await fetch(`${BASE}/api/clan-map/publication`, {
      method: "PUT",
      headers: { "content-type": "application/json", referer, "x-family-passcode": passcode },
      body: JSON.stringify({ published: false }),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };

  const rootWrite = await writeAs(`${BASE}/edit`, ROOT_PW);
  ok("a write from the home space is refused", rootWrite.json?.code === "HOME_SPACE_READ_ONLY", rootWrite.json?.code || "");

  const realWrite = await writeAs(`${BASE}/c/${REAL}/edit`, REAL_PW);
  ok("a write from a clan page is allowed", realWrite.status === 200 && realWrite.json?.ok === true, `status ${realWrite.status}`);

  // ── 7. one family's passcode never opens another family ────────────────
  //     This used to be a "master override": FAMILY_PASSCODE was accepted by
  //     every clan. Verified exploitable — it wiped a different clan's roster.
  const crossClan = await writeAs(`${BASE}/c/${REAL}/edit`, ROOT_PW);
  ok(
    "the primary passcode cannot edit another family's clan",
    crossClan.json?.code === "PASSCODE_REQUIRED" || crossClan.status === 401 || crossClan.status === 403,
    crossClan.json?.code || `status ${crossClan.status}`
  );

  console.log(`\n${pass} passed, ${fail} failed\n`);
  process.exit(fail ? 1 : 0);
};

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
