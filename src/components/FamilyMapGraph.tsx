"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FamilyTreeConfig,
  TreePerson,
  TreeUnion,
  sortChildIdsByBirthYear,
} from "@/lib/family";

/**
 * Family Map — the clan as a radial network graph.
 *
 * Two link kinds, and they always mean different things (identical language to
 * the Chart):
 *
 *  · BLOOD (bright crimson, the only saturated line on the canvas): descends
 *    from a couple's union midpoint and terminates on each biological child's
 *    medallion. It starts at the union — not at one parent's medallion — so the
 *    line never appears to come out of a spouse.
 *  · SPOUSE (muted gold, drawn as an interlocking CHAIN): joins the two
 *    partners and stops there. It never descends to children.
 *
 * LAYOUT is a radial tidy tree: each couple owns an angular wedge and its
 * descendants live inside that wedge, splitting it by subtree weight. That is
 * what keeps descent lines from crossing — a force simulation and an
 * even-angle fan both produced lines straight across the middle.
 *
 * GENERATION RINGS are enforced, so generation is POSITION rather than
 * something you infer from size or colour. The ring system is elliptical so a
 * tall phone canvas is used instead of wasted.
 *
 * Nodes are avatars only: no names, no dates, no occupations. The single piece
 * of text on the canvas is the marriage year, in a badge beside the chain.
 * A name appears on hover (and on focus), in one small corner label.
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
const CANVAS_BG = "#18181b";
const CANVAS_EDGE = "#111113";
const GRID_LINE = "#26262a";
const BLOOD = "#e04f4f"; // biological descent
const SPOUSE = "#4ea8de"; // marriage — the chain links
const RING_STROKE = "#2c2c31";
const RING_LABEL = "#5a5a63";
const INK = "#e4e4e7"; // node label / hover ink
const INK_DIM = "#8b8b94";

// generation accents, used for the node ring stroke
const GEN_ACCENT = ["#f5b041", "#f5b041", "#8b5cf6", "#8b5cf6", "#60a5fa", "#60a5fa"];

/** Ring radius per generation. */
const RING_RADIUS = [0, 165, 320, 465, 600, 725];
/** Node radius per generation. */
const NODE_RADIUS = [40, 34, 30, 26, 23, 21];
/** Clear gap between two partners' medallions, holding the chain glyph. */
const CHAIN_GAP = 30;
/** Minimum surface-to-surface clearance between any two medallions. */
const NODE_PAD = 7;

const ringRadiusOf = (gen: number) =>
  RING_RADIUS[Math.min(gen, RING_RADIUS.length - 1)];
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

/**
 * Angular gap between the two partners of a couple, derived from the chord that
 * has to clear both medallions plus the chain glyph. A fixed angle fails at
 * small radius (collapses to a few pixels) and at large radius (leaves a gap
 * too wide to read as a pair).
 */
const coupleAngle = (radius: number, rA: number, rB: number) =>
  Math.min(Math.PI * 0.42, (rA + rB + CHAIN_GAP) / Math.max(1, radius));

/** first name only — what the reference map labels a node with */
const firstWord = (full: string) =>
  full.replace(/\b(Jr|Sr|III|IV|MD|PhD)\.?\b/g, "").trim().split(/\s+/)[0] ?? "";

/** which glow filter a generation uses */
const glowKey = (gen: number) =>
  gen <= 1 ? "yellow" : gen <= 3 ? "violet" : "blue";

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
 * Route one blood line from a couple's union midpoint down to a child's
 * medallion.
 *
 * A straight chord from the couple to the child is only honest when the child
 * sits directly below its parents — the wedge layout guarantees that for
 * uncluttered clans. As soon as a ring is crowded the child is offset, and a
 * chord then cuts across the middle of the canvas and looks like it belongs to
 * some other branch. So the line is drawn as an elbow instead:
 *
 *   couple midpoint → radial spur out to the gap below the parents' ring →
 *   ARC along that gap to the child's angle → radial drop onto the child.
 *
 * The arc radius is the empty annulus between the parents' ring and the
 * child's ring, which is dead space in a ring layout, so the horizontal leg
 * never crosses a medallion.  When parent and child share an angle the arc is
 * degenerate and the whole path is a single clean radial line.
 */
function bloodPath(
  from: { x: number; y: number },
  fromRing: number,
  fromAngle: number,
  to: { x: number; y: number },
  toRing: number,
  toAngle: number,
  toR: number,
  cx: number,
  cy: number,
  aspect: { x: number; y: number }
): string {
  const straight = Math.hypot(to.x - from.x, to.y - from.y);
  const gapRing = Math.max(fromRing, toRing - 1);
  const gapInner = ringRadiusOf(gapRing) + nodeRadiusOf(gapRing) + 6;
  const gapOuter = ringRadiusOf(Math.min(gapRing + 1, toRing)) - 4;
  const corridor = (gapInner + gapOuter) / 2;
  const dropOff = Math.abs(toAngle - fromAngle);

  // short, nearly-radial descents read better as a line than as an elbow
  if (gapOuter <= gapInner + 6 || straight < 70 || dropOff < 0.06) {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const ex = to.x - (dx / len) * (toR + 1.5);
    const ey = to.y - (dy / len) * (toR + 1.5);
    return `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }

  const pt = (angle: number, radius: number) => ({
    x: cx + Math.cos(angle) * radius * aspect.x,
    y: cy + Math.sin(angle) * radius * aspect.y,
  });
  const p1 = pt(fromAngle, corridor);
  const p2 = pt(toAngle, corridor);
  // sweep the short way around the corridor
  let delta = toAngle - fromAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  const sweep = delta > 0 ? 1 : 0;

  const endIn = pt(toAngle, ringRadiusOf(toRing) - toR - 2);
  const ex = toAngle === fromAngle ? to.x : endIn.x;
  const ey = toAngle === fromAngle ? to.y - toR - 1.5 : endIn.y;

  const f = (n: number) => n.toFixed(1);
  return [
    `M${f(from.x)} ${f(from.y)}`,
    `L${f(p1.x)} ${f(p1.y)}`,
    `A${f(corridor * aspect.x)} ${f(corridor * aspect.y)} 0 0 ${sweep} ${f(
      p2.x
    )} ${f(p2.y)}`,
    `L${f(ex)} ${f(ey)}`,
  ].join('');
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
    <g data-ribbon transform={`scale(${scale}) translate(-12 -12)`} aria-hidden>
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
  const [shape, setShape] = useState({ x: 1, y: 1 });
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [findOpen, setFindOpen] = useState(false);
  const [fitKey, setFitKey] = useState(0);

  const posRef = useRef(new Map<string, { x: number; y: number }>());
  /** angle of each medallion around the centre — used to route blood lines */
  const angleRef = useRef(new Map<string, number>());
  /** generation index of each medallion — used to route blood lines */
  const ringRef = useRef(new Map<string, number>());
  /** mid angle of each union's wedge — used to route blood lines */
  const midAngleRef = useRef(new Map<string, number>());
  /** outermost medallion radius per ring — the ellipse each ring is drawn on */
  const ringMaxRef = useRef(new Map<number, number>());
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

  // ── layout ───────────────────────────────────────────────────────────────
  //
  // The map is a radial tidy tree drawn on ellipses that match the canvas, so
  // a phone gets a tall map and a desktop a wide one instead of a circle
  // marooned in the middle of a rectangle.
  //
  // What made this need a rewrite at real clan size (the user's own is ~45
  // people; the stress build is 75) was not the tree walk, it was the two
  // things that go wrong once a ring is busy:
  //
  //  · SPACING. Giving each family a fixed angular slice means a couple that
  //    sits at a funny angle on the ellipse takes up far more arc than its
  //    neighbours, which is what left nodes touching and lines long.
  //    Instead every family is measured in ARC LENGTH (pixels along that ring
  //    on that canvas), handed the pixels it needs, and only then converted
  //    back to an angle. Uniform on phones, uniform on desktop.
  //
  //  · ROUTING. A straight chord from the couple's midpoint to each child cuts
  //    across neighbouring rings wherever the child is offset. Every family's
  //    descent is instead drawn as a spine: out from the union midpoint into
  //    the empty annulus under their ring, then one elbow per child along that
  //    annulus onto the child's radial. The annulus is dead space in a ring
  //    layout, so those legs never cross a medallion.
  //
  const layout = useCallback(
    (cx: number, cy: number, aspect: { x: number; y: number }) => {
      const pos = new Map<string, { x: number; y: number }>();
      // Recorded at seat time, per PERSON. Deriving it later from a union's
      // wedge missed everyone who never married, which silently sent every one
      // of their ticks out to angle 0 and fanned the whole canvas.
      const angleOf = new Map<string, number>();
      const midAngleOf = new Map<string, number>();
      const ringOf = new Map<string, number>();

      nodeScale = Math.max(0.46, Math.min(1, size.w / 900));

      const a0x = Math.max(0.05, aspect.x);
      const a0y = Math.max(0.05, aspect.y);

      const polar = (angle: number, radius: number, r: number) => ({
        x: cx + Math.cos(angle) * (radius + r) * a0x,
        y: cy + Math.sin(angle) * (radius + r) * a0y,
      });

      interface Unit {
        union: TreeUnion | null;
        persons: string[];
        children: Unit[];
      }

      const seen = new Set<string>();
      const unionFor = (cid: string) =>
        tree.unions.find((u) => u.personAId === cid) ||
        tree.unions.find((u) => u.personBId === cid) ||
        null;

      const build = (union: TreeUnion | null, single?: string): Unit => {
        if (!union)
          return { union: null, persons: single ? [single] : [], children: [] };
        if (seen.has(union.id))
          return { union, persons: [], children: [] };
        seen.add(union.id);
        const persons = [union.personAId, union.personBId].filter(
          (id): id is string => Boolean(id) && peopleById.has(id)
        );
        const children = sortChildIdsByBirthYear(union.childrenIds, peopleById)
          .filter((cid) => peopleById.has(cid))
          .map((cid) => build(unionFor(cid), cid));
        // a couple with no partnered child still owns its own medallions
        if (!children.length && union.childrenIds.length) {
          for (const cid of union.childrenIds) {
            if (!peopleById.has(cid) || persons.includes(cid)) continue;
            children.push({ union: null, persons: [cid], children: [] });
          }
        }
        return { union, persons, children };
      };

      const root = rootUnion ? build(rootUnion) : null;

      // ── how much arc, in pixels, a family genuinely needs ────────────────
      const needKey = (unit: Unit) =>
        unit.union?.id ?? unit.persons[0] ?? "stray";

      const leafMemo = new Map<string, number>();
      const leafCount = (unit: Unit): number => {
        const key = needKey(unit);
        const cached = leafMemo.get(key);
        if (cached !== undefined) return cached;
        const value = unit.children.length
          ? unit.children.reduce((s, c) => s + leafCount(c), 0)
          : 1;
        leafMemo.set(key, value);
        return value;
      };

      const needOf = (unit: Unit, gen: number, memo: Map<string, number>): number => {
        const key = needKey(unit);
        const cached = memo.get(key);
        if (cached !== undefined) return cached;
        const r = nodeRadiusOf(gen);
        // two medallions + the chain glyph between them, plus clearance
        const own = gen === 0 ? 0 : 2 * r + CHAIN_GAP + NODE_PAD + 6;
        const value: number = unit.children.length
          ? Math.max(
              own,
              unit.children.reduce((s, c) => s + needOf(c, gen + 1, memo), 0)
            )
          : own;
        memo.set(key, value);
        return value;
      };

      // ── tidy wedges, water-filled in arc length ──────────────────────────
      const midAngleOfUnit = new Map<string, number>();

      const placeWedges = (
        unit: Unit,
        gen: number,
        a0: number,
        a1: number,
        memo: Map<string, number>
      ) => {
        const mid = (a0 + a1) / 2;

        if (gen === 0) {
          // the founders are the hub: a centred pair straddling the origin
          const [p1, p2] = unit.persons;
          const half = p2 ? (nodeRadiusOf(0) * 2 + CHAIN_GAP) / 2 : 0;
          if (p1) {
            pos.set(p1, { x: cx - half, y: cy });
            angleOf.set(p1, Math.PI);
            ringOf.set(p1, 0);
          }
          if (p2) {
            pos.set(p2, { x: cx + half, y: cy });
            angleOf.set(p2, 0);
            ringOf.set(p2, 0);
          }
          if (unit.union) midAngleOfUnit.set(unit.union.id, -Math.PI / 2);
        } else {
          const R = ringRadiusOf(gen);
          const r = nodeRadiusOf(gen);
          // gap between partners, as an angle at this radius on this ellipse
          const chord = Math.hypot(
            Math.cos(mid) * (R + r) * a0x,
            Math.sin(mid) * (R + r) * a0y
          );
          const wanted = (2 * r + CHAIN_GAP) / Math.max(1, chord);
          const half = Math.min(wanted / 2, Math.max(0, (a1 - a0) / 2));

          const seat = (id: string, angle: number) => {
            pos.set(id, polar(angle, R, r));
            angleOf.set(id, angle);
            ringOf.set(id, gen);
          };
          if (unit.persons.length === 2) {
            seat(unit.persons[0], mid - half);
            seat(unit.persons[1], mid + half);
          } else if (unit.persons.length === 1) {
            seat(unit.persons[0], mid);
          }
          if (unit.union) midAngleOfUnit.set(unit.union.id, mid);
        }

        if (!unit.children.length) return;

        // needOf() is measured in CANVAS UNITS (the width two medallions plus
        // their chain glyph actually take) because that is the only honest unit
        // for "does this family fit". The parent's budget is in RADIANS, so it
        // has to be converted before the two can be compared — mixing them made
        // every ring look thousands of times overfull and let sibling slices
        // run backwards, which is what drew lines straight through the hub.
        const avail = a1 - a0;
        const childGen = gen + 1;
        const radiusUnits =
          (ringRadiusOf(childGen) + nodeRadiusOf(childGen)) *
          ((a0x + a0y) / 2);
        const mins = unit.children.map(
          (c) => needOf(c, childGen, memo) / Math.max(1e-6, radiusUnits)
        );
        const sumMin = mins.reduce((s, m) => s + m, 0) || 1e-6;

        // Every child is first guaranteed the room its own medallions occupy.
        // If even that does not fit, the ring is overfull and everyone is
        // scaled down pro rata (the relaxation pass then untangles the rest).
        // Any leftover slack is shared by subtree size, so a branch with a
        // dozen descendants gets more sky than a childless brother.
        const weights = unit.children.map((c) => leafCount(c) + 1);
        const sumW = weights.reduce((s, w) => s + w, 0) || 1;
        const shares =
          sumMin >= avail
            ? mins.map((m) => (avail * m) / sumMin)
            : mins.map(
                (m, i) => m + ((avail - sumMin) * weights[i]) / sumW
              );

        let cursor = a0;
        unit.children.forEach((child, i) => {
          placeWedges(child, gen + 1, cursor, cursor + shares[i], memo);
          cursor += shares[i];
        });
      };

      if (root) {
        placeWedges(root, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2, new Map());
      }

      // ── relaxation: nothing may touch ────────────────────────────────────
      // Arc-length budgeting should already prevent this, but a fallback push
      // is cheaper than a wall of overlapping medallions if it ever slips.
      const list = nodes.filter((n) => pos.has(n.id));
      for (let iter = 0; iter < 60; iter++) {
        let moved = false;
        for (let i = 0; i < list.length; i++) {
          for (let j = i + 1; j < list.length; j++) {
            const a = list[i];
            const b = list[j];
            const pa = pos.get(a.id)!;
            const pb = pos.get(b.id)!;
            let dx = pb.x - pa.x;
            let dy = pb.y - pa.y;
            let d = Math.hypot(dx, dy);
            const min = a.r + b.r + NODE_PAD;
            if (d >= min) continue;
            moved = true;
            if (d < 0.001) {
              dx = Math.cos(i);
              dy = Math.sin(i);
              d = 1;
            }
            const push = (min - d) / 2 + 0.4;
            const ux = dx / d;
            const uy = dy / d;
            pa.x -= ux * push;
            pa.y -= uy * push;
            pb.x += ux * push;
            pb.y += uy * push;
          }
        }
        for (const n of list) {
          if (n.gen === 0) continue; // founders sit at the hub, not on a ring
          const p = pos.get(n.id)!;
          const ang = Math.atan2(
            (p.y - cy) / a0y,
            (p.x - cx) / a0x
          );
          const seated = polar(ang, ringRadiusOf(n.gen), n.r);
          p.x = seated.x;
          p.y = seated.y;
        }
        if (!moved) break;
      }

      // anyone the traversal missed: evenly on an extra outer ring
      const strays = nodes.filter((n) => !pos.has(n.id));
      if (strays.length) {
        const g = Math.max(...nodes.map((n) => n.gen), 1) + 1;
        const R = ringRadiusOf(g);
        strays.forEach((n, i) => {
          const ang = -Math.PI / 2 + ((i + 0.5) / strays.length) * Math.PI * 2;
          pos.set(n.id, polar(ang, R, n.r));
          angleOf.set(n.id, ang);
          ringOf.set(n.id, g);
        });
      }

      // ── per-ring maximum radius, for the ellipse the rings are drawn on ──
      const ringMax = new Map<number, number>();
      for (const n of nodes) {
        const p = pos.get(n.id);
        if (!p || n.gen === 0) continue;
        // radius in the unit-circle frame
        const rr = Math.hypot((p.x - cx) / a0x, (p.y - cy) / a0y);
        ringMax.set(n.gen, Math.max(ringMax.get(n.gen) ?? 0, rr));
      }

      posRef.current = pos;
      angleRef.current = angleOf;
      ringRef.current = ringOf;
      midAngleRef.current = midAngleOfUnit;
      ringMaxRef.current = ringMax;
    },
    [nodes, peopleById, rootUnion, tree.unions, maxGen, size.w]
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
    // the rings are drawn on an ellipse with the canvas's own proportions, so
    // a phone gets a tall map and a desktop a wide one instead of a circle
    // stranded in the middle of a rectangle
    const nextShape =
      size.w / Math.max(1, size.h) < 0.78
        ? { x: 0.78, y: 1.16 }
        : { x: 1.22, y: 0.86 };
    setShape(nextShape);
    layout(0, 0, nextShape);

    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const n of nodes) {
      const p = posRef.current.get(n.id);
      if (!p) continue;
      x0 = Math.min(x0, p.x - n.r - 6);
      x1 = Math.max(x1, p.x + n.r + 6);
      y0 = Math.min(y0, p.y - n.r - 6);
      y1 = Math.max(y1, p.y + n.r + 6);
    }
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    // asymmetric: the search field and zoom pills float over the top of the
    // canvas, so a medallion fits under them or not at all
    const padSide = 34;
    const padTop = 62;
    const padBottom = 34;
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
    if (!(e.target as Element).closest("[data-node-id]")) setHovered(null);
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

  /**
   * Marriage-year badges, placed and then separated.
   *
   * A badge is 38x17, which is wider than a gen-3 medallion, so on a busy ring
   * the naive "push it off the chain" position regularly lands on a cousin.
   * This resolves each badge against every medallion and against the badges
   * already placed: nudge it along its own chain axis first (cheapest, keeps
   * the badge reading as part of that marriage), and only then rotate it.
   */
  const badgePlacements = useMemo(() => {
    const out = new Map<string, { x: number; y: number }>();
    const couples = edges
      .filter((e) => e.kind === "spouse" && e.marriedYear)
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
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const nx = -uy;
        const ny = ux;
        const outward = mid.x * nx + mid.y * ny >= 0 ? 1 : -1;
        return { id: e.id, mid, nx, ny, outward, ra, rb };
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    const nodePts = nodes
      .map((n) => {
        const p = posRef.current.get(n.id);
        return p ? { x: p.x, y: p.y, r: n.r } : null;
      })
      .filter((p): p is { x: number; y: number; r: number } => Boolean(p));

    const BADGE_W = 38;
    const BADGE_H = 17;
    // name labels under each medallion are obstacles too: a badge landing on
    // one turns "Marcelo" and "1928" into a single unreadable string
    const labelBoxes = nodes
      .map((n) => {
        const p = posRef.current.get(n.id);
        if (!p) return null;
        const w = (firstWord(n.person.fullName).length || 4) * 7.2 + 6;
        return { x: p.x, y: p.y + n.r + 15, w, h: 17 };
      })
      .filter((b): b is { x: number; y: number; w: number; h: number } =>
        Boolean(b)
      );

    const hitsBox = (
      x: number,
      y: number,
      w: number,
      h: number
    ): boolean =>
      labelBoxes.some(
        (b) =>
          Math.abs(x - b.x) < (w + b.w) / 2 + 2 &&
          Math.abs(y - b.y) < (h + b.h) / 2 + 2
      );

    const hitsNode = (x: number, y: number) =>
      nodePts.some((p) => {
        // circle vs rounded box, approximated generously
        const cx = Math.max(
          Math.abs(x - p.x) - BADGE_W / 2,
          0
        );
        const cy = Math.max(
          Math.abs(y - p.y) - BADGE_H / 2,
          0
        );
        return Math.hypot(cx, cy) < p.r + 3;
      });

    const placed: Array<{ x: number; y: number }> = [];
    for (const c of couples) {
      const baseLift = Math.max(c.ra, c.rb) + 11;
      let best: { x: number; y: number } | null = null;

      // try: straight out along the chain axis, then further out, then the
      // mirrored side — the badge is small, two or three candidates is enough
      for (const lift of [baseLift, baseLift + 12, baseLift + 22]) {
        for (const side of [c.outward, -c.outward]) {
          const x = c.mid.x + c.nx * lift * side;
          const y = c.mid.y + c.ny * lift * side;
          if (hitsNode(x, y)) continue;
          if (hitsBox(x, y, BADGE_W, BADGE_H)) continue;
          const crowded = placed.some(
            (p) => Math.abs(p.x - x) < BADGE_W * 0.95 && Math.abs(p.y - y) < BADGE_H + 3
          );
          if (crowded) continue;
          best = { x, y };
          break;
        }
        if (best) break;
      }
      if (!best) {
        best = {
          x: c.mid.x + c.nx * baseLift * c.outward,
          y: c.mid.y + c.ny * baseLift * c.outward,
        };
      }
      placed.push(best);
      out.set(c.id, best);
    }
    return out;
  }, [edges, nodes, byId, posRef.current.size]);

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

  /** everyone whose name or nickname contains the query */
  const matchedIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [] as string[];
    return nodes
      .filter((n) => {
        const p = peopleById.get(n.id);
        if (!p) return false;
        return (
          p.fullName.toLowerCase().includes(q) ||
          (p.nickname || "").toLowerCase().includes(q)
        );
      })
      .map((n) => n.id);
  }, [query, nodes, peopleById]);

  /**
   * Centre the camera on a set of people.
   *
   * Before this, searching only dimmed everyone else — on a 75-member clan the
   * one person you wanted could be a screen away with no way to know which
   * direction, which made the find box nearly useless at real size.
   */
  const focusOn = useCallback(
    (ids: string[], zoom?: number) => {
      const pts = ids
        .map((id) => posRef.current.get(id))
        .filter((p): p is { x: number; y: number } => Boolean(p));
      if (!pts.length) return;
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const cxg = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cyg = (Math.min(...ys) + Math.max(...ys)) / 2;
      const spread = Math.max(
        60,
        Math.max(...xs) - Math.min(...xs),
        Math.max(...ys) - Math.min(...ys)
      );
      setView((v) => {
        const k =
          zoom ??
          Math.min(
            2.2,
            Math.max(v.k, Math.min(size.w, size.h) / (spread + 260))
          );
        return {
          x: -cxg * k,
          y: -cyg * k + 10,
          k,
        };
      });
    },
    [size.w, size.h]
  );

  // A query that resolves to one person is a find request: take the user there.
  useEffect(() => {
    if (matchedIds.length === 1) focusOn(matchedIds);
  }, [matchedIds, focusOn]);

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
          <radialGradient id="fm-vignette" cx="50%" cy="50%" r="72%">
            <stop offset="0%" stopColor="#1f1f23" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#111113" stopOpacity="0.85" />
          </radialGradient>
          <radialGradient id="fm-sphere" cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#f5b041" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#f5b041" stopOpacity="0.03" />
          </radialGradient>
          <filter id="glow-yellow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-violet" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="glow-blue" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          {/* the blood lines carry a subtle red bloom, as in the reference */}
          <filter id="glow-blood" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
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

        <g transform={`translate(${size.w / 2 + view.x} ${size.h / 2 + view.y}) scale(${view.k})`}>
          {/* generation rings */}
          <g aria-hidden>
            {Array.from(new Set(nodes.map((n) => n.gen)))
              .sort((a, b) => a - b)
              .map((gen) => {
                const r = ringRadiusOf(gen);
                if (r === 0) return null;
                return (
                  <g key={`ring-${gen}`}>
                    <ellipse
                      cx={0}
                      cy={0}
                      rx={(ringMaxRef.current.get(gen) || r) * shape.x}
                      ry={(ringMaxRef.current.get(gen) || r) * shape.y}
                      fill="none"
                      stroke={RING_STROKE}
                      strokeWidth={1}
                      strokeDasharray="2 7"
                    />
                    <text
                      x={7}
                      y={-r * shape.y - 7}
                      fontSize={10}
                      letterSpacing="0.14em"
                      fill={RING_LABEL}
                    >
                      GEN {gen}
                    </text>
                  </g>
                );
              })}
          </g>

          {/* couple spheres — the reference's signature cue: a soft halo
              around each marriage, so a pair reads as a pair before you
              follow the chain between them */}
          <g aria-hidden pointerEvents="none">
            {edges
              .filter((e) => e.kind === "spouse")
              .map((e) => {
                const a = posRef.current.get(e.source);
                const b = posRef.current.get(e.target);
                if (!a || !b) return null;
                const gen = ringRef.current.get(e.source) ?? 1;
                const cx0 = (a.x + b.x) / 2;
                const cy0 = (a.y + b.y) / 2;
                const rad = Math.hypot(b.x - a.x, b.y - a.y) / 2 + 13;
                return (
                  <circle
                    key={`sphere-${e.id}`}
                    cx={cx0}
                    cy={cy0}
                    r={rad}
                    fill="url(#fm-sphere)"
                    stroke={GEN_ACCENT[Math.min(gen, GEN_ACCENT.length - 1)]}
                    strokeWidth={1.4}
                    strokeOpacity={0.32}
                    filter={`url(#glow-${glowKey(gen)})`}
                  />
                );
              })}
          </g>

          {/* spouse chains */}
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
                const span = Math.hypot(end.x - start.x, end.y - start.y);
                const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
                // The year badge belongs to the CHAIN, so it rides the chain's
                // own axis — pushed off the chord far enough to clear both
                // medallions. Pushing it radially outward instead (the old
                // behaviour) walked it along the ring into whichever cousin
                // happened to sit next door.
                const nx = -uy;
                const ny = ux;
                const lift = Math.max(ra, rb) + 11;
                // on the hub (gen 0) "outward" is ambiguous; below it, push
                // away from the centre so the badge lands on the outside of
                // the ring where there is empty sky
                const outward = mid.x * nx + mid.y * ny >= 0 ? 1 : -1;
                const spot = badgePlacements.get(e.id);
                const bx = spot?.x ?? mid.x + nx * lift * outward;
                const by = spot?.y ?? mid.y + ny * lift * outward;

                return (
                  <g key={e.id}>
                    <g transform={`translate(${start.x} ${start.y}) rotate(${angle})`}>
                      <ChainLink span={span} />
                    </g>
                    {e.marriedYear ? (
                      <g transform={`translate(${bx} ${by})`}>
                        <rect
                          x={-19}
                          y={-8.5}
                          width={38}
                          height={17}
                          rx={8.5}
                          fill="#1c1c20"
                          stroke={SPOUSE}
                          strokeWidth={1.1}
                          opacity={0.95}
                        />
                        <text
                          y={3.8}
                          fontSize={10}
                          fontWeight={700}
                          textAnchor="middle"
                          fill={SPOUSE}
                        >
                          {e.marriedYear}
                        </text>
                      </g>
                    ) : null}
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

              const parentRing = ringRef.current.get(group.fromCouple[0]) ?? 0;
              const childRing = Math.max(
                ...group.kids.map(
                  (k) => ringRef.current.get(k.id) ?? parentRing + 1
                )
              );
              // The trunk leaves through the couple's own gap and stops in the
              // empty annulus below their ring. Siblings then fan from a point
              // ON that spine, so the whole family reads as one branch instead
              // of a set of chords — and a wide family never inflates into a
              // giant arc band across the canvas.
              const trunkOut = midAngleRef.current.get(group.unionId) ?? 0;
              // The corridor is the empty annulus just inside the CHILDREN's
              // ring. Placing it there means the per-child legs are short
              // radial drops, and the only long arc carries the whole family,
              // which reads as one branch instead of a set of chords.
              const corridor =
                ringRadiusOf(childRing) -
                nodeRadiusOf(childRing) -
                (NODE_PAD + 2) -
                (childRing > 1 ? 6 : 0);
              const pt = (angle: number, radius: number) => ({
                x: Math.cos(angle) * radius * shape.x,
                y: Math.sin(angle) * radius * shape.y,
              });
              // Founders sit at the centre, where "their wedge's mid angle" is
              // meaningless: each root child gets its own straight spoke, and
              // the family arc is skipped, so the hub never knots.
              const hub =
                parentRing === 0
                  ? { x: ox, y: oy }
                  : pt(trunkOut, corridor);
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
                    return (
                      <path
                        key={k.id}
                        d={`M${f(ox)} ${f(oy)}L${f(ex)} ${f(ey)}`}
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
                  <circle
                    cx={ox}
                    cy={oy}
                    r={2.6}
                    fill={BLOOD}
                    opacity={0.95}
                    style={{ filter: "url(#glow-blood)" }}
                  />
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
                  onPointerLeave={(e) => {
                    // a touch produces a leave immediately after the tap; keep
                    // the label until something else is tapped or the canvas
                    // itself is touched
                    if (e.pointerType === "touch") return;
                    setHovered((h) => (h === n.id ? null : h));
                  }}
                  onFocus={() => setHovered(n.id)}
                  onBlur={() => setHovered((h) => (h === n.id ? null : h))}
                  onClick={() => {
                    // on a phone there is no hover, so a tap must reveal the
                    // name as well as opening the profile
                    setHovered(n.id);
                    onPersonClick?.(n.id);
                  }}
                  tabIndex={0}
                  role={onPersonClick ? "button" : undefined}
                  aria-label={`${n.person.fullName}${n.person.nickname ? `, “${n.person.nickname}”` : ""}${deceased ? ", in memoriam" : ""}`}
                >
                  {n.marriedIn && (
                    <circle
                      r={n.r + 3.5}
                      fill="none"
                      stroke={SPOUSE}
                      strokeWidth={1.3}
                      opacity={0.8}
                    />
                  )}

                  {(() => {
                    // Obsidian node: dark disc, luminous generation ring, the
                    // photo or initials inside, and the name in italic beneath
                    // — the reference draws names, and with avatars this large
                    // a bare monogram is not enough to read a clan.
                    const accent = GEN_ACCENT[Math.min(n.gen, GEN_ACCENT.length - 1)];
                    const ring = isHover ? "#ffffff" : accent;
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
                          style={{ filter: `url(#glow-${glowKey(n.gen)})` }}
                        />
                        <text
                          // The founding pair sit side by side at the hub and
                          // their names are wider than the gap between them, so
                          // each label is pushed OUTWARD from the marriage
                          // midpoint rather than nudged a few pixels.
                          x={n.gen === 0 ? (p.x < 0 ? -18 : 18) : 0}
                          y={n.r + (n.gen === 0 ? 19 : 15) * Math.max(0.8, nodeScale)}
                          fill={INK_DIM}
                          fontSize={(n.gen === 0 ? 12 : 13) * Math.max(0.82, nodeScale)}
                          fontStyle="italic"
                          style={{
                            paintOrder: "stroke",
                            stroke: CANVAS_BG,
                            strokeWidth: 3.5,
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
      <div className="absolute left-3 top-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setFindOpen((o) => !o)}
          aria-label={findOpen ? "Close search" : "Find a member"}
          aria-expanded={findOpen}
          className="grid h-[34px] w-[34px] shrink-0 place-items-center overflow-hidden rounded-full border border-white/15 bg-white/5 text-[#e4e4e7] hover:bg-white/10"
        >
          {/* The icon is a ligature in the Material Symbols font. If that font
              is blocked or slow, the span would otherwise render the word
              "search" and blow the pill out to 120px wide, so the glyph area is
              clipped to the button and a plain-text fallback sits underneath. */}
          <span
            aria-hidden
            className="material-symbols-outlined block max-h-[17px] max-w-[17px] overflow-hidden text-[17px] leading-[17px]"
          >
            {findOpen ? "close" : "search"}
          </span>
        </button>
        {findOpen && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a member…"
            aria-label="Find a member"
            autoFocus
            className="min-w-0 flex-1 rounded-full border border-white/15 bg-white/5 py-1.5 pl-3 pr-3 text-[12px] text-[#e4e4e7] placeholder:text-white/35 focus:border-[#4ea8de] focus:outline-none"
            style={{ width: "min(11rem, 40vw)" }}
          />
        )}
      </div>

      {/* what the find box found — name + generation, tap to travel */}
      {query.trim() && (
        <div className="absolute left-3 top-14 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#9a9aa2]">
            {matchedIds.length === 0
              ? "No match"
              : `${matchedIds.length} ${matchedIds.length === 1 ? "match" : "matches"}`}
          </span>
          {matchedIds.slice(0, 4).map((id) => {
            const p = peopleById.get(id);
            const n = byId.get(id);
            if (!p) return null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => focusOn([id])}
                className="max-w-[10.5rem] truncate rounded-full border border-white/20 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#e4e4e7] hover:border-[#f5b041]"
                title={p.fullName}
              >
                {p.fullName.split(" ")[0]}
                <span className="ml-1 font-normal text-[#7d7d86]">
                  G{n?.gen ?? 0}
                </span>
              </button>
            );
          })}
          {matchedIds.length > 4 && (
            <span className="text-[10px] text-[#7d7d86]">
              +{matchedIds.length - 4} more
            </span>
          )}
        </div>
      )}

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
          onClick={() => {
            setQuery("");
            setFindOpen(false);
            setFitKey((k) => k + 1);
          }}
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

/**
 * Two interlocking link ovals at a FIXED glyph size, centred on the span.
 * Scaling the links with the span made them degenerate into dashes when two
 * medallions sat close together.
 */
function ChainLink({ span }: { span: number }) {
  const linkLen = 13;
  const linkH = 7.5;
  const overlap = 3.5;
  const glyph = linkLen * 2 - overlap;
  if (span <= 2) return null;
  const scale = Math.min(1, span / glyph);
  const start = (span - glyph * scale) / 2;
  const mid = span / 2;

  return (
    <g
      stroke={SPOUSE}
      strokeWidth={2.2}
      style={{ filter: "url(#glow-blue)" }}
      fill="none"
      strokeLinecap="round"
      transform={`translate(${mid} 0) scale(${scale} 1) translate(${-mid} 0)`}
    >
      <rect x={start} y={-linkH / 2} width={linkLen} height={linkH} rx={linkH / 2} ry={linkH / 2} />
      <rect
        x={start + linkLen - overlap}
        y={-linkH / 2}
        width={linkLen}
        height={linkH}
        rx={linkH / 2}
        ry={linkH / 2}
      />
      <path
        d={`M${start + linkLen - overlap - 1.4} ${-linkH / 2 + 0.8}h${overlap + 2.8}`}
        stroke={CANVAS_BG}
        strokeWidth={2.6}
      />
      <path
        d={`M${start + linkLen - overlap - 1.4} ${linkH / 2 - 0.8}h${overlap + 2.8}`}
        stroke={CANVAS_BG}
        strokeWidth={2.6}
      />
    </g>
  );
}
