#!/usr/bin/env node
/**
 * Geometry regression check for the Family Map.
 *
 * The map's hard-won guarantees are all things you only notice when they
 * break, and none of them show up in a type check:
 *
 *   · no two medallions overlap
 *   · no marriage-year badge overlaps a medallion
 *   · no two year badges overlap each other
 *   · the in-memoriam ribbon is drawn INSIDE its medallion (this is the bug
 *     that shipped once: a nested HTML <svg> sized only by className fell back
 *     to the full viewport and painted giant pale ribbons over the canvas)
 *
 * Usage: node scripts/check-map-geometry.mjs [base-url]
 * Requires a running server. Exits non-zero on any violation.
 */
import { chromium } from "playwright";

const BASE = process.argv[2] || "http://127.0.0.1:3000";
const PAGES = [
  { name: "tree desktop", url: `${BASE}/tree`, w: 1500, h: 1100, openMap: true },
  { name: "tree phone", url: `${BASE}/tree`, w: 390, h: 844, openMap: true },
  { name: "home desktop", url: `${BASE}/`, w: 1500, h: 1100, openMap: true },
];

const failures = [];

function fail(ctx, msg) {
  failures.push(`${ctx}: ${msg}`);
  console.log(`  x ${msg}`);
}

const browser = await chromium.launch();

for (const page of PAGES) {
  console.log(`\n${page.name}`);
  const tab = await browser.newPage({
    viewport: { width: page.w, height: page.h },
    deviceScaleFactor: 2,
  });
  const errors = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  // Keep the run hermetic: no network font fetches mid-measure.
  await tab.route("**://fonts.googleapis.com/**", (r) => r.abort());
  await tab.route("**://fonts.gstatic.com/**", (r) => r.abort());

  await tab.goto(page.url, { waitUntil: "networkidle" });
  await tab.waitForTimeout(800);

  if (page.openMap) {
    await tab.evaluate(() => {
      for (const el of document.querySelectorAll("button,a")) {
        if (/Family Map/i.test(el.textContent || "")) el.click();
      }
    });
    await tab.waitForTimeout(1200);
  }

  const m = await tab.evaluate(() => {
    const svg = document.querySelector('svg[role="img"]');
    if (!svg) return { err: "map svg not found" };

    const nodes = [...svg.querySelectorAll("[data-node-id]")].map((n) => {
      const c = n.querySelector("circle");
      const r = (c ?? n).getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 };
    });

    const badges = [...svg.querySelectorAll('g > rect[width="38"]')].map((rc) => {
      const g = rc.parentElement;
      const r = g.getBoundingClientRect();
      return {
        x: r.x + r.width / 2,
        y: r.y + r.height / 2,
        w: r.width,
        h: r.height,
        year: g.querySelector("text")?.textContent?.trim(),
      };
    });

    // medallion / medallion
    let nodeOverlaps = 0;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const d = Math.hypot(nodes[i].x - nodes[j].x, nodes[i].y - nodes[j].y);
        if (d < (nodes[i].r + nodes[j].r) * 0.98) nodeOverlaps++;
      }
    }

    // badge / medallion
    let badgesOnNodes = 0;
    for (const b of badges) {
      for (const c of nodes) {
        const dx = Math.max(Math.abs(b.x - c.x) - b.w / 2, 0);
        const dy = Math.max(Math.abs(b.y - c.y) - b.h / 2, 0);
        if (Math.hypot(dx, dy) < c.r - 1) {
          badgesOnNodes++;
          break;
        }
      }
    }

    // badge / badge
    let badgesOnBadges = 0;
    for (let i = 0; i < badges.length; i++) {
      for (let j = i + 1; j < badges.length; j++) {
        if (
          Math.abs(badges[i].x - badges[j].x) < badges[i].w * 0.9 &&
          Math.abs(badges[i].y - badges[j].y) < badges[i].h * 0.9
        )
          badgesOnBadges++;
      }
    }

    // ribbons must be small and anchored inside their medallion
    let ribbonsOutside = 0;
    for (const n of svg.querySelectorAll("[data-node-id]")) {
      const ribbon = n.querySelector("[data-ribbon]");
      if (!ribbon) continue;
      const rr = ribbon.getBoundingClientRect();
      const cr = n.querySelector("circle").getBoundingClientRect();
      if (rr.width > cr.width * 0.75 || rr.height > cr.height * 0.75)
        ribbonsOutside++;
    }

    return {
      nodes: nodes.length,
      badges: badges.length,
      nodeOverlaps,
      badgesOnNodes,
      badgesOnBadges,
      ribbonsOutside,
      nestedSvg: svg.querySelectorAll("svg").length,
    };
  });

  if (m.err) {
    fail(page.name, m.err);
  } else {
    console.log(
      `  ${m.nodes} medallions, ${m.badges} year badges, ${m.nestedSvg} nested svg`
    );
    if (m.nodeOverlaps) fail(page.name, `${m.nodeOverlaps} medallion overlaps`);
    if (m.badgesOnNodes)
      fail(page.name, `${m.badgesOnNodes} year badges on a medallion`);
    if (m.badgesOnBadges)
      fail(page.name, `${m.badgesOnBadges} year badges on each other`);
    if (m.ribbonsOutside)
      fail(page.name, `${m.ribbonsOutside} ribbons drawn oversized`);
    if (m.nestedSvg)
      fail(page.name, `${m.nestedSvg} nested <svg> (viewport-sized bug)`);
    if (
      !m.nodeOverlaps &&
      !m.badgesOnNodes &&
      !m.badgesOnBadges &&
      !m.ribbonsOutside &&
      !m.nestedSvg
    )
      console.log("  ok geometry clean");
  }

  if (errors.length) fail(page.name, `page errors: ${errors.join("; ")}`);
  await tab.close();
}

await browser.close();

console.log("");
if (failures.length) {
  console.log(`${failures.length} problem(s):`);
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
console.log("All geometry checks passed.");
