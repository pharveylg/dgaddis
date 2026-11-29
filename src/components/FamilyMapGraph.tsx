"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FamilyTreeConfig,
  TreePerson,
  TreeUnion,
  sortChildIdsByBirthYear,
} from "@/lib/family";

/**
 * Family Map — the clan as a constellation of households.
 *
 * Two link kinds, and they always mean different things (identical language to
 * the Chart):
 *
 *  · BLOOD (crimson, the only saturated line on the canvas): descends from a
 *    couple's union midpoint and terminates on each biological child's
 *    medallion. It starts at the union — not at one parent's medallion — so the
 *    line never appears to come out of a spouse.
 *  · SPOUSE (blue, a glowing bar): joins the two partners and stops there. It
 *    never descends to children.
 *
 * LAYOUT is a tidy tree folded into a constellation. Each couple is a unit;
 * a unit's children stack in a row beneath it, and that whole block is what
 * gets positioned. A cluster (a couple plus everything under it) is placed
 * once, as a rectangle — beside its brothers when there is width for it,
 * otherwise stacked below them. Nothing sits on a shared ring, so a household
 * with nine descendants can spread wide while a household with one stays
 * narrow.
 *
 * HOUSEHOLD SPHERES are the map's headline: a dim glowing circle is drawn
 * around every couple and everything descending from them. Colour comes from
 * the BLOODLINE the household belongs to — an in-law wears their partner's ring
 * colour, so a couple's rings always match and a branch reads as one family.
 *
 * Nodes are avatars plus a first name. Nothing else — no dates, occupations or
 * badges except the marriage year beside each spouse bar. Full details on
 * hover (and on focus), in one small corner label.
 */

interface FamilyMapGraphProps {
  tree: FamilyTreeConfig;
  surname: string;
  /** Kept for call-site parity; the graph re-fits on resize. */
  forceFitKey?: number;
  onPersonClick?: (personId: string) => void;
}

type EdgeKind = "blood" | "spouse";

interface GEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  marriedYear?: string;
  /** blood edges: the couple the descent originates from */
  fromCouple?: [string] | [string, string];
}

// ── palette ────────────────────────────────────────────────────────────────
// ── Obsidian palette ──────────────────────────────────────────────────────
// Dark canvas, luminous links. The one rule that survives the restyle: blood
// is the ONLY saturated red on screen, and spouse links are the ONLY blue.
// Everything else (rings, labels, grid) is deliberately near-invisible so the
// two link kinds read without a legend.
const CANVAS_BG = "#1c1c1c";
const GRID_LINE = "#2b2b2b";
const BLOOD = "#f2695f"; // biological descent
const SPOUSE = "#5fa8f5"; // marriage — the glowing bar between partners
const INK = "#efe6d6"; // names
const INK_DIM = "#a89f92";
const DUST_GOLD = "#c9a227";
const DUST_BLUE = "#5b7fa8";

/**
 * Household accents, indexed by BLOODLINE — not by generation.
 *
 * A family of ten in-laws would otherwise wear ten different ring colours and
 * read as ten unrelated families. Rings inherit: your spouse's bloodline
 * decides your ring, so the two people inside a sphere always match.
 */
const BLOODLINE_ACCENT = ["#f5b041", "#8b5cf6", "#4ade80", "#f472b6", "#2dd4bf"];
/** anyone born outside the clan — the ring says "married in" at a glance */
const IN_LAW_ACCENT = "#5fa8f5";
/** every ring colour in index order; the in-law blue always sits last */
const ACCENTS = [...BLOODLINE_ACCENT, IN_LAW_ACCENT];
const accentIndex = (idx: number) =>
  idx < 0 ? ACCENTS.length - 1 : idx % BLOODLINE_ACCENT.length;
const accentColour = (idx: number) => ACCENTS[accentIndex(idx)];
const accentGlow = (idx: number) => `a${accentIndex(idx)}`;

/**
 * Faint dust motes, in fractions of the canvas, so they stay put through pans
 * and zooms. Seeded once at module load: a Math.random field would jitter on
 * every render.
 */
const DUST = (() => {
  let seed = 20261127;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  return Array.from({ length: 46 }, () => ({
    x: rnd(),
    y: rnd(),
    r: 0.6 + rnd() * 1.5,
    o: 0.12 + rnd() * 0.4,
    blue: rnd() > 0.78,
  }));
})();

/** Node radius per generation — founders read biggest. */
const NODE_RADIUS = [42, 35, 30, 26, 23, 21];
/** Clear gap between two partners, holding the marriage bar. */
const COUPLE_GAP = 58; /** must clear the 38px year pill drawn on the bar */
/** Horizontal space between two sibling medallions. */
const SIB_GAP = 70; /** wide enough that two neighbouring household spheres clear each other */
/** Minimum surface-to-surface clearance between any two medallions. */
const NODE_PAD = 7;
/** Vertical space between one row of a cluster and the next. */
const ROW_GAP = 38;
/** the marriage-year pill, drawn at a fixed size in graph units */
const BADGE_W = 38;
const BADGE_H = 17;

/**
 * Node scale, set once per layout from the measured canvas.
 *
 * The Obsidian look wants big avatars, but a phone canvas is ~350px wide: at
 * full size the ring for a 5-generation clan cannot hold them and the map
 * turns into a wall of overlapping portraits. Scaling by canvas width keeps
 * the same visual language on both, instead of a desktop map bolted onto a
 * phone.
 */
let nodeScale = 1;
const nodeRadiusOf = (gen: number) =>
  NODE_RADIUS[Math.min(gen, NODE_RADIUS.length - 1)] * nodeScale;

/** first name only — what the reference map labels a node with */
const firstWord = (full: string) =>
  full.replace(/\b(Jr|Sr|III|IV|MD|PhD)\.?\b/g, "").trim().split(/\s+/)[0] ?? "";

const initialsOf = (full: string) =>
  full
    .replace(/\b(Jr|Sr|III|IV|MD|PhD)\.?\b/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

/** Muted branch tints for members with no photo. */
const branchFill = (branch: string) => {
  switch (branch) {
    case "root":
      return "#8a6a3a";
    case "daniel":
      return "#234f3e";
    case "miriam":
      return "#8a5a19";
    case "caleb":
      return "#5a4436";
    case "grace":
      return "#3a6356";
    default:
      return "#7a624b";
  }
};

/** Angle of a graph-space point around the canvas centre, elliptically corrected. */
function angleFrom(
  x: number,
  y: number,
  centre: { x: number; y: number },
  aspect: { x: number; y: number }
) {
  return Math.atan2(
    (y - centre.y) / Math.max(0.001, aspect.y),
    (x - centre.x) / Math.max(0.001, aspect.x)
  );
}


/**
 * Mourning ribbon drawn as SVG primitives with explicit units.
 *
 * The shared <MourningRibbonSvg> component is an HTML <svg> sized by a
 * Tailwind class; nested inside a parent SVG every one of those falls back to
 * the full viewport, which is what painted the giant pale ribbons. This is the
 * same glyph on a 24-unit viewBox, positioned and scaled in graph units.
 */
const RIBBON_PATH =
  "M7.2 21.2L14.9 9.6C16.1 7.8 15.8 5.1 14 3.8C13.3 3.3 12.6 3.1 12 3.1C11.4 3.1 10.7 3.3 10 3.8C8.2 5.1 7.9 7.8 9.1 9.6L16.8 21.2";

function MourningBadge({ size = 15 }: { size?: number }) {
  const scale = size / 24;
  return (
    <g transform={`scale(${scale}) translate(-12 -12)`} aria-hidden>
      <circle r={11.4} fill="#1b1817" />
      <path
        d={RIBBON_PATH}
        fill="none"
        stroke="#ffddae"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.6 13.8L14.4 13.8"
        stroke="#D4AF37"
        strokeWidth={1.5}
        strokeLinecap="round"
        opacity={0.9}
      />
    </g>
  );
}

export function FamilyMapGraph({
  tree,
  forceFitKey = 0,
  onPersonClick,
}: FamilyMapGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const [size, setSize] = useState({ w: 800, h: 560 });
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [fitKey, setFitKey] = useState(0);

  const posRef = useRef(new Map<string, { x: number; y: number }>());
  /** generation index of each medallion */
  const ringRef = useRef(new Map<string, number>());
  /** who is in each couple, in seat order — the sphere and the bar use this */
  const unionMembersRef = useRef(new Map<string, string[]>());
  /** the drawn extent of the map, halos and labels included */
  const contentBoxRef = useRef({ x0: 0, x1: 0, y0: 0, y1: 0 });
  /** one entry per household: its union, its bloodline, its people */
  const clustersRef = useRef<Array<{ unionId: string; accent: number; ids: string[] }>>([]);
  const dragRef = useRef({ id: null as string | null, panning: false, lx: 0, ly: 0 });

  // ── derive: people, unions, generations, married-in ──────────────────────
  const model = useMemo(() => {
    const peopleById = new Map(tree.people.map((p) => [p.id, p]));
    const unionsById = new Map(tree.unions.map((u) => [u.id, u]));

    const bloodChildren = new Set<string>();
    for (const u of tree.unions) for (const c of u.childrenIds) bloodChildren.add(c);

    const gen = new Map<string, number>();
    const rootUnion =
      unionsById.get(tree.rootUnionId) || tree.unions[0] || undefined;

    if (rootUnion) {
      gen.set(rootUnion.personAId, 0);
      if (rootUnion.personBId) gen.set(rootUnion.personBId, 0);
      const queue: Array<{ id: string; depth: number }> = [
        { id: rootUnion.id, depth: 0 },
      ];
      const seen = new Set<string>();
      while (queue.length) {
        const { id, depth } = queue.shift()!;
        if (seen.has(id)) continue;
        seen.add(id);
        const u = unionsById.get(id);
        if (!u) continue;
        for (const pid of [u.personAId, u.personBId]) {
          if (!pid) continue;
          const prev = gen.get(pid);
          if (prev === undefined || prev > depth) gen.set(pid, depth);
        }
        for (const cid of u.childrenIds) {
          if (!peopleById.has(cid)) continue;
          const prev = gen.get(cid);
          if (prev === undefined || prev > depth + 1) gen.set(cid, depth + 1);
          for (const cu of tree.unions) {
            if (cu.personAId === cid || cu.personBId === cid) {
              queue.push({ id: cu.id, depth: depth + 1 });
            }
          }
        }
      }
    }

    // married-in partners take their spouse's generation
    for (const u of tree.unions) {
      const a = gen.get(u.personAId);
      const b = u.personBId ? gen.get(u.personBId) : undefined;
      if (a !== undefined && b === undefined && u.personBId) gen.set(u.personBId, a);
      if (b !== undefined && a === undefined) gen.set(u.personAId, b);
    }

    const unionOfPerson = new Map<string, TreeUnion>();
    for (const u of tree.unions) {
      if (!unionOfPerson.has(u.personAId)) unionOfPerson.set(u.personAId, u);
      if (u.personBId && !unionOfPerson.has(u.personBId)) {
        unionOfPerson.set(u.personBId, u);
      }
    }

    const isRoot = (id: string) =>
      Boolean(rootUnion) &&
      (id === rootUnion!.personAId || id === rootUnion!.personBId);

    const nodes = tree.people.map((p) => {
      const g = gen.get(p.id) ?? 1;
      return {
        id: p.id,
        person: p,
        gen: g,
        marriedIn: !bloodChildren.has(p.id) && !isRoot(p.id),
        unionId: unionOfPerson.get(p.id)?.id ?? null,
        r: nodeRadiusOf(g),
      };
    });

    const edges: GEdge[] = [];
    for (const u of tree.unions) {
      if (u.personBId) {
        edges.push({
          id: `s-${u.id}`,
          source: u.personAId,
          target: u.personBId,
          kind: "spouse",
          marriedYear: u.marriedYear,
        });
      }
      const couple: [string] | [string, string] = u.personBId
        ? [u.personAId, u.personBId]
        : [u.personAId];
      const kids = sortChildIdsByBirthYear(u.childrenIds, peopleById);
      for (const cid of kids) {
        if (!peopleById.has(cid)) continue;
        edges.push({
          id: `b-${u.id}-${cid}`,
          source: u.personAId,
          target: cid,
          kind: "blood",
          fromCouple: couple,
        });
      }
    }

    return { peopleById, unionsById, rootUnion, nodes, edges, gen };
  }, [tree]);

  const { nodes, edges, peopleById, rootUnion } = model;
  const maxGen = useMemo(
    () => nodes.reduce((m, n) => Math.max(m, n.gen), 0),
    [nodes]
  );
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const edgeByUnion = useMemo(
    () => new Map(edges.filter((e) => e.kind === "spouse").map((e) => [e.id.slice(2), e])),
    [edges]
  );
  /**
   * One "loom" per couple: every child of that union hangs from the same
   * midpoint via a single trunk, then a bracket arc, then short radial ticks.
   * Drawn per-child instead, 75 medallions produced a thicket of overlapping
   * elbows in the middle of the canvas.
   */
  const bloodLooms = useMemo(() => {
    const groups: Array<{
      unionId: string;
      fromCouple: string[];
      kids: Array<{ id: string; r: number }>;
    }> = [];
    for (const u of tree.unions) {
      const kids = u.childrenIds
        .filter((cid) => byId.has(cid))
        .map((cid) => ({ id: cid, r: byId.get(cid)!.r }));
      if (!kids.length) continue;
      groups.push({
        unionId: u.id,
        fromCouple: u.personBId ? [u.personAId, u.personBId] : [u.personAId],
        kids,
      });
    }
    return groups;
  }, [tree.unions, byId]);

  // ── household colours ────────────────────────────────────────────────────
  //
  // A ring shows the bloodline you were BORN into. A founding child's whole
  // line keeps that branch colour; anyone who married in wears the in-law
  // blue. So the two people inside a marriage never match by accident, and a
  // couple's mixed rings state exactly who brought the line.
  const accentOf = useMemo(() => {
    const out = new Map<string, number>();
    const seen = new Set<string>();
    const kids = new Set<string>();
    for (const u of tree.unions) for (const c of u.childrenIds) kids.add(c);

    // The founders are gold. Each of their children FOUNDS A BRANCH, and every
    // descendant of that child — blood and in-law alike — wears the branch
    // colour. That is what makes a household read as one family and lets two
    // neighbouring households differ, which a single inherited bloodline could
    // never do: every descendant would have come out the same colour.
    const queue: Array<{ id: string; idx: number }> = [];
    if (rootUnion) {
      queue.push({ id: rootUnion.personAId, idx: 0 });
      if (rootUnion.personBId) queue.push({ id: rootUnion.personBId, idx: 1 });
    }
    const rootKids = rootUnion
      ? sortChildIdsByBirthYear(rootUnion.childrenIds, new Map(tree.people.map((p) => [p.id, p])))
      : [];
    rootKids.forEach((cid, i) => queue.push({ id: cid, idx: i + 1 }));

    while (queue.length) {
      const { id, idx } = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      out.set(id, idx);
      const u = tree.unions.find((x) => x.personAId === id || x.personBId === id);
      if (!u) continue;
      const born = [u.personAId, u.personBId].find((x) => x && kids.has(x)) ?? u.personAId;
      if (born !== id) continue; // only the blood partner walks the line down
      for (const c of u.childrenIds) queue.push({ id: c, idx });
    }
    // everyone still unclaimed married in: their own colour, not the clan's
    for (const p of tree.people) if (!out.has(p.id)) out.set(p.id, -1);
    return out;
  }, [tree, rootUnion]);

  // ── layout ───────────────────────────────────────────────────────────────
  //
  // A tidy tree folded into a constellation — not a ring chart.
  //
  // Every couple is a UNIT: the pair sits side by side with the marriage bar
  // between them, the unit's children sit in a row underneath, and a child who
  // is married carries its own unit (that child + spouse + their children) as
  // one block. Blocks are laid out bottom-up as rectangles, then a cluster is
  // placed once: beside its brothers when the sky is wide enough, otherwise
  // stacked under them. Because nothing has to share a circle, a branch of nine
  // can spread wide while a branch of one stays narrow, which is the whole
  // reason the old ring layout needed five fixed radii to hold the clan.
  //
  // The sphere around a couple is fitted to that block at the end, so it
  // encloses the pair AND their descendants — the reference's cue that a
  // household is one thing.
  const layout = useCallback(
    (cx: number, cy: number, aspect: { x: number; y: number }) => {
      void aspect;
      const pos = new Map<string, { x: number; y: number }>();
      const ringOf = new Map<string, number>();
      const unionOfChild = new Map<string, string>();
      const membersOfUnion = new Map<string, string[]>();

      nodeScale = Math.max(0.46, Math.min(1, size.w / 940));
      /** the width the tree is allowed to spread to before it wraps a row */
      const SKY_W = Math.max(300, (size.w - 110) / nodeScale);

      const unitsOf = (pid: string) =>
        tree.unions.filter((u) => u.personAId === pid || u.personBId === pid);

      const seen = new Set<string>();
      /** every household in the clan, biggest first — each gets a sphere */
      const households: Array<{ unionId: string; accent: number; ids: string[] }> = [];
      const unionFor = (pid: string) =>
        unitsOf(pid).find((u) => {
          const other = u.personAId === pid ? u.personBId : u.personAId;
          if (!other) return true;
          // the couple the person is a MEMBER of: they married into it
          return !seen.has(u.id);
        }) ?? null;

      interface Block {
        w: number;
        h: number;
        /** write absolute positions for every person in this subtree */
        place: (x: number, y: number) => void;
        /** every medallion, so the sphere can be fitted to them */
        nodes: Array<{ id: string; gen: number }>;
        unionId: string | null;
        accent: number;
      }

      const build = (union: TreeUnion, gen: number, skyW: number): Block => {
        if (seen.has(union.id)) {
          return { w: 0, h: 0, place: () => {}, nodes: [], unionId: null, accent: 0 };
        }
        seen.add(union.id);

        const r = nodeRadiusOf(gen);
        const rChild = nodeRadiusOf(gen + 1);
        const persons = [union.personAId, union.personBId].filter(
          (id): id is string => Boolean(id) && peopleById.has(id)
        );
        const accent = accentOf.get(persons[0]) ?? 0;

        // the pair's own row: two medallions with COUPLE_GAP of clear sky
        // between their edges (a centre distance would have them touching)
        const coupleW = persons.length === 2 ? 2 * r + COUPLE_GAP : r * 2;

        const kids = sortChildIdsByBirthYear(union.childrenIds, peopleById).filter((c) =>
          peopleById.has(c)
        );

        const blocks: Block[] = [];
        const leaves: string[] = [];
        for (const cid of kids) {
          const cu = unionFor(cid);
          if (cu) {
            const b = build(cu, gen + 1, skyW);
            if (b.nodes.length) {
              unionOfChild.set(cid, cu.id);
              blocks.push(b);
              continue;
            }
          }
          leaves.push(cid);
        }

        // a childless-by-marriage child still gets a medallion
        const leafNodes = leaves.map((id) => ({ id, gen: gen + 1 }));

        // ── how the children are arranged ────────────────────────────────
        //
        // Side by side is the truth of a generation, but it is also what made
        // a five-branch clan render as a flat strip on a phone. When the row
        // would be wider than the sky is wide, the children are packed into
        // several rows instead — same birth order, row by row, so reading order
        // survives. Desktop keeps one long row.

        interface Cell {
          w: number;
          h: number;
          node?: string;
          block?: Block;
        }
        const order: Cell[] = ([
          ...blocks.map((b): Cell => ({ w: b.w, h: b.h, block: b })),
          ...leafNodes.map((n): Cell => ({ w: rChild * 2, h: rChild * 2, node: n.id })),
        ] as Cell[]).sort((a, b) => {
          const ka = a.node ?? a.block?.nodes[0]?.id ?? "";
          const kb = b.node ?? b.block?.nodes[0]?.id ?? "";
          return kids.indexOf(ka) - kids.indexOf(kb);
        });

        const oneRowW =
          order.reduce((s2, it) => s2 + it.w, 0) + SIB_GAP * Math.max(0, order.length - 1);

        // greedy row breaking, in birth order
        const packed: Cell[][] = [];
        if (oneRowW <= skyW || order.length <= 1) {
          if (order.length) packed.push(order);
        } else {
          let cur: Cell[] = [];
          let curW = 0;
          for (const it of order) {
            const add = cur.length ? SIB_GAP : 0;
            if (cur.length && curW + add + it.w > skyW) {
              packed.push(cur);
              cur = [];
              curW = 0;
            }
            cur.push(it);
            curW += (cur.length > 1 ? SIB_GAP : 0) + it.w;
          }
          if (cur.length) packed.push(cur);
        }

        const rowWidths = packed.map(
          (row) => row.reduce((s2, it) => s2 + it.w, 0) + SIB_GAP * Math.max(0, row.length - 1)
        );
        const rowHeights = packed.map((row) => row.reduce((m, it) => Math.max(m, it.h), 0));

        const itemsW = rowWidths.length ? Math.max(...rowWidths) : 0;
        const itemsH =
          rowHeights.reduce((a, b) => a + b, 0) +
          ROW_GAP * Math.max(0, rowHeights.length - 1);
        const w = Math.max(coupleW, itemsW);
        const h = 2 * r + (packed.length ? ROW_GAP + itemsH : 0);

        const nodes = [...persons.map((id) => ({ id, gen })), ...leafNodes];
        for (const b of blocks) nodes.push(...b.nodes);

        const place = (x: number, y: number) => {
          const centreY = y + r; // top of the block is the pair's medallion top
          const firstX = x + (w - coupleW) / 2;
          if (persons.length === 2) {
            pos.set(persons[0], { x: firstX + r, y: centreY });
            pos.set(persons[1], { x: firstX + r + COUPLE_GAP + 2 * r, y: centreY });
          } else if (persons.length === 1) {
            pos.set(persons[0], { x: x + w / 2, y: centreY });
          }
          for (const id of persons) ringOf.set(id, gen);
          membersOfUnion.set(union.id, persons);

          if (!packed.length) return;

          let rowTop = y + 2 * r + ROW_GAP;
          packed.forEach((row, ri) => {
            const rh = rowHeights[ri];
            const rw = rowWidths[ri];
            let cursor = x + (w - rw) / 2;
            for (const it of row) {
              if (it.block) {
                it.block.place(cursor + (it.w - it.block.w) / 2, rowTop + (rh - it.h) / 2);
              } else if (it.node) {
                pos.set(it.node, { x: cursor + it.w / 2, y: rowTop + rh / 2 });
                ringOf.set(it.node, gen + 1);
              }
              cursor += it.w + SIB_GAP;
            }
            rowTop += rh + ROW_GAP;
          });
        };

        return { w, h, place, nodes, unionId: union.id, accent };
      };

      interface Cluster {
        w: number;
        h: number;
        place: (x: number, y: number) => void;
        nodes: Array<{ id: string; gen: number }>;
        unionId: string;
        accent: number;
      }

      /** build the tree at a given width budget and place every cluster */
      const runAt = (sky: number) => {
        seen.clear();
        households.length = 0;
        unionOfChild.clear();
        membersOfUnion.clear();
        pos.clear();
        ringOf.clear();

        const clusters: Cluster[] = [];
        if (rootUnion) {
          const rootBlock = build(rootUnion, 0, sky);
          clusters.push({
            w: rootBlock.w,
            h: rootBlock.h,
            place: (x, y) => rootBlock.place(x, y),
            nodes: rootBlock.nodes,
            unionId: rootBlock.unionId ?? rootUnion.id,
            accent: rootBlock.accent,
          });
        }

        // anyone the traversal missed gets their own single cluster
        const placed = new Set<string>();
        for (const c of clusters) for (const n of c.nodes) placed.add(n.id);
        for (const p of tree.people) {
          if (placed.has(p.id) || !byId.has(p.id)) continue;
          const r = byId.get(p.id)!.r;
          clusters.push({
            w: r * 2,
            h: r * 2,
            place: (x, y) => {
              pos.set(p.id, { x: x + r, y: y + r });
              ringOf.set(p.id, 1);
            },
            nodes: [{ id: p.id, gen: 1 }],
            unionId: `solo-${p.id}`,
            accent: accentOf.get(p.id) ?? 0,
          });
        }

        const CLUSTER_GAP_X = 90;
        const CLUSTER_GAP_Y = 110;
        const widest = clusters.reduce((m, c) => Math.max(m, c.w), 1);
        const totalW =
          clusters.reduce((s2, c) => s2 + c.w, 0) + CLUSTER_GAP_X * (clusters.length - 1);
        const totalH = clusters.reduce((s2, c) => s2 + c.h, 0);
        const ratio = size.w / Math.max(1, size.h);
        const rowWidth = Math.max(
          widest,
          Math.sqrt(totalW * totalH * Math.max(0.4, Math.min(2.6, ratio)))
        );

        const rows: Cluster[][] = [];
        let row: Cluster[] = [];
        let rowW = 0;
        for (const c of clusters) {
          const add = row.length ? CLUSTER_GAP_X : 0;
          if (row.length && rowW + add + c.w > rowWidth) {
            rows.push(row);
            row = [];
            rowW = 0;
          }
          row.push(c);
          rowW += (row.length > 1 ? CLUSTER_GAP_X : 0) + c.w;
        }
        if (row.length) rows.push(row);

        const rowHs = rows.map((r2) => r2.reduce((m, c) => Math.max(m, c.h), 0));
        const sheetH =
          rowHs.reduce((a, b) => a + b, 0) + CLUSTER_GAP_Y * Math.max(0, rows.length - 1);

        let y = cy - sheetH / 2;
        rows.forEach((r2, ri) => {
          const rw =
            r2.reduce((s2, c) => s2 + c.w, 0) + CLUSTER_GAP_X * Math.max(0, r2.length - 1);
          let x = cx - rw / 2;
          for (const c of r2) {
            c.place(x, y + (rowHs[ri] - c.h) / 2);
            x += c.w + CLUSTER_GAP_X;
          }
          y += rowHs[ri] + CLUSTER_GAP_Y;
        });
      };

      /**
       * The true extent of the drawing.
       *
       * Medallions alone are not the picture: every node carries a name below
       * it, every couple a year badge above it, and every household a halo
       * wider than its medallions. Fitting to medallions only is what let the
       * founder halo and the outer names fall off the top and bottom edges.
       */
      const contentBox = () => {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        const bump = (x: number, y: number) => {
          x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        };
        for (const n of nodes) {
          const q = pos.get(n.id);
          if (!q) continue;
          const halfLabel =
            (firstWord(n.person.fullName).length * 8.4 * Math.max(0.82, nodeScale)) / 2;
          // Clearances are the ones the drawing actually uses: the name hangs
          // ~15px below the medallion and is ~18px tall. The year pill rides
          // the marriage bar, so it sits inside the couple's own row and needs
          // no headroom.
          bump(q.x - Math.max(n.r, halfLabel) - 4, q.y - n.r - 6);
          bump(q.x + Math.max(n.r, halfLabel) + 4, q.y + n.r + 33);
        }
        for (const ids of membersOfUnion.values()) {
          const pts = ids.map((id) => pos.get(id)).filter(Boolean) as Array<{ x: number; y: number }>;
          if (pts.length < 2) continue;
          const xs = pts.map((q) => q.x);
          const ys = pts.map((q) => q.y);
          const r = byId.get(ids[0])?.r ?? 30;
          const rad = (Math.max(...xs) - Math.min(...xs)) / 2 + r * 1.75 + 6;
          bump((Math.min(...xs) + Math.max(...xs)) / 2 - rad, (Math.min(...ys) + Math.max(...ys)) / 2 - rad);
          bump((Math.min(...xs) + Math.max(...xs)) / 2 + rad, (Math.min(...ys) + Math.max(...ys)) / 2 + rad);
        }
        return { x0, x1, y0, y1 };
      };

      // The install banner floats over the bottom of the canvas on narrow
      // screens, and the search/zoom pills over the top on all of them. Fit to
      // what is actually visible, not to the raw rectangle.
      const topInset = 64;
      const bottomInset = size.w < 520 ? 168 : 34;

      /** how big the finished map can be drawn in this canvas */
      const fitZoom = () => {
        const c = contentBox();
        const w = Math.max(1, c.x1 - c.x0);
        const h = Math.max(1, c.y1 - c.y0);
        return Math.min((size.w - 40) / w, (size.h - topInset - bottomInset) / h);
      };

      // ── choose the packing that lets the map be drawn BIGGEST ───────────
      //
      // Fitting a wide sheet into a narrow canvas shrinks everything to fit
      // the width: a five-branch clan on a phone came out at 0.35x, a smudge
      // in the middle of the screen. A squarer sheet fits at a higher zoom, so
      // the wrap width is chosen by measurement — try a few budgets, keep the
      // one with the best fit.
      const budgets = [
        SKY_W,
        SKY_W * 0.78,
        SKY_W * 0.6,
        SKY_W * 0.46,
        SKY_W * 0.34,
        SKY_W * 0.24,
      ];
      let bestSky = SKY_W;
      let bestZoom = -1;
      for (const b of budgets) {
        runAt(b);
        const z = fitZoom();
        if (z > bestZoom * 1.01) {
          bestZoom = z;
          bestSky = b;
        }
      }
      runAt(bestSky);

      // ── legibility pass: names are canvas, not decoration ────────────────
      //
      // A tidy tree puts a couple 46px apart, which is narrower than two first
      // names, so every pair's labels collided and read as one word
      // ("AntonioClara"). Cousins collide too when one is called Christopher
      // and the next Ed. Rather than guess at padding, measure each label, find
      // the boxes that intersect, and push the row apart until they no longer
      // do. Rows move horizontally only, so descent lines and generations stay
      // where they were.
      const labelWidth = (n: (typeof nodes)[number]) =>
        (firstWord(n.person.fullName).length * 8.4 + 10) * Math.max(0.82, nodeScale);

      // Boxes the tidy tree does not know about: the name under every
      // medallion, and the year pill above every couple. The pass below moves
      // whole rows apart until none of them intersect — medallions included.
      type Item = { id: string; x: number; y: number; w: number; h: number };
      const items = (): Item[] => {
        const out: Item[] = [];
        for (const n of nodes) {
          const q = pos.get(n.id);
          if (!q) continue;
          out.push({ id: `m:${n.id}`, x: q.x, y: q.y, w: n.r * 2, h: n.r * 2 });
          out.push({
            id: `l:${n.id}`,
            x: q.x,
            y: q.y + n.r + 15 * Math.max(0.8, nodeScale),
            w: labelWidth(n),
            h: 18 * Math.max(0.82, nodeScale),
          });
        }
        return out;
      };

      for (let pass = 0; pass < 26; pass++) {
        const all = items();
        // only boxes whose vertical extents actually overlap can collide, so
        // bucket by y first — at 75 members the naive n^2 walk is too slow
        all.sort((a, b) => a.y - b.y);
        let moved = false;
        for (let i = 0; i < all.length; i++) {
          const A = all[i];
          for (let j = i + 1; j < all.length; j++) {
            const B = all[j];
            if (B.y - B.h / 2 > A.y + A.h / 2 + 2) break; // sorted: nothing below can overlap
            const ox = (A.w + B.w) / 2 + 4 - Math.abs(B.x - A.x);
            const oy = (A.h + B.h) / 2 + 8 - Math.abs(B.y - A.y);
            if (ox <= 0 || oy <= 0) continue;
            // rows move horizontally: that is the axis a tidy tree leaves free
            const dir = B.x >= A.x ? 1 : -1;
            const moveNode = (id: string, dx: number) => {
              const q = pos.get(id);
              if (q) q.x += dx;
            };
            const applyTo = (item: Item, dx: number) => {
              const [kind, ...rest] = item.id.split(":");
              if (kind === "m" || kind === "l") moveNode(rest.join(":"), dx);
              else for (const id of rest[0].split("-")) moveNode(id, dx);
            };
            const shift = (ox / 2 + 0.4) * dir;
            applyTo(A, -shift);
            applyTo(B, shift);
            moved = true;
          }
        }
        if (!moved) break;
      }

      posRef.current = pos;
      contentBoxRef.current = contentBox();
      ringRef.current = ringOf;
      unionMembersRef.current = membersOfUnion;
      clustersRef.current = households.sort((a, b) => b.ids.length - a.ids.length);
    },
    [nodes, peopleById, rootUnion, tree.unions, tree.people, byId, accentOf, size.w, size.h]
  );

  // measure
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(280, r.width), h: Math.max(320, r.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // lay out + fit
  useEffect(() => {
    layout(0, 0, { x: 1, y: 1 });

    const { x0, x1, y0, y1 } = contentBoxRef.current;
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    // asymmetric: the search field and zoom pills float over the top of the
    // canvas, so a medallion fits under them or not at all
    const padSide = 20;
    const padTop = 64;
    const padBottom = size.w < 520 ? 168 : 34;
    const k = Math.min(
      2.4,
      (size.w - padSide * 2) / w,
      (size.h - padTop - padBottom) / h
    );
    setView({
      x: -((x0 + x1) / 2) * k,
      // centre the content in the area BELOW the controls
      y: -((y0 + y1) / 2) * k + (padTop - padBottom) / 2,
      k,
    });
  }, [layout, nodes, size.w, size.h, forceFitKey, fitKey]);

  // ── interaction ──────────────────────────────────────────────────────────
  const toGraph = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    return {
      x: (clientX - r.left - r.width / 2 - view.x) / view.k,
      y: (clientY - r.top - r.height / 2 - view.y) / view.k,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    // Pan only. A medallion dragged off its ring would leave its routed blood
    // line behind, and the ring IS the generation story this map tells.
    dragRef.current = { id: null, panning: true, lx: e.clientX, ly: e.clientY };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (d.panning) {
      const dx = e.clientX - d.lx;
      const dy = e.clientY - d.ly;
      d.lx = e.clientX;
      d.ly = e.clientY;
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
  };

  const endDrag = () => {
    dragRef.current = { id: null, panning: false, lx: 0, ly: 0 };
  };

  const matches = (id: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const p = peopleById.get(id);
    if (!p) return false;
    return (
      p.fullName.toLowerCase().includes(q) ||
      (p.nickname || "").toLowerCase().includes(q)
    );
  };

  const hoveredPerson = hovered ? peopleById.get(hovered) : undefined;

  return (
    <div
      ref={wrapRef}
      className="relative w-full overflow-hidden rounded-2xl border border-white/10 shadow-lg"
      style={{ height: "clamp(460px, 74vh, 780px)", backgroundColor: CANVAS_BG }}
    >
      <svg
        ref={svgRef}
        className="block h-full w-full touch-none select-none"
        role="img"
        aria-label={`Family map: ${nodes.length} members across ${Math.max(...nodes.map((n) => n.gen)) + 1} generations, arranged as concentric rings`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={(e) => {
          e.preventDefault();
          const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
          setView((v) => ({ ...v, k: Math.min(4, Math.max(0.35, v.k * f)) }));
        }}
      >
        <defs>
          {/* Obsidian: a hairline grid and a vignette, both near-invisible so
              the two link kinds still read without a legend */}
          <pattern
            id="fm-grid"
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke={GRID_LINE} strokeWidth="1" />
          </pattern>
          <radialGradient id="fm-vignette" cx="50%" cy="45%" r="78%">
            <stop offset="0%" stopColor="#242424" stopOpacity="0.3" />
            <stop offset="55%" stopColor="#1c1c1c" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#101010" stopOpacity="0.88" />
          </radialGradient>
          {/* one filled sphere per household, tinted by bloodline */}
          {ACCENTS.map((c, i) => (
            <radialGradient key={`sphere-${i}`} id={`fm-sphere-${i}`} cx="50%" cy="38%" r="62%">
              <stop offset="0%" stopColor={c} stopOpacity="0.11" />
              <stop offset="62%" stopColor={c} stopOpacity="0.07" />
              <stop offset="100%" stopColor={c} stopOpacity="0.02" />
            </radialGradient>
          ))}
          <filter id="glow-sphere" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {/* one bloom filter per accent, so glow always matches the ring */}
          {ACCENTS.map((_, i) => (
            <filter key={`glow-${i}`} id={`glow-a${i}`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation={i === ACCENTS.length - 1 ? 6 : 7} result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          ))}
          <filter id="glow-blood" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="2.6" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* full-bleed background, in screen space so it never pans away */}
        <rect
          x={-size.w}
          y={-size.h}
          width={size.w * 3}
          height={size.h * 3}
          fill={CANVAS_BG}
          pointerEvents="none"
        />
        <rect
          x={-size.w}
          y={-size.h}
          width={size.w * 3}
          height={size.h * 3}
          fill="url(#fm-grid)"
          pointerEvents="none"
        />
        <rect
          x={-size.w}
          y={-size.h}
          width={size.w * 3}
          height={size.h * 3}
          fill="url(#fm-vignette)"
          pointerEvents="none"
        />
        {/* faint dust motes — the reference's sky is not perfectly empty */}
        <g aria-hidden pointerEvents="none" opacity="0.55">
          {DUST.map((d, i) => (
            <circle
              key={`dust-${i}`}
              cx={d.x * size.w}
              cy={d.y * size.h}
              r={d.r}
              fill={d.blue ? DUST_BLUE : DUST_GOLD}
              opacity={d.o}
            />
          ))}
        </g>

        <g transform={`translate(${size.w / 2 + view.x} ${size.h / 2 + view.y}) scale(${view.k})`}>
          {/* household spheres — a dim glowing circle around each couple and
              everything descending from them, tinted by bloodline */}
          <g aria-hidden pointerEvents="none">
            {unionMembersRef.current.size === 0
              ? null
              : [...unionMembersRef.current.entries()].map(([unionId, ids]) => {
                  const pts = ids
                    .map((id) => posRef.current.get(id))
                    .filter((p): p is { x: number; y: number } => Boolean(p));
                  if (pts.length < 2) return null;
                  const xs = pts.map((p) => p.x);
                  const ys = pts.map((p) => p.y);
                  const r = byId.get(ids[0])?.r ?? 30;
                  // The halo wraps the COUPLE — partner to partner plus a
                  // generous margin — not the whole subtree. Wrapped around
                  // every descendant it swallowed its own children's households
                  // and ten of them turned the canvas into overlapping hoops.
                  const cx0 = (Math.min(...xs) + Math.max(...xs)) / 2;
                  const cy0 = (Math.min(...ys) + Math.max(...ys)) / 2;
                  const rad = (Math.max(...xs) - Math.min(...xs)) / 2 + r * 1.75;
                  // the household belongs to whichever partner was born into
                  // the clan, so an in-law never repaints their spouse's sphere
                  const acc = ids
                    .map((id) => accentOf.get(id) ?? 0)
                    .find((a) => a >= 0) ?? 0;
                  const colour = accentColour(acc);
                  return (
                    <g key={`sphere-${unionId}`}>
                      <circle
                        cx={cx0}
                        cy={cy0}
                        r={rad}
                        fill={`url(#fm-sphere-${accentIndex(acc)})`}
                        stroke={colour}
                        strokeWidth={2.2}
                        strokeOpacity={0.42}
                        filter="url(#glow-sphere)"
                      />
                    </g>
                  );
                })}
          </g>

          {/* marriage bars — one glowing blue bar between partners, nothing else */}
          <g aria-hidden>
            {edges
              .filter((e) => e.kind === "spouse")
              .map((e) => {
                const a = posRef.current.get(e.source);
                const b = posRef.current.get(e.target);
                if (!a || !b) return null;
                const ra = byId.get(e.source)?.r ?? 14;
                const rb = byId.get(e.target)?.r ?? 14;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy) || 1;
                const ux = dx / len;
                const uy = dy / len;
                const start = { x: a.x + ux * ra, y: a.y + uy * ra };
                const end = { x: b.x - ux * rb, y: b.y - uy * rb };
                const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };

                const f = (n: number) => n.toFixed(1);
                return (
                  <g key={e.id}>
                    <path
                      d={`M${f(start.x)} ${f(start.y)}L${f(end.x)} ${f(end.y)}`}
                      stroke={SPOUSE}
                      strokeWidth={3.4}
                      strokeLinecap="round"
                      fill="none"
                      style={{ filter: `url(#glow-a${ACCENTS.length - 1})` }}
                    />
                  </g>
                );
              })}
          </g>

          {/* blood lines — the only saturated thing on the canvas */}
          <g aria-hidden>
            {bloodLooms.map((group) => {
              const partners = group.fromCouple
                .map((id) => posRef.current.get(id))
                .filter((p): p is { x: number; y: number } => Boolean(p));
              if (!partners.length) return null;

              // the loom: the union midpoint every descent in this family hangs from
              const ox = partners.reduce((s, p) => s + p.x, 0) / partners.length;
              const oy = partners.reduce((s, p) => s + p.y, 0) / partners.length;

              const f = (n: number) => n.toFixed(1);

              const dim =
                Boolean(query.trim()) &&
                !group.kids.some((k) => matches(k.id)) &&
                !group.fromCouple.some((id) => matches(id));

              return (
                <g key={group.unionId} opacity={dim ? 0.08 : 1}>
                  {group.kids.map((k) => {
                    const c = posRef.current.get(k.id);
                    if (!c) return null;
                    // Straight descent. Because each couple is seated exactly
                    // on its wedge's mid angle and every child lives inside
                    // that same wedge, this line cannot leave the family's own
                    // sector — so it never cuts across another branch. Elbows
                    // and corridor arcs both looked fine on paper and then
                    // swept the canvas at real clan width.
                    const dx = c.x - ox;
                    const dy = c.y - oy;
                    const len = Math.hypot(dx, dy) || 1;
                    const ex = c.x - (dx / len) * (k.r + 1.5);
                    const ey = c.y - (dy / len) * (k.r + 1.5);
                    // A gentle S-curve, not a straight chord: the reference's
                    // descent lines leave the couple straight down and arrive
                    // at the child straight down, which is what makes a wide
                    // family read as an arc of its own rather than as a bundle
                    // of rays crossing its cousins.
                    const spanY = ey - oy;
                    const c1y = oy + spanY * 0.42;
                    const c2y = ey - spanY * 0.42;
                    return (
                      <path
                        key={k.id}
                        d={`M${f(ox)} ${f(oy)}C${f(ox)} ${f(c1y)} ${f(ex)} ${f(c2y)} ${f(ex)} ${f(ey)}`}
                        fill="none"
                        stroke={BLOOD}
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.85}
                        style={{ filter: "url(#glow-blood)" }}
                      />
                    );
                  })}
                  {/* where two bloodlines intersect, the kernel goes blue */}
                  {(() => {
                    const accs = group.fromCouple.map((id) => accentOf.get(id) ?? 0);
                    const split = new Set(accs).size > 1;
                    return (
                      <circle
                        cx={ox}
                        cy={oy}
                        r={4}
                        fill={split ? SPOUSE : BLOOD}
                        opacity={1}
                        style={{
                          filter: `url(#glow-${split ? "blue" : "blood"})`,
                        }}
                      />
                    );
                  })()}
                </g>
              );
            })}
          </g>

          {/* avatars */}
          <g>
            {nodes.map((n) => {
              const p = posRef.current.get(n.id);
              if (!p) return null;
              const hit = matches(n.id);
              const isHover = hovered === n.id;
              const deceased = Boolean(n.person.died);
              return (
                <g
                  key={n.id}
                  data-node-id={n.id}
                  transform={`translate(${p.x} ${p.y})`}
                  opacity={hit ? 1 : 0.12}
                  style={{ cursor: onPersonClick ? "pointer" : "grab" }}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered((h) => (h === n.id ? null : h))}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered((h) => (h === n.id ? null : h))}
                  onClick={() => onPersonClick?.(n.id)}
                  tabIndex={0}
                  role={onPersonClick ? "button" : undefined}
                  aria-label={`${n.person.fullName}${n.person.nickname ? `, “${n.person.nickname}”` : ""}${deceased ? ", in memoriam" : ""}`}
                >
                  {(() => {
                    // Obsidian node: dark disc, luminous generation ring, the
                    // photo or initials inside, and the name in italic beneath
                    // — the reference draws names, and with avatars this large
                    // a bare monogram is not enough to read a clan.
                    const acc = accentColour(accentOf.get(n.id) ?? 0);
                    const ring = isHover ? "#ffffff" : acc;
                    return (
                      <>
                        <circle r={n.r} fill="#23252b" stroke="none" />
                        {n.person.photoUrl ? (
                          <image
                            href={n.person.photoUrl}
                            x={-n.r + 2}
                            y={-n.r + 2}
                            width={(n.r - 2) * 2}
                            height={(n.r - 2) * 2}
                            clipPath={`circle(${n.r - 2}px at ${n.r - 2}px ${
                              n.r - 2
                            }px)`}
                            preserveAspectRatio="xMidYMid slice"
                          />
                        ) : (
                          <text
                            fontSize={Math.max(10, n.r * 0.62)}
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill={INK}
                            fontWeight={600}
                            opacity={0.92}
                          >
                            {initialsOf(n.person.fullName)}
                          </text>
                        )}
                        <circle
                          r={n.r}
                          fill="none"
                          stroke={ring}
                          strokeWidth={isHover ? 3.6 : 3}
                          opacity={isHover ? 1 : 0.95}
                          style={{ filter: `url(#glow-${accentGlow(accentOf.get(n.id) ?? 0)})` }}
                        />
                        <text
                          // The founding pair sit side by side at the hub and
                          // their names are wider than the gap between them, so
                          // each label is pushed OUTWARD from the marriage
                          // midpoint rather than nudged a few pixels.
                          x={n.gen === 0 ? (p.x < 0 ? -18 : 18) : 0}
                          // names sit under the medallion; the year pill floats
                          // above it, so the two never compete for the same band
                          y={n.r + (n.gen === 0 ? 19 : 15) * Math.max(0.8, nodeScale)}
                          fill={INK}
                          fontSize={(n.gen === 0 ? 15 : 16) * Math.max(0.82, nodeScale)}
                          fontStyle="italic"
                          fontFamily="var(--font-script, 'Segoe Script', 'Bradley Hand', cursive)"
                          style={{
                            paintOrder: "stroke",
                            stroke: CANVAS_BG,
                            strokeWidth: 4,
                            strokeLinejoin: "round",
                          }}
                        >
                          {firstWord(n.person.fullName)}
                        </text>
                      </>
                    );
                  })()}

                  {/* memorial badge: fixed size, drawn in graph units */}
                  {deceased && (
                    <g transform={`translate(${n.r * 0.72} ${n.r * 0.72})`}>
                      <MourningBadge size={Math.max(11, n.r * 0.52)} />
                    </g>
                  )}
                </g>
              );
            })}
          </g>

          {/* marriage years, drawn last so a medallion can never paint over
              them. The pill sits ON the bar in the gap between the partners,
              which is the one place in a tidy tree that is always empty. */}
          <g aria-hidden>
            {edges
              .filter((e) => e.kind === "spouse" && e.marriedYear)
              .map((e) => {
                const a = posRef.current.get(e.source);
                const b = posRef.current.get(e.target);
                if (!a || !b) return null;
                return (
                  <g key={`year-${e.id}`} transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})`}>
                    <rect
                      x={-BADGE_W / 2}
                      y={-BADGE_H / 2}
                      width={BADGE_W}
                      height={BADGE_H}
                      rx={8.5}
                      fill="#141418"
                      stroke={SPOUSE}
                      strokeWidth={1.2}
                      opacity={0.96}
                    />
                    <text
                      y={3.6}
                      fontSize={10}
                      fontWeight={700}
                      textAnchor="middle"
                      fill={SPOUSE}
                    >
                      {e.marriedYear}
                    </text>
                  </g>
                );
              })}
          </g>
        </g>
      </svg>

      {/* hover / focus label — the only place a name appears */}
      {hoveredPerson && (
        <div className="pointer-events-none absolute bottom-3 left-3 max-w-[70%] rounded-xl border border-white/15 bg-[#1c1c20]/95 px-3 py-2 shadow-lg backdrop-blur">
          <p className="text-xs font-bold text-[#f5b041]">{hoveredPerson.fullName}</p>
          <p className="text-[11px] text-[#9a9aa2]">
            {hoveredPerson.nickname ? `“${hoveredPerson.nickname}” · ` : ""}
            {[hoveredPerson.born, hoveredPerson.died].filter(Boolean).join("–") ||
              "years unknown"}
          </p>
        </div>
      )}

      {/* search */}
      <div className="absolute left-3 top-3">
        <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-[#7d7d86]">
          search
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a member…"
          aria-label="Find a member"
          className="w-44 rounded-full border border-white/15 bg-white/5 py-1.5 pl-8 pr-3 text-[12px] text-[#e4e4e7] placeholder:text-white/35 focus:border-[#4ea8de] focus:outline-none"
        />
      </div>

      {/* zoom controls — stacked clear of the search field on narrow screens */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-1.5 py-1 shadow-xs backdrop-blur">
        <button
          type="button"
          onClick={() => setView((v) => ({ ...v, k: Math.min(4, v.k * 1.18) }))}
          aria-label="Zoom in"
          className="rounded-full p-1.5 text-[#e4e4e7] hover:bg-white/10"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
        </button>
        <button
          type="button"
          onClick={() => setView((v) => ({ ...v, k: Math.max(0.35, v.k / 1.18) }))}
          aria-label="Zoom out"
          className="rounded-full p-1.5 text-[#e4e4e7] hover:bg-white/10"
        >
          <span className="material-symbols-outlined text-[18px]">remove</span>
        </button>
        <button
          type="button"
          onClick={() => setFitKey((k) => k + 1)}
          className="rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#e4e4e7] hover:bg-white/10"
        >
          Fit
        </button>
      </div>

      <p className="pointer-events-none absolute bottom-3 right-3 hidden text-[10px] text-white/30 sm:block">
        drag to pan · scroll to zoom · hover for a name
      </p>
    </div>
  );
}
