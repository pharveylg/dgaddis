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
  /**
   * The scale every medallion radius in this component is baked at.
   *
   * The discs are sized once, when the model is built, so the layout has to
   * measure the rings it draws against THAT number. Reading a fresh ratio
   * instead made the layout assume smaller medallions than were on screen, and
   * the rings it computed came out with discs overlapping inside them.
   */
  const medallionScale = Math.max(0.46, Math.min(1, size.w / 940));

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

    return { peopleById, unionsById, rootUnion, nodes, edges, gen, scale: medallionScale };
  }, [tree, medallionScale]);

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
  /**
   * ── the layout: a CONSTELLATION, not a chart ────────────────────────────
   *
   * The map radiates. The founding couple sits at the CENTRE, their children
   * take wedges of the first ring around them, and every generation after that
   * owns the next ring outward. There is no "top" to run out of: a wide clan
   * grows in every direction at once, so the canvas is used the way a star
   * chart is — evenly — and the whole issue of the map is one glance at the
   * middle.
   *
   * The rules that keep that readable:
   *   · a branch owns an angular WEDGE and nothing inside it ever leaves it,
   *     so two branches can never cross;
   *   · a ring's radius is measured, not guessed — it sits far enough out to
   *     clear the halos and names of the ring before it;
   *   · an item's wedge is sized by the arc its own footprint needs AT ITS OWN
   *     RADIUS, so a crowded inner ring spreads and a sparse outer one closes
   *     up instead of leaving a gap where a generation could have been;
   *   · the canvas is not square, so a ring is not either: the vertical axis
   *     is scaled to the canvas, and a phone gets a tall oval instead of a
   *     circle that has to be shrunk to fit its width.
   */
  const layout = useCallback(
    (cx: number, cy: number, aspect: { x: number; y: number }) => {
      void cx;
      void cy;
      const TAU = Math.PI * 2;
      /** 12 o'clock, in SVG degrees (y grows downward, so -π/2 is up) */
      const TOP = -Math.PI / 2;
      /** how much taller/wider a ring is than the canvas */
      const AR = Math.max(0.55, Math.min(1.5, aspect.x / Math.max(1, aspect.y)));

      // use the scale the medallion radii were actually baked with
      nodeScale = model.scale;
      const labelScale = Math.max(0.82, nodeScale);

      const pos = new Map<string, { x: number; y: number }>();
      const ringOf = new Map<string, number>();
      const membersOfUnion = new Map<string, string[]>();

      const rOf = (id: string) => byId.get(id)?.r ?? nodeRadiusOf(1);
      const R = (gen: number) => nodeRadiusOf(gen);
      const firstOf = (id: string) => peopleById.get(id);
      const labelW = (id: string) =>
        (firstWord(firstOf(id)?.fullName ?? "").length * 8.4 + 10) * labelScale;

      const unitsOf = (pid: string) =>
        tree.unions.filter((u) => u.personAId === pid || u.personBId === pid);

      const seen = new Set<string>();
      const unionFor = (pid: string) =>
        unitsOf(pid).find((u) => {
          const other = u.personAId === pid ? u.personBId : u.personAId;
          if (!other) return true;
          // the couple the person is a MEMBER of: they married into it
          return !seen.has(u.id);
        }) ?? null;

      interface Item {
        ids: string[];
        unionId: string | null;
        gen: number;
        /** width the footprint needs measured along the ring */
        w: number;
        /** radius of the biggest medallion in it */
        nodeR: number;
        /** radius of the ring it sits on */
        ring: number;
        /** angular slice it was given, in radians */
        theta: number;
        /** bearing from the centre — where it sits on its ring */
        a: number;
        children: Item[];
        /** angle its children's fan is centred on, if not its own bearing */
        fan: number;
      }

      const itemFor = (ids: string[], gen: number, unionId: string | null): Item => {
        const nodeR = Math.max(...ids.map(rOf));
        const nodeW =
          ids.length === 2 ? rOf(ids[0]) + rOf(ids[1]) + COUPLE_GAP : nodeR * 2;
        return {
          ids,
          unionId,
          gen,
          w: Math.max(nodeW, ...ids.map(labelW)),
          nodeR,
          ring: 0,
          theta: 0,
          a: 0,
          fan: 0,
          children: [],
        };
      };

      const build = (union: TreeUnion, gen: number): Item | null => {
        if (seen.has(union.id)) return null;
        seen.add(union.id);
        const persons = [union.personAId, union.personBId].filter(
          (id): id is string => Boolean(id) && peopleById.has(id)
        );
        if (!persons.length) return null;
        membersOfUnion.set(union.id, persons);
        for (const id of persons) ringOf.set(id, gen);

        const me = itemFor(persons, gen, union.id);
        // birth order around the ring, so siblings read clockwise
        const kids = sortChildIdsByBirthYear(union.childrenIds, peopleById).filter((c) =>
          peopleById.has(c)
        );
        for (const cid of kids) {
          if (!peopleById.has(cid)) continue;
          const cu = unionFor(cid);
          const sub = cu ? build(cu, gen + 1) : null;
          if (sub) {
            me.children.push(sub);
          } else {
            // a childless child is a medallion of their own, never a household
            ringOf.set(cid, gen + 1);
            me.children.push(itemFor([cid], gen + 1, null));
          }
        }
        return me;
      };

      const base = rootUnion ? build(rootUnion, 0) : null;

      // ── polar → paper ──────────────────────────────────────────────────
      //
      // A ring is drawn as an OVAL that fits the canvas: `AR` is how much wider
      // than tall it is. `ringRadius` is measured along the SHORT axis, so the
      // top of the map is exactly `ringRadius` from the centre — clearances
      // computed from it hold at every bearing, and since the long axis is
      // wider still, the sides only ever gain room.
      const A = AR;
      const at = (ang: number, rho: number) => ({
        x: rho * A * Math.cos(ang),
        y: rho * Math.sin(ang),
      });
      const fromPaper = (q: { x: number; y: number }) => ({
        rho: Math.hypot(q.x / A, q.y),
        ang: Math.atan2(q.y, q.x / A),
      });
      /** unit vector along the ring — the direction a couple sits across */
      const tangent = (ang: number) => {
        const tx = -A * Math.sin(ang);
        const ty = Math.cos(ang);
        const m = Math.hypot(tx, ty) || 1;
        return { x: tx / m, y: ty / m };
      };

      // ── ring radii ─────────────────────────────────────────────────────
      //
      // One ring per generation, all concentric. Two things have to be true of
      // a ring, and whichever asks for more room wins:
      //   · AIR — it clears the halos and the first names of the ring inside;
      //   · ARC — it has enough circumference that every household standing on
      //     it gets the width it needs. A ring of couples is wide long before
      //     it is tall, which is exactly what makes a radial map grow evenly.
      const byGen = new Map<number, Item[]>();
      const index = (it: Item) => {
        const list = byGen.get(it.gen) ?? [];
        list.push(it);
        byGen.set(it.gen, list);
        it.children.forEach(index);
      };
      if (base) index(base);
      const gens = [...byGen.keys()].sort((x, y) => x - y);

      /** half the span between the two partners' centres, if it is a couple */
      const halfPair = (it: Item) =>
        it.ids.length === 2 ? (it.w - it.nodeR * 2) / 2 + it.nodeR : it.nodeR;
      /** how far a medallion's halo stands outside its own disc */
      const HALO = SPHERE_MARGIN + 4;
      /** the band of paper a first name needs under a medallion */
      const NAME_H = 26 * labelScale;

      const radii = new Map<number, number>();
      radii.set(0, 0);
      for (const g of gens) {
        if (g === 0) continue;
        const inner = radii.get(g - 1) ?? 0;
        const innerItems = byGen.get(g - 1) ?? [];
        const outerItems = byGen.get(g) ?? [];
        // What the ring inside actually reaches outward. A couple stands ACROSS
        // the radius, so its outward reach is its half-span plus a halo — not
        // its medallion radius. Measuring only the radius was what let the
        // founder pair, which is the widest thing in the map, be overrun by the
        // first ring of children.
        const reachOut = Math.max(
          nodeRadiusOf(g - 1) + HALO,
          ...innerItems.map((it) => Math.hypot(inner, halfPair(it)) + it.nodeR + HALO)
        );
        // and what the ring outside needs of itself, measured inward
        const reachIn = Math.max(
          nodeRadiusOf(g) + HALO,
          ...outerItems.map((it) => it.nodeR + HALO)
        );
        radii.set(g, reachOut + NAME_H + reachIn);

        // ARC: if that many households cannot fit around a ring of this radius,
        // the ring grows — every extra unit of radius buys arc for all of them.
        const demand = outerItems.reduce((sum, it) => sum + it.w * 1.18, 0);
        const shortAxis = Math.min(A, 1);
        const needR = demand / Math.max(0.001, TAU * shortAxis);
        if (needR > (radii.get(g) ?? 0)) radii.set(g, needR);
      }

      // ── angular demand ─────────────────────────────────────────────────
      const need = (it: Item): number => {
        const rho = radii.get(it.gen) ?? 0;
        if (rho < 1) return 0; // the root sits at the centre; it needs no arc
        // Padded: the desk is asked for a fifth more arc than the footprint
        // measures, and that spare is the clear paper between two households on
        // the same ring. Without it a crowded generation knits together.
        return (it.w * 1.18) / (rho * Math.min(A, 1));
      };
      const sweep = (it: Item): number => {
        const kids = it.children.reduce((sum, k) => sum + sweep(k), 0);
        return Math.max(need(it), kids);
      };

      // ── bearings ───────────────────────────────────────────────────────
      const assign = (it: Item, ang: number, theta: number) => {
        it.a = ang;
        it.theta = theta;
        if (!it.children.length) return;
        const widths = it.children.map(sweep);
        const total = widths.reduce((x, y) => x + y, 0) || 1;
        // The whole wedge is shared out, in proportion to what each child
        // cannot do without — every child is guaranteed its own need, because
        // the ring's radius is raised until the generation fits all of them.
        // The 0.9 only bites when a branch is given more room than its own
        // children asked for; without it, one wide parent would scatter its
        // grandchildren into empty wedges instead of keeping them a family.
        // A family only claims the arc its own children need, plus a small
        // margin. Handing it the parent's leftovers instead is what left one
        // branch hanging on its parent's shoulder while the rest of the wedge
        // sat empty.
        const want = total * 1.35;
        const usable = Math.min(theta, want) * (it.gen === 0 ? 1 : 0.94);
        let cursor = ang - usable / 2;
        it.children.forEach((k, i) => {
          const t = (widths[i] / total) * usable;
          assign(k, cursor + t / 2, t);
          cursor += t;
        });
      };

      if (base) {
        base.ring = 0;
        base.a = TOP;
        base.theta = TAU;
        const widths = base.children.map(sweep);
        const total = widths.reduce((x, y) => x + y, 0) || 1;
        // Fill the circle. The rings were sized from the clan's own demand, so
        // spreading the first generation over the whole turn both uses the
        // canvas and hands every branch more air than the minimum it asked for.
        const span = TAU;
        let cursor = TOP - span / 2;
        base.children.forEach((k, i) => {
          const t = (widths[i] / total) * span;
          assign(k, cursor + t / 2, t);
          cursor += t;
        });
      }

      const paint = (it: Item) => {
        it.ring = radii.get(it.gen) ?? 0;
        const p = at(it.a, it.ring);
        if (it.ids.length === 2) {
          // partners stand square across the branch, so the marriage line is
          // always perpendicular to the way that family grows outward
          const gap = (rOf(it.ids[0]) + rOf(it.ids[1]) + COUPLE_GAP) / 2;
          const t = tangent(it.a);
          pos.set(it.ids[0], { x: p.x - t.x * gap, y: p.y - t.y * gap });
          pos.set(it.ids[1], { x: p.x + t.x * gap, y: p.y + t.y * gap });
        } else {
          pos.set(it.ids[0], p);
        }
        it.children.forEach(paint);
      };

      const collect = (it: Item) => {
        if (it.unionId) {
          membersOfUnion.set(it.unionId, it.ids);
        } else {
          // a lone medallion is still somebody's household: give it a halo
          membersOfUnion.set(`solo-${it.ids[0]}`, [it.ids[0]]);
        }
        it.children.forEach(collect);
      };

      const run = () => {
        pos.clear();
        ringOf.clear();
        membersOfUnion.clear();
        seen.clear();
        const root = base;
        if (!root) return;
        // `build` already registered unions; `collect` re-registers them in
        // final form so a solo item gets its own entry too
        const walk = (it: Item) => {
          for (const id of it.ids) ringOf.set(id, it.gen);
          it.children.forEach(walk);
        };
        walk(root);
        paint(root);
        collect(root);
      };

      if (base) run();

      // ── anyone the traversal never reached ──────────────────────────────
      //
      // A member with no union and no parent has no branch to belong to. They
      // are parked on an outer hoop in the open space rather than dropped.
      const loose = tree.people.filter((p) => byId.has(p.id) && !ringOf.has(p.id));
      if (loose.length) {
        const deepest = Math.max(0, ...[...radii.values()]);
        const rho = deepest + 150;
        loose.forEach((p, i) => {
          const a = TOP + (TAU * (i + 0.5)) / loose.length;
          pos.set(p.id, at(a, rho));
          ringOf.set(p.id, Math.max(1, radii.size));
          membersOfUnion.set(`solo-${p.id}`, [p.id]);
        });
      }

      // ── labels ─────────────────────────────────────────────────────────
      //
      // Roughening the tidy rings. A first name is wider than its medallion,
      // so two neighbours on a crowded ring can still graze. Where they do,
      // the pair steps apart ALONG ITS OWN RING — a few degrees of orbit, which
      // never disturbs a generation, a halo or a descent line, because none of
      // those depend on a bearing.
      const groupOf = (id: string): string[] => {
        for (const ids of membersOfUnion.values()) if (ids.includes(id)) return ids;
        return [id];
      };
      /** smallest gap between any two discs, if every one were where `where` says */
      const minClearance = (where: (id: string) => { x: number; y: number }) => {
        let worst = Infinity;
        for (let i = 0; i < nodes.length; i++) {
          for (let j = i + 1; j < nodes.length; j++) {
            const qa = where(nodes[i].id);
            const qb = where(nodes[j].id);
            const gap =
              Math.hypot(qa.x - qb.x, qa.y - qb.y) - (nodes[i].r + nodes[j].r);
            if (gap < worst) worst = gap;
          }
        }
        return worst;
      };
      /**
       * Turn a household around its own ring.
       *
       * Refused when the turn would bring any two discs closer than the paper
       * they already have: the point of this pass is to separate NAMES, and it
       * must never buy that by piling medallions on top of one another.
       */
      const orbit = (ids: string[], da: number) => {
        const before = new Map<string, { x: number; y: number }>();
        for (const id of ids) {
          const q = pos.get(id);
          if (!q) continue;
          const { rho, ang } = fromPaper(q);
          if (rho < 1) continue; // the centre has no bearing to turn
          const th = ang + da;
          before.set(id, q);
          q.x = rho * A * Math.cos(th);
          q.y = rho * Math.sin(th);
        }
        if (!before.size) return;
        if (minClearance((id) => pos.get(id) ?? { x: 0, y: 0 }) < 4) {
          // undo: this turn would have spent paper that a name is relying on
          for (const [id, q] of before) pos.set(id, q);
        }
      };
      const labelBox = (id: string) => {
        const q = pos.get(id);
        if (!q) return null;
        return { id, x: q.x, y: q.y + rOf(id) + 15 * labelScale, w: labelW(id), h: 18 * labelScale };
      };

      for (let pass = 0; pass < 14; pass++) {
        const all = nodes.map((n) => labelBox(n.id)).filter(Boolean) as Array<{
          id: string; x: number; y: number; w: number; h: number;
        }>;
        all.sort((p1, p2) => p1.y - p2.y);
        let moved = false;
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const boxA = all[i];
            const boxB = all[j];
            if (boxB.y - boxB.h / 2 > boxA.y + boxA.h / 2 + 2) break;
            const ox = (boxA.w + boxB.w) / 2 + 5 - Math.abs(boxB.x - boxA.x);
            const oy = (boxA.h + boxB.h) / 2 + 9 - Math.abs(boxB.y - boxA.y);
            if (ox <= 0 || oy <= 0) continue;
            const rho = Math.hypot(boxB.x / A, boxB.y);
            if (rho < 1) continue;
            // Only the OUTER of the two gives way, and only by the overlap it
            // actually has. Nudging both made a crowded ring shove itself into
            // its other neighbours and never settle.
            const step = ((ox / 2 + 0.8) * 0.9) / rho;
            const dir = boxB.x >= boxA.x ? 1 : -1;
            orbit(groupOf(boxB.id), step * dir);
            if (step > 0.004) moved = true;
          }
        }
        if (!moved) break;
      }

      /**
       * ── the last word on crowding ────────────────────────────────────────
       *
       * Everything above is deliberate, but deliberate is not the same as
       * guaranteed: a branch can still end up with two households on nearly the
       * same bearing. This pass takes the worst pair, tries turning either one
       * a few degrees either way, and keeps whichever move leaves the whole map
       * with the most room. It only ever orbits — a household stays on its own
       * ring — so generations and descent lines are untouched.
       */
      const settle = (rounds: number) => {
        for (let pass = 0; pass < rounds; pass++) {
          let worst = Infinity;
          let pair: [string, string] | null = null;
          for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
              const a = pos.get(nodes[i].id);
              const b = pos.get(nodes[j].id);
              if (!a || !b) continue;
              const gap =
                Math.hypot(a.x - b.x, a.y - b.y) - (nodes[i].r + nodes[j].r);
              if (gap < worst) {
                worst = gap;
                pair = [nodes[i].id, nodes[j].id];
              }
            }
          }
          if (!pair || worst > 8) break;

          const base = minClearance((id) => pos.get(id) ?? { x: 0, y: 0 });
          let bestScore = base;
          let bestMove: { ids: string[]; da: number } | null = null;
          for (const id of pair) {
            const group = groupOf(id);
            const q = pos.get(id);
            if (!q) continue;
            const { rho } = fromPaper(q);
            if (rho < 1) continue;
            for (const deg of [2, 4, 7, 11]) {
              for (const sign of [1, -1]) {
                const da = (sign * deg * Math.PI) / 180;
                const snapshot = group.map((g) => [g, pos.get(g)] as const);
                for (const g of group) {
                  const gq = pos.get(g);
                  if (!gq) continue;
                  const pp = fromPaper(gq);
                  pos.set(g, {
                    x: pp.rho * A * Math.cos(pp.ang + da),
                    y: pp.rho * Math.sin(pp.ang + da),
                  });
                }
                const score = minClearance((k) => pos.get(k) ?? { x: 0, y: 0 });
                if (score > bestScore + 0.5) {
                  bestScore = score;
                  bestMove = { ids: group, da };
                }
                for (const [g, gq] of snapshot) if (gq) pos.set(g, gq);
              }
            }
          }
          if (!bestMove) break;
          for (const g of bestMove.ids) {
            const gq = pos.get(g);
            if (!gq) continue;
            const pp = fromPaper(gq);
            pos.set(g, {
              x: pp.rho * A * Math.cos(pp.ang + bestMove.da),
              y: pp.rho * Math.sin(pp.ang + bestMove.da),
            });
          }
        }
      };
      settle(60);

      posRef.current = pos;
      contentBoxRef.current = (() => {
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        const bump = (x: number, y: number) => {
          x0 = Math.min(x0, x); x1 = Math.max(x1, x);
          y0 = Math.min(y0, y); y1 = Math.max(y1, y);
        };
        for (const n of nodes) {
          const q = pos.get(n.id);
          if (!q) continue;
          const halfLabel = Math.max(n.r, (labelW(n.id)) / 2);
          bump(q.x - halfLabel - 4, q.y - n.r - 6);
          bump(q.x + halfLabel + 4, q.y + n.r + 34);
        }
        for (const ids of membersOfUnion.values()) {
          const pts = ids.map((id) => pos.get(id)).filter(Boolean) as Array<{ x: number; y: number }>;
          if (!pts.length) continue;
          const r0 = Math.max(...ids.map(rOf)) + SPHERE_MARGIN + 4;
          for (const q of pts) bump(q.x - r0, q.y - r0), bump(q.x + r0, q.y + r0);
        }
        return { x0, x1, y0, y1 };
      })();
      ringRef.current = ringOf;
      unionMembersRef.current = membersOfUnion;
      clustersRef.current = [...membersOfUnion.entries()].map(([unionId, ids]) => ({
        unionId,
        accent: accentOf.get(ids[0]) ?? 0,
        ids,
      }));
    },
    [nodes, peopleById, rootUnion, tree.unions, tree.people, byId, accentOf, size.w, size.h, model.scale]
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
    // the ring is drawn to the canvas's own proportions: the drawing area, not
    // the window, is what the constellation has to fill
    const padTopF = 64;
    const padBottomF = size.w < 520 ? 168 : 34;
    layout(0, 0, {
      x: Math.max(120, size.w - 40),
      y: Math.max(120, size.h - padTopF - padBottomF),
    });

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
                // a union with one recorded parent still owns a household: a circle around them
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
              const halfSpan = Math.hypot(b.x - a.x, b.y - a.y) / 2;
              const acc = ids.map((id) => accentOf.get(id) ?? -1).find((v) => v >= 0) ?? 0;
              const colour = accentColour(acc);
              // The stadium is drawn along the x axis and then TURNED onto the
              // marriage line. In a radial map that line lies across the branch,
              // not across the screen, so a halo built upright would trail away
              // from the couple it is meant to wrap.
              const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
              const left = -halfSpan;
              const right = halfSpan;
              const d = [
                `M${left} ${-rad0}`,
                `H${right}`,
                `A${rad0} ${rad0} 0 0 1 ${right} ${rad0}`,
                `H${left}`,
                `A${rad0} ${rad0} 0 0 1 ${left} ${-rad0}`,
                "Z",
              ].join(" ");
              return (
                <path
                  key={`sphere-${unionId}`}
                  transform={`translate(${cx0} ${cy0}) rotate(${ang.toFixed(2)})`}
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

                // "Below the line" still means below on SCREEN: the year is a
                // caption, and a caption that orbits with its branch ends up
                // sideways or upside down at the edges of the map. So it hangs
                // straight down from the line's midpoint, and where that would
                // land on a medallion it steps sideways along the line instead.
                // A caption, so it hangs straight down and reads level — the
                // year must never orbit with its branch, or it ends up sideways
                // at the edge of the map.
                //
                // It is centred in the couple's own gap, just BELOW the line
                // as the line is drawn — not below as the screen is laid out.
                // A couple on a radial map is turned to face outward, so its
                // marriage line runs in any direction; stepping straight down
                // would walk the year along the line and out of the gap. The
                // gap itself is the one slot clear by construction: a partner
                // either side, their names well below their discs, and no
                // sibling able to reach in.
                const perpLen = Math.hypot(end.x - start.x, end.y - start.y) || 1;
                const nx = -(end.y - start.y) / perpLen;
                const ny = (end.x - start.x) / perpLen;
                // whichever side of the line is "down" on screen
                const sgn = ny < 0 ? -1 : 1;

                // A caption sits in the clear paper nearest the line. A turned
                // couple can push its partners' names into the obvious slot, so
                // a few candidates are tried in order of preference and the
                // first one that touches no name is used. Only two things are
                // ever in the way — the partners' own discs and their names —
                // and every candidate is outside both by construction.
                const nameBoxes = nodes
                  .map((n) => {
                    const q = drawnAt(n.id);
                    if (!q) return null;
                    const half =
                      (firstWord(n.person.fullName).length * 8.4 * Math.max(0.82, nodeScale)) / 2;
                    const ny0 = q.y + n.r + 15 * Math.max(0.8, nodeScale);
                    return { x0: q.x - half, x1: q.x + half, y0: ny0 - 9, y1: ny0 + 9 };
                  })
                  .filter(Boolean) as Array<{ x0: number; x1: number; y0: number; y1: number }>;
                const fits = (px: number, py: number) =>
                  !nameBoxes.some(
                    (b2) => px > b2.x0 - 13 && px < b2.x1 + 13 && py > b2.y0 - 6 && py < b2.y1 + 6
                  );
                const candidates: Array<{ x: number; y: number }> = [
                  { x: mid.x + nx * sgn * 12, y: mid.y + ny * sgn * 12 },
                  { x: mid.x + nx * sgn * 19, y: mid.y + ny * sgn * 19 },
                  { x: mid.x, y: mid.y + 13 },
                  { x: mid.x, y: Math.max(a.y + (byId.get(e.source)?.r ?? 20), b.y + (byId.get(e.target)?.r ?? 20)) + 13 },
                  { x: mid.x + nx * sgn * -14, y: mid.y + ny * sgn * -14 },
                ];
                const yearPos =
                  candidates.find((c2) => fits(c2.x, c2.y)) ?? candidates[0];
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
                        x={yearPos.x}
                        y={yearPos.y}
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
                      A union with one recorded parent has nothing to intersect, so no dot. */}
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
        <span aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[15px] text-[#a8a196]">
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
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">add</span>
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
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">remove</span>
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
