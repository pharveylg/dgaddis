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
const CANVAS_BG = "#f7f5f0"; // off-white paper
const GRID_LINE = "#e6e2d9"; // very light grey hairlines
const BLOOD = "#d3453c"; // biological descent
const SPOUSE = "#3b82f6"; // marriage — the line between partners
const INK = "#3b3733"; // names
const INK_DIM = "#8a8378";

/**
 * Household accents, indexed by BLOODLINE — not by generation.
 *
 * A family of ten in-laws would otherwise wear ten different ring colours and
 * read as ten unrelated families. Colour is INHERITED: a child takes the
 * colour of the parent whose line they descend from, and so does anyone who
 * marries that child. That is why descendants can sit outside a household's
 * sphere and still be recognisably part of it.
 */
const BLOODLINE_ACCENT = ["#e09b28", "#7c5cd6", "#3fa165", "#d4568f", "#2a9d8f"];
/** anyone born outside the clan — the ring says "married in" at a glance */
const IN_LAW_ACCENT = "#3b82f6";
/** every ring colour in index order; the in-law blue always sits last */
const ACCENTS = [...BLOODLINE_ACCENT, IN_LAW_ACCENT];
const accentIndex = (idx: number) =>
  idx < 0 ? ACCENTS.length - 1 : idx % BLOODLINE_ACCENT.length;
const accentColour = (idx: number) => ACCENTS[accentIndex(idx)];
const accentGlow = (idx: number) => `a${accentIndex(idx)}`;

/** Node radius per generation — founders read biggest. */
const NODE_RADIUS = [42, 35, 30, 26, 23, 21];
/** Clear gap between two partners, holding the marriage bar. */
/**
 * Clear paper between the two medallions of a couple. It only has to hold the
 * year, which is drawn centred just under the marriage line, so it stays tight
 * — a tight couple is what keeps its sphere compact.
 */
const COUPLE_GAP = 44;
/** Horizontal space between two sibling medallions. */
const SIB_GAP = 70; /** wide enough that two neighbouring household spheres clear each other */
/** Minimum surface-to-surface clearance between any two medallions. */
const NODE_PAD = 7;
/**
 * How far a couple's sphere stands outside their medallions.
 *
 * Small on purpose. The halo's job is to say "these two are a household", not
 * to enclose a branch: descendants sit OUTSIDE the sphere and simply inherit
 * its colour. A compact halo is what lets a real clan be drawn without the
 * hoops colliding.
 */
const SPHERE_MARGIN = 3;
/**
 * Vertical space between one row of a cluster and the next.
 *
 * Budgeted from the spheres, not guessed: a halo stands `r + SPHERE_MARGIN + 4`
 * above and below its couple, so two consecutive rows need the sum of those
 * before they can start. Anything less and the halos overlap — which is exactly
 * what they did at the old 38px.
 */
const ROW_GAP = 34;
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
  /**
   * What the pointer is doing: panning the canvas, or dragging one medallion.
   * Obsidian's graph lets you push nodes around and keeps everything else
   * live, so a dragged person stays where you drop them and every line that
   * touches them follows.
   */
  const dragRef = useRef({
    id: null as string | null,
    panning: false,
    lx: 0,
    ly: 0,
    moved: false,
  });
  /** positions the user has placed by hand — kept across re-layouts */
  const pinnedRef = useRef(new Map<string, { x: number; y: number }>());
  /**
   * A drag that ends over a medallion still fires that medallion's click
   * afterwards. The drag flag is cleared by pointerup, so the click needs its
   * own latch, held until the next pointerdown.
   */
  const suppressClickRef = useRef(false);
  /** pointer position while dragging, to drive the magnet effect */
  const [dragging, setDragging] = useState<string | null>(null);
  /** bumped when a drag ends so the spring re-settles */
  const [settleKey, setSettleKey] = useState(0);

  // ── motion ───────────────────────────────────────────────────────────────
  //
  // Both of the map's animations are springs, not CSS keyframes: the layout
  // eases from wherever each medallion was to where it belongs, and letting go
  // of a medallion settles it back into the arrangement. A tween is driven from
  // one rAF loop so the paths, spheres and names all move as one body.
  const [tick, setTick] = useState(0);
  const [tweening, setTweening] = useState(false);
  const animRef = useRef<Map<string, { x: number; y: number }> | null>(null);

  /**
   * Reveal progress 0 → 1 on first paint, and a per-node stagger so the clan
   * blooms outward from the founders instead of appearing all at once. This is
   * the motion that makes an Obsidian graph feel like a graph rather than a
   * picture — nodes arrive, then the forces settle.
   */
  const revealRef = useRef(0);
  const animDrawnRef = useRef<Map<string, { x: number; y: number }> | null>(null);

  /** the camera itself is a spring — pan, zoom and fit all glide */
  const camTargetRef = useRef({ x: 0, y: 0, k: 1 });
  const camRef = useRef({ x: 0, y: 0, k: 1 });
  const loopRef = useRef<number | null>(null);

  /**
   * One animation loop for everything. Positions, the camera and the reveal
   * progress all advance on the same frame so links, halos and names never
   * disagree with each other mid-motion.
   */
  useEffect(() => {
    let raf = 0;
    let alive = true;
    const frame = () => {
      if (!alive) return;
      let busy = false;

      // 1. medallions
      if (animRef.current) {
        const start = animRef.current;
        const target = posRef.current;
        const next = new Map<string, { x: number; y: number }>();
        for (const [id, to] of target) {
          const from = start.get(id) ?? to;
          if (pinnedRef.current.has(id)) {
            // pinned: already where the user put it, so no spring applies
            next.set(id, posRef.current.get(id) ?? to);
            continue;
          }
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          if (Math.hypot(dx, dy) < 0.4) { next.set(id, to); continue; }
          next.set(id, { x: from.x + dx * 0.18, y: from.y + dy * 0.18 });
          busy = true;
        }
        animRef.current = busy ? next : null;
        animDrawnRef.current = next;
      }

      // 2. camera
      const cam = camRef.current;
      const ct = camTargetRef.current;
      const cdx = ct.x - cam.x, cdy = ct.y - cam.y, cdk = ct.k - cam.k;
      if (Math.abs(cdx) > 0.15 || Math.abs(cdy) > 0.15 || Math.abs(cdk) > 0.0004) {
        camRef.current = { x: cam.x + cdx * 0.18, y: cam.y + cdy * 0.18, k: cam.k + cdk * 0.18 };
        busy = true;
      }

      // 3. reveal
      if (revealRef.current < 1) {
        revealRef.current = Math.min(1, revealRef.current + 0.03);
        busy = true;
      }

      if (busy) {
        setTick((t) => t + 1);
        setView(camRef.current);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    loopRef.current = raf;
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, []);

  /**
   * Begin a tween. The medallions are drawn from posRef up to the moment a
   * tween starts; from then until it settles they are drawn from animRef, which
   * chases posRef. Layout changes and drops both arrive here.
   */
  const retarget = useCallback(() => {
    for (const [id, q] of pinnedRef.current) {
      if (posRef.current.has(id)) posRef.current.set(id, q);
    }
    const from = new Map<string, { x: number; y: number }>();
    for (const id of posRef.current.keys()) {
      const q = animRef.current?.get(id) ?? pinnedRef.current.get(id) ?? posRef.current.get(id);
      if (q) from.set(id, { x: q.x, y: q.y });
    }
    animRef.current = from;
    setTweening(true);
    setTick((t) => t + 1);
  }, []);


  /**
   * Per-node reveal, staggered by generation and then by position, so the clan
   * blooms out from the founders rather than switching on all at once.
   */
  const revealOf = (id: string, gen: number) => {
    const q = posRef.current.get(id);
    const spread = q ? Math.abs(q.x) / 900 + Math.abs(q.y) / 700 : 0;
    const delay = Math.min(0.55, gen * 0.13 + spread * 0.25);
    const t = Math.max(0, Math.min(1, (revealRef.current - delay) / 0.45));
    // ease-out cubic, no overshoot: nodes settle, they do not bounce
    return 1 - Math.pow(1 - t, 3);
  };

  /** where a medallion is actually being drawn right now */
  const drawnAt = useCallback(
    (id: string) => {
      void tick;
      const target = posRef.current.get(id);
      if (!target) return undefined;
      return (
        animDrawnRef.current?.get(id) ??
        pinnedRef.current.get(id) ??
        target
      );
    },
    [tick]
  );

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
    const kids = new Set<string>();
    for (const u of tree.unions) for (const c of u.childrenIds) kids.add(c);

    // The founders are gold. Each of their children FOUNDS A BRANCH and every
    // descendant of that child inherits the branch colour — blood children and
    // the people they marry alike. A child is coloured by its BLOOD parent,
    // never by the in-law, so a line keeps one colour however far it runs.
    if (rootUnion) {
      out.set(rootUnion.personAId, 0);
      if (rootUnion.personBId) out.set(rootUnion.personBId, 1);
      const rootKids = sortChildIdsByBirthYear(
        rootUnion.childrenIds,
        new Map(tree.people.map((p) => [p.id, p]))
      );
      const walk = (pid: string, idx: number) => {
        out.set(pid, idx);
        for (const u of tree.unions) {
          if (u.personAId !== pid && u.personBId !== pid) continue;
          const spouse = u.personAId === pid ? u.personBId : u.personAId;
          if (spouse && !out.has(spouse)) out.set(spouse, idx);
          // only the blood partner carries the colour down
          if (!kids.has(pid)) continue;
          for (const c of sortChildIdsByBirthYear(u.childrenIds, new Map(tree.people.map((p) => [p.id, p])))) {
            if (!out.has(c)) walk(c, idx);
          }
        }
      };
      rootKids.forEach((cid, i) => walk(cid, i + 1));
    }
    // anyone still unclaimed married in from outside: the in-law blue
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

        // The pair's own row. COUPLE_GAP is the clear paper between the two
        // medallion EDGES, so the block spans 4r + gap — the declared width and
        // the seat positions have to agree or every sphere is sized from a lie.
        const coupleW = persons.length === 2 ? 4 * r + COUPLE_GAP : r * 2;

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
              // Register the couple even when it is a SINGLE PARENT: Tala's
              // union has no spouse, but she still hangs from Marco's midpoint,
              // and forgetting that drew her as a disconnected orphan.
              unionOfChild.set(cid, cu.id);
              if (!membersOfUnion.has(cu.id)) {
                membersOfUnion.set(
                  cu.id,
                  [cu.personAId, cu.personBId].filter(
                    (id): id is string => Boolean(id) && peopleById.has(id)
                  )
                );
              }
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
            pos.set(persons[1], { x: firstX + 3 * r + COUPLE_GAP, y: centreY });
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
    camTargetRef.current = {
      x: -((x0 + x1) / 2) * k,
      // centre the content in the area BELOW the controls
      y: -((y0 + y1) / 2) * k + (padTop - padBottom) / 2,
      k,
    };
    retarget();
  }, [layout, nodes, size.w, size.h, forceFitKey, fitKey, retarget]);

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

  /**
   * Pointer down on empty paper pans; pointer down on a medallion drags that
   * person. Which one is decided here by hit-testing the event target, so a
   * drag never has to be cancelled after the fact.
   */
  const onPointerDown = (e: React.PointerEvent) => {
    suppressClickRef.current = false;
    const nodeEl = (e.target as Element).closest?.("[data-node-id]");
    const id = nodeEl?.getAttribute("data-node-id") ?? null;
    if (id) {
      setHovered(id);
      dragRef.current = { id, panning: false, lx: e.clientX, ly: e.clientY, moved: false };
    } else {
      dragRef.current = { id: null, panning: true, lx: e.clientX, ly: e.clientY, moved: false };
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    const dx = e.clientX - d.lx;
    const dy = e.clientY - d.ly;
    if (!dx && !dy) return;
    d.lx = e.clientX;
    d.ly = e.clientY;

    if (d.panning) {
      // a pan is 1:1 with the finger, so both the spring and its target move
      camRef.current = { ...camRef.current, x: camRef.current.x + dx, y: camRef.current.y + dy };
      camTargetRef.current = { ...camTargetRef.current, x: camTargetRef.current.x + dx, y: camTargetRef.current.y + dy };
      setView(camRef.current);
      return;
    }
    if (!d.id) return;

    // drag in graph space, not screen space: the medallion has to keep up with
    // the finger at any zoom level
    d.moved = true;
    // Move where the medallion is DRAWN, not where the layout wants it. During
    // a tween those differ, and reading the target made the first frames of a
    // drag snap back and the whole gesture feel dead.
    const p = drawnAt(d.id) ?? posRef.current.get(d.id);
    if (!p) return;
    const next = { x: p.x + dx / view.k, y: p.y + dy / view.k };
    posRef.current.set(d.id, next);
    pinnedRef.current.set(d.id, next);
    // write both frames: one is what the loop springs from, the other is what
    // is on screen this instant
    animRef.current?.set(d.id, next);
    animDrawnRef.current?.set(d.id, next);
    if (!dragging) setDragging(d.id);
    setTick((t) => t + 1);
  };

  const endDrag = (e?: React.PointerEvent) => {
    const d = dragRef.current;
    if (d.id && d.moved) {
      // drop it where it lies and let the spring settle everything around it
      suppressClickRef.current = true;
      setDragging(null);
      setSettleKey((k) => k + 1);
      retarget();
    } else if (d.id && e) {
      // A TAP. setPointerCapture() sends pointerup and click to the svg, so a
      // plain tap on a medallion would never reach the node's own onClick —
      // resolve it from the release coordinates instead.
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const hit = el?.closest?.("[data-node-id]")?.getAttribute("data-node-id");
      if (hit === d.id && !suppressClickRef.current) onPersonClick?.(d.id);
    }
    dragRef.current = { id: null, panning: false, lx: 0, ly: 0, moved: false };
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
      className="relative w-full overflow-hidden rounded-2xl border border-[#e3ded4] shadow-sm"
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
        onPointerCancel={() => endDrag()}
        onWheel={(e) => {
          e.preventDefault();
          const f = e.deltaY < 0 ? 1.12 : 1 / 1.12;
          const k = Math.min(4, Math.max(0.3, camTargetRef.current.k * f));
          camTargetRef.current = { ...camTargetRef.current, k };
        }}
      >
        <defs>
          {/* paper: a very light grey hairline grid, nothing else */}
          <pattern
            id="fm-grid"
            width="31"
            height="31"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 31 0 L 0 0 0 31" fill="none" stroke={GRID_LINE} strokeWidth="1" />
          </pattern>
          {/* one soft tint per household, barely there on paper */}
          {ACCENTS.map((c, i) => (
            <radialGradient key={`sphere-${i}`} id={`fm-sphere-${i}`} cx="50%" cy="38%" r="62%">
              <stop offset="0%" stopColor={c} stopOpacity="0.1" />
              <stop offset="70%" stopColor={c} stopOpacity="0.05" />
              <stop offset="100%" stopColor={c} stopOpacity="0.015" />
            </radialGradient>
          ))}
          {/* On paper a heavy bloom reads as a smudge, so the rings keep only
              a whisper of it — enough to feel lit, not enough to haze text. */}
          {ACCENTS.map((_, i) => (
            <filter key={`glow-${i}`} id={`glow-a${i}`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="1.6" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          ))}
          <filter id="glow-blood" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="1.1" result="b" />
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
        <g transform={`translate(${size.w / 2 + view.x} ${size.h / 2 + view.y}) scale(${view.k})`}>
          {/* household spheres — one small ring per couple.
              Deliberately COMPACT: the sphere marks the marriage, not the whole
              branch. Descendants live outside it and simply inherit its colour,
              which is why a busy clan stays legible instead of turning into a
              pile of overlapping hoops. The radius therefore depends only on
              the two medallions, and the couple gap is sized so two spheres on
              the same row can never touch. */}
          <g aria-hidden pointerEvents="none">
            {[...unionMembersRef.current.entries()].map(([unionId, ids]) => {
              if (!ids.length) return null;
              if (ids.length === 1) {
                // a single parent still owns a household: a circle around them
                const a = drawnAt(ids[0]);
                if (!a) return null;
                const r0 = byId.get(ids[0])?.r ?? 30;
                const acc1 = Math.max(0, accentOf.get(ids[0]) ?? 0);
                return (
                  <circle
                    key={`sphere-${unionId}`}
                    cx={a.x}
                    cy={a.y}
                    r={r0 + SPHERE_MARGIN + 2}
                    fill={`url(#fm-sphere-${accentIndex(acc1)})`}
                    stroke={accentColour(acc1)}
                    strokeWidth={1.6}
                    strokeOpacity={0.55}
                  />
                );
              }
              const a = drawnAt(ids[0]);
              const b = drawnAt(ids[1]);
              if (!a || !b) return null;
              const ra = byId.get(ids[0])?.r ?? 30;
              const rb = byId.get(ids[1])?.r ?? 30;
              const cx0 = (a.x + b.x) / 2;
              const cy0 = (a.y + b.y) / 2;
              // An ELLIPSE, not a circle: a circle big enough to contain two
              // medallions is taller than the medallions themselves, so ten of
              // them forced 200px rows and shrank the whole map. Squashing the
              // halo to the couple's own shape wraps them just as clearly and
              // needs a fraction of the height.
              // A STADIUM, not a circle or a plain ellipse: two equal rounded
              // ends joined by a straight middle follows the pair exactly, so
              // the halo hugs the couple without reserving the empty corners an
              // ellipse needs. That is what keeps every halo compact.
              const rad0 = Math.max(ra, rb) + SPHERE_MARGIN + 4;
              const halfSpan = Math.abs(a.x - b.x) / 2;
              const acc = ids.map((id) => accentOf.get(id) ?? -1).find((v) => v >= 0) ?? 0;
              const colour = accentColour(acc);
              const left = cx0 - halfSpan;
              const right = cx0 + halfSpan;
              const d = [
                `M${left} ${cy0 - rad0}`,
                `H${right}`,
                `A${rad0} ${rad0} 0 0 1 ${right} ${cy0 + rad0}`,
                `H${left}`,
                `A${rad0} ${rad0} 0 0 1 ${left} ${cy0 - rad0}`,
                "Z",
              ].join(" ");
              return (
                <path
                  key={`sphere-${unionId}`}
                  d={d}
                  fill={`url(#fm-sphere-${accentIndex(acc)})`}
                  stroke={colour}
                  strokeWidth={1.6}
                  strokeOpacity={0.55}
                />
              );
            })}
          </g>

          {/* marriage lines — one line between partners, year beneath it */}
          <g aria-hidden>
            {edges
              .filter((e) => e.kind === "spouse")
              .map((e) => {
                const a = drawnAt(e.source);
                const b = drawnAt(e.target);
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

                // In a couple the partners always sit side by side on the same
                // row, so the line is horizontal and "below" is unambiguous:
                // the year hangs under the line's midpoint, clear of both
                // medallions and clear of the names beneath them.
                // Centred in the couple's gap, just under the line: the names
                // sit BELOW the medallions, so this slot is empty by
                // construction — no collision pass needed for the year.
                const under = 13;
                const f = (n: number) => n.toFixed(1);
                return (
                  <g key={e.id}>
                    <path
                      d={`M${f(start.x)} ${f(start.y)}L${f(end.x)} ${f(end.y)}`}
                      stroke={SPOUSE}
                      strokeWidth={2.9}
                      strokeLinecap="round"
                      fill="none"
                    />
                    {e.marriedYear ? (
                      <text
                        x={mid.x}
                        y={mid.y + under}
                        textAnchor="middle"
                        fontSize={12 * Math.max(0.9, nodeScale)}
                        fontWeight={600}
                        fill={SPOUSE}
                        // halo the glyphs in paper colour: the year is small and
                        // crosses both a hairline grid and the couple's own tint
                        style={{
                          paintOrder: "stroke",
                          stroke: CANVAS_BG,
                          strokeWidth: 3.5,
                          strokeLinejoin: "round",
                        }}
                      >
                        {e.marriedYear}
                      </text>
                    ) : null}
                  </g>
                );
              })}
          </g>

          {/* blood lines — the only saturated thing on the canvas */}
          <g aria-hidden>
            {bloodLooms.map((group) => {
              const partners = group.fromCouple
                .map((id) => drawnAt(id))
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
                    const c = drawnAt(k.id);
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
                    // A couple's midpoint sits between two medallions, so the
                    // line is long. A SINGLE parent's midpoint IS the medallion
                    // centre, and a short hop to an only child hides entirely
                    // behind the parent's own halo — so start that line at the
                    // parent's edge and give it a visible run.
                    const single = group.fromCouple.length === 1;
                    const sx = single ? ox + (dx / len) * (k.r + 2) : ox;
                    const sy = single ? oy + (dy / len) * (k.r + 2) : oy;
                    // A gentle S-curve, not a straight chord: the reference's
                    // descent lines leave the couple straight down and arrive
                    // at the child straight down, which is what makes a wide
                    // family read as an arc of its own rather than as a bundle
                    // of rays crossing its cousins.
                    const spanY = ey - sy;
                    const c1y = sy + spanY * 0.42;
                    const c2y = ey - spanY * 0.42;
                    return (
                      <path
                        key={k.id}
                        d={`M${f(sx)} ${f(sy)}C${f(sx)} ${f(c1y)} ${f(ex)} ${f(c2y)} ${f(ex)} ${f(ey)}`}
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
                  {/* where two bloodlines intersect, the kernel goes blue.
                      A single parent has nothing to intersect, so no dot. */}
                  {group.fromCouple.length > 1 && (() => {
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
              const p = drawnAt(n.id);
              if (!p) return null;
              const hit = matches(n.id);
              const isHover = hovered === n.id;
              const deceased = Boolean(n.person.died);
              return (
                <g
                  key={n.id}
                  data-node-id={n.id}
                  transform={`translate(${p.x} ${p.y}) scale(${
                    0.72 + 0.28 * revealOf(n.id, n.gen)
                  })`}
                  opacity={(hit ? 1 : 0.18) * Math.min(1, revealOf(n.id, n.gen) * 1.6)}
                  style={{ cursor: dragging === n.id ? "grabbing" : "grab" }}
                  onPointerEnter={() => setHovered(n.id)}
                  onPointerLeave={() => setHovered((h) => (h === n.id ? null : h))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onPersonClick?.(n.id);
                    }
                  }}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered((h) => (h === n.id ? null : h))}
                  onClick={() => {
                    // Real clicks are handled in endDrag: pointer capture makes
                    // the svg the click target. This stays for keyboard/AT use.
                    if (suppressClickRef.current) return;
                  }}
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
                        <circle r={n.r} fill="#ffffff" stroke="none" />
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

        </g>
      </svg>

      {/* hover / focus label — the only place a name appears */}
      {hoveredPerson && (
        <div className="pointer-events-none absolute bottom-3 left-3 max-w-[70%] rounded-xl border border-[#e3ded4] bg-white/95 px-3 py-2 shadow-sm backdrop-blur">
          <p className="text-xs font-bold text-[#3b3733]">{hoveredPerson.fullName}</p>
          <p className="text-[11px] text-[#8a8378]">
            {hoveredPerson.nickname ? `“${hoveredPerson.nickname}” · ` : ""}
            {[hoveredPerson.born, hoveredPerson.died].filter(Boolean).join("–") ||
              "years unknown"}
          </p>
        </div>
      )}

      {/* search */}
      <div className="absolute left-3 top-3">
        <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-[#a8a196]">
          search
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a member…"
          aria-label="Find a member"
          className="w-44 rounded-full border border-[#e3ded4] bg-white/90 py-1.5 pl-8 pr-3 text-[12px] text-[#3b3733] placeholder:text-[#a8a196] focus:border-[#3b82f6] focus:outline-none"
        />
      </div>

      {/* zoom controls — stacked clear of the search field on narrow screens */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-full border border-[#e3ded4] bg-white/90 px-1.5 py-1 shadow-xs backdrop-blur">
        <button
          type="button"
          onClick={() => {
            const k = Math.min(4, camTargetRef.current.k * 1.22);
            camTargetRef.current = { ...camTargetRef.current, k };
          }}
          aria-label="Zoom in"
          className="rounded-full p-1.5 text-[#4a453f] hover:bg-[#f0ece3]"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
        </button>
        <button
          type="button"
          onClick={() => {
            const k = Math.max(0.3, camTargetRef.current.k / 1.22);
            camTargetRef.current = { ...camTargetRef.current, k };
          }}
          aria-label="Zoom out"
          className="rounded-full p-1.5 text-[#4a453f] hover:bg-[#f0ece3]"
        >
          <span className="material-symbols-outlined text-[18px]">remove</span>
        </button>
        <button
          type="button"
          onClick={() => setFitKey((k) => k + 1)}
          className="rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#4a453f] hover:bg-[#f0ece3]"
        >
          Fit
        </button>
      </div>

      <p className="pointer-events-none absolute bottom-3 right-3 hidden text-[10px] text-[#b3ab9e] sm:block">
        drag a medallion to move it · drag the paper to pan · scroll to zoom
      </p>
    </div>
  );
}
