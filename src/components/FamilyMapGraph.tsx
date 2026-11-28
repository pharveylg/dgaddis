"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FamilyTreeConfig,
  TreePerson,
  TreeUnion,
  sortChildIdsByBirthYear,
} from "@/lib/family";
import { MourningRibbonSvg } from "./Avatar";

/**
 * Family Map — the clan as a network graph.
 *
 * Replaces the old botanical/branch-curve view. Two link kinds, and they always
 * mean different things, matching the Chart exactly:
 *
 *  - BLOOD (bright crimson, the only saturated line on the canvas): descends
 *    from a couple's union and terminates on each biological child's medallion.
 *  - SPOUSE (muted gold, drawn as a CHAIN — two interlocking links): joins the
 *    two partners and stops there. It never descends to children.
 *
 * GENERATION RINGS are enforced, not emergent: a pure force layout collapses
 * four generations into an unreadable blob. Each node is held on the ring for
 * its generation and only the ANGLE is free, so the tree reads as four
 * concentric bands at any member count.
 *
 * Nodes are avatars only. No names, dates or occupations except the marriage
 * year beside a spouse chain — the ring position already says the generation,
 * and the medallions carry the identity.
 */

interface FamilyMapGraphProps {
  tree: FamilyTreeConfig;
  surname: string;
  /** Kept for call-site parity with the old view; the graph re-fits on resize. */
  forceFitKey?: number;
  onPersonClick?: (personId: string) => void;
}

type EdgeKind = "blood" | "spouse";

interface GNode {
  id: string;
  person: TreePerson;
  gen: number;
  marriedIn: boolean;
  /** union this person belongs to as a partner (for spouse chains) */
  unionId: string | null;
  x: number;
  y: number;
  r: number;
  ax: number;
  ay: number;
  pinned: boolean;
}

interface GEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  marriedYear?: string;
  /** For blood edges: the couple the descent originates at (the union link). */
  fromCouple?: [string] | [string, string];
}

// ── palette ────────────────────────────────────────────────────────────────
// The blood line is the only bright thing on the canvas; everything else is
// deliberately desaturated so it recedes.
const BLOOD = "#d92d20";
const SPOUSE = "#c0a062";
const RING_STROKE = "#e4dac9";
const RING_LABEL = "#c3b6a0";

/** Ring radius per generation index, in graph units. */
const RING_RADIUS = [0, 96, 196, 282, 356];
/** Couples are laid out as a pair on their ring; no radial offset needed. */
const COUPLE_GAP = 40;
/** Node radius per generation — deeper generations are smaller. */
const NODE_RADIUS = [22, 17, 13, 10, 8];

const ringRadiusOf = (gen: number) =>
  RING_RADIUS[Math.min(gen, RING_RADIUS.length - 1)];

/**
 * How far apart the two partners of a couple sit, expressed as an ANGLE on the
 * ring: the chord between them must clear both medallions plus a gap for the
 * chain link. At small radius a fixed angle is useless (it collapses to a few
 * pixels), which is why this is derived rather than hard-coded.
 */
const coupleAngle = (radius: number, rA: number, rB: number) =>
  Math.min(Math.PI * 0.55, (rA + rB + COUPLE_GAP) / Math.max(1, radius));
const nodeRadiusOf = (gen: number) =>
  NODE_RADIUS[Math.min(gen, NODE_RADIUS.length - 1)];

/**
 * Derive the graph from the existing tree at render time — no separate model,
// no migration. BFS from the root union gives generations; anything that is
 * never a child of a union is married in.
 */
function deriveGraph(tree: FamilyTreeConfig) {
  const peopleById = new Map(tree.people.map((p) => [p.id, p]));
  const unionsById = new Map(tree.unions.map((u) => [u.id, u]));

  // who is a blood child of somebody
  const bloodChildren = new Set<string>();
  for (const u of tree.unions) {
    for (const c of u.childrenIds) bloodChildren.add(c);
  }

  const gen = new Map<string, number>();
  const rootUnion =
    unionsById.get(tree.rootUnionId) || tree.unions[0] || undefined;

  if (rootUnion) {
    gen.set(rootUnion.personAId, 0);
    if (rootUnion.personBId) gen.set(rootUnion.personBId, 0);
    const queue: Array<{ unionId: string; depth: number }> = [
      { unionId: rootUnion.id, depth: 0 },
    ];
    const seen = new Set<string>();
    while (queue.length) {
      const { unionId, depth } = queue.shift()!;
      if (seen.has(unionId)) continue;
      seen.add(unionId);
      const u = unionsById.get(unionId);
      if (!u) continue;
      for (const pid of [u.personAId, u.personBId]) {
        if (!pid) continue;
        const prev = gen.get(pid);
        if (prev === undefined || prev > depth) gen.set(pid, depth);
      }
      for (const cid of u.childrenIds) {
        const prev = gen.get(cid);
        if (prev === undefined || prev > depth + 1) gen.set(cid, depth + 1);
        const child = peopleById.get(cid);
        if (!child) continue;
        for (const cu of tree.unions) {
          if (cu.personAId === cid || cu.personBId === cid) {
            queue.push({ unionId: cu.id, depth: depth + 1 });
          }
        }
      }
    }
  }

  // married-in partners take their spouse's generation
  for (const u of tree.unions) {
    const a = gen.get(u.personAId);
    const b = u.personBId ? gen.get(u.personBId) : undefined;
    if (a !== undefined && b === undefined && u.personBId) {
      gen.set(u.personBId, a);
    } else if (b !== undefined && a === undefined) {
      gen.set(u.personAId, b);
    }
  }

  const unionOfPerson = new Map<string, TreeUnion>();
  for (const u of tree.unions) {
    if (!unionOfPerson.has(u.personAId)) unionOfPerson.set(u.personAId, u);
    if (u.personBId && !unionOfPerson.has(u.personBId)) {
      unionOfPerson.set(u.personBId, u);
    }
  }

  const nodes: GNode[] = tree.people.map((p) => {
    const g = gen.get(p.id) ?? 1;
    return {
      id: p.id,
      person: p,
      gen: g,
      marriedIn: !bloodChildren.has(p.id) && !(g === 0 && rootUnion && (p.id === rootUnion.personAId || p.id === rootUnion.personBId)),
      unionId: unionOfPerson.get(p.id)?.id ?? null,
      x: 0,
      y: 0,
      r: nodeRadiusOf(g),
      ax: 0,
      ay: 0,
      pinned: false,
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
    const kids = sortChildIdsByBirthYear(u.childrenIds, peopleById);
    const couple: [string] | [string, string] = u.personBId
      ? [u.personAId, u.personBId]
      : [u.personAId];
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

  return { nodes, edges };
}

const initials = (full: string) =>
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

const shortName = (full: string) => {
  const parts = full.replace(/\b(Jr|Sr|III|IV|MD|PhD)\.?\b/g, "").trim().split(/\s+/);
  return parts[parts.length - 1] || full;
};

export function FamilyMapGraph({
  tree,
  forceFitKey = 0,
  onPersonClick,
}: FamilyMapGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const { nodes, edges } = useMemo(() => deriveGraph(tree), [tree]);
  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [size, setSize] = useState({ w: 800, h: 520 });
  const [hovered, setHovered] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [fitKey, setFitKey] = useState(0);
  const [aspect, setAspect] = useState({ x: 1, y: 1 });

  // positions live in a ref: the layout runs once per tree/size change and we
  // never re-run physics on hover or search.
  const posRef = useRef(new Map<string, { x: number; y: number }>());
  const dragRef = useRef<{ id: string | null; panning: boolean; lastX: number; lastY: number }>({
    id: null,
    panning: false,
    lastX: 0,
    lastY: 0,
  });

  const generations = useMemo(
    () => Array.from(new Set(nodes.map((n) => n.gen))).sort((a, b) => a - b),
    [nodes]
  );

  // ── layout ───────────────────────────────────────────────────────────────
  // Angle-only relaxation on fixed rings. Springs pull partners together and
  // children toward their parents; same-ring repulsion keeps medallions apart.
  const layout = useCallback(
    (
      cx: number,
      cy: number,
      shape: { x: number; y: number } = { x: 1, y: 1 }
    ) => {
      /**
       * Radial TIDY layout — every couple owns an angular WEDGE and its
       * descendants stay inside it. Siblings split their parent's wedge in
       * proportion to the size of their own subtree.
       *
       * This is what guarantees the descent lines never cross: a couple's
       * offspring are always inside the slice of the circle the couple owns,
       * so no line from one branch can pass through another branch's children.
       * Two earlier attempts — spring relaxation and an even-angle fan — both
       * produced lines straight across the middle, because nothing constrained
       * a branch to stay within its own slice.
       */
      const peopleById = new Map(tree.people.map((p) => [p.id, p]));

      const unionOfChild = (cid: string) =>
        tree.unions.find((u) => u.personAId === cid) ||
        tree.unions.find((u) => u.personBId === cid) ||
        null;

      interface Unit {
        union: TreeUnion | null;
        persons: string[];
        children: Unit[];
        weight: number;
      }

      const seenUnions = new Set<string>();

      const build = (union: TreeUnion | null, single?: string): Unit => {
        if (!union) {
          return { union: null, persons: single ? [single] : [], children: [], weight: 1 };
        }
        if (seenUnions.has(union.id)) {
          return { union, persons: [], children: [], weight: 1 };
        }
        seenUnions.add(union.id);
        const persons = [union.personAId, union.personBId].filter(
          (id): id is string => Boolean(id) && peopleById.has(id)
        );
        const children = sortChildIdsByBirthYear(union.childrenIds, peopleById)
          .filter((cid) => peopleById.has(cid))
          .map((cid) => build(unionOfChild(cid), cid));
        const weight = children.length
          ? children.reduce((sum, c) => sum + c.weight, 0)
          : 1;
        return { union, persons, children, weight };
      };

      const rootUnion =
        tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0] || null;

      const pos = new Map<string, { x: number; y: number }>();
      // Ring shape is an ELLIPSE: a graph laid out as a circle wastes a tall
      // phone screen. Squares up on a wide canvas, stretches on a narrow one.
      const polar = (angle: number, radius: number) => ({
        x: cx + Math.cos(angle) * radius * shape.x,
        y: cy + Math.sin(angle) * radius * shape.y,
      });

      const placed = new Set<string>();

      const placeUnit = (unit: Unit, gen: number, a0: number, a1: number) => {
        const mid = (a0 + a1) / 2;

        if (gen === 0) {
          // Founders: a horizontal pair at the centre, read left to right, with
          // the chain between them. A radius of 0 would stack them.
          const [p1, p2] = unit.persons;
          const r = nodeRadiusOf(0);
          const gap = (p2 ? 2 * r + 26 : 0) / 2;
          if (p1) {
            pos.set(p1, { x: cx - gap, y: cy });
            placed.add(p1);
          }
          if (p2) {
            pos.set(p2, { x: cx + gap, y: cy });
            placed.add(p2);
          }
        } else {
          const R = ringRadiusOf(gen);
          if (unit.persons.length === 2) {
            const half = coupleAngle(R, nodeRadiusOf(gen), nodeRadiusOf(gen)) / 2;
            unit.persons.forEach((id, i) => {
              pos.set(id, polar(mid + (i === 0 ? -half : half), R * 1));
              placed.add(id);
            });
          } else if (unit.persons.length === 1) {
            pos.set(unit.persons[0], polar(mid, R));
            placed.add(unit.persons[0]);
          }
        }

        const total = unit.children.reduce((sum, c) => sum + c.weight, 0) || 1;
        let cursor = a0;
        for (const child of unit.children) {
          const span = (a1 - a0) * (child.weight / total);
          placeUnit(child, gen + 1, cursor, cursor + span);
          cursor += span;
        }
      };

      const rootUnit = build(rootUnion);
      // start at the top and go clockwise
      placeUnit(rootUnit, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);

      // Anyone the traversal never reached (unattached kin) goes on the
      // outermost ring, spread across the arcs the tree did not use.
      const strays = nodes.filter((n) => !placed.has(n.id));
      if (strays.length) {
        const outerGen = Math.max(...nodes.map((n) => n.gen), 1) + 1;
        const R = ringRadiusOf(outerGen);
        strays.forEach((n, i) => {
          const a = -Math.PI / 2 + ((i + 0.5) / strays.length) * Math.PI * 2;
          pos.set(n.id, polar(a, R));
        });
      }

      // anything still unplaced falls back to the outer ring
      for (const n of nodes) {
        if (!pos.has(n.id)) {
          const R = ringRadiusOf(n.gen);
          const a = -Math.PI / 2 + (nodes.indexOf(n) / nodes.length) * Math.PI * 2;
          pos.set(n.id, polar(a, R));
        }
      }

      posRef.current = pos;
    },
    [nodes, tree]
  );

  // measure the wrapper, then lay out and fit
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

  useEffect(() => {
    // wider boxes get a circular ring system; tall/narrow ones stretch vertically
    const ratio = size.w / Math.max(1, size.h);
    const shape =
      ratio < 0.75
        ? { x: 0.74, y: 1.14 }   // phone portrait: use the height
        : ratio < 1.2
        ? { x: 0.94, y: 1.0 }
        : { x: 1.0, y: 0.94 };
    layout(0, 0, shape);
    setAspect(shape);
    // fit the DRAWN bounds (not the theoretical ring) so nothing is clipped
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const n of nodes) {
      const p = posRef.current.get(n.id);
      if (!p) continue;
      x0 = Math.min(x0, p.x - n.r - 8);
      x1 = Math.max(x1, p.x + n.r + 8);
      y0 = Math.min(y0, p.y - n.r - 8);
      y1 = Math.max(y1, p.y + n.r + 8);
    }
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    // Fit the drawing to the box it actually has, allowing zoom-in when the
    // canvas is tall (a phone in portrait): fitting to min(w,h) left the graph
    // occupying about a third of the panel. Capped so medallions never bloat.
    const pad = 34;
    const k = Math.min(
      2.2,
      (size.w - pad) / w,
      (size.h - pad) / h
    );
    // re-centre: the bounds are not symmetric (founders sit at y=0, the deep
    // rings push outward), so a naive (0,0) fit leaves the drawing high.
    const midX = (x0 + x1) / 2;
    const midY = (y0 + y1) / 2;
    setView({ x: -midX * k, y: -midY * k, k });
  }, [layout, nodes, size.w, size.h, forceFitKey, fitKey]);

  // ── interaction ──────────────────────────────────────────────────────────
  const toGraph = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const r = svg.getBoundingClientRect();
    // invert: screen → (centre + view pan) → scale
    return {
      x: (clientX - r.left - r.width / 2 - view.x) / view.k,
      y: (clientY - r.top - r.height / 2 - view.y) / view.k,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const targetNode = (e.target as Element).closest("[data-node-id]");
    dragRef.current = {
      id: targetNode?.getAttribute("data-node-id") ?? null,
      panning: !targetNode,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d.id && !d.panning) return;
    if (d.panning) {
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      return;
    }
    if (!d.id) return;
    const p = toGraph(e.clientX, e.clientY);
    posRef.current = new Map(posRef.current).set(d.id, p);
    // nudge a repaint
    setHovered((h) => h);
  };

  const onPointerUp = () => {
    dragRef.current = { id: null, panning: false, lastX: 0, lastY: 0 };
  };

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setView((v) => ({ ...v, k: Math.min(3.4, Math.max(0.35, v.k * factor)) }));
  };

  const matches = (n: GNode) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      n.person.fullName.toLowerCase().includes(q) ||
      (n.person.nickname || "").toLowerCase().includes(q)
    );
  };

  const hoveredPerson = hovered ? byId.get(hovered)?.person ?? null : null;

  return (
    <div
      ref={wrapRef}
      className="relative w-full overflow-hidden rounded-2xl border border-branch-connector/70 bg-parchment-canvas shadow-sm"
      style={{ height: "clamp(420px, 68vh, 720px)" }}
    >
      <svg
        ref={svgRef}
        className="block h-full w-full touch-none select-none"
        role="img"
        aria-label={`Family map of the ${tree.people.length} members, showing four generations as concentric rings`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
      >
        <defs>
          <radialGradient id="fm-vignette" cx="50%" cy="50%" r="50%">
            <stop offset="60%" stopColor="#fbf7ef" stopOpacity="0" />
            <stop offset="100%" stopColor="#efe7d6" stopOpacity="0.55" />
          </radialGradient>
        </defs>

        <rect width="100%" height="100%" fill="url(#fm-vignette)" />

        <g transform={`translate(${size.w / 2 + view.x} ${size.h / 2 + view.y}) scale(${view.k})`}>
          {/* generation rings: the thing that makes 4 generations legible */}
          <g aria-hidden>
            {generations.map((gen) => {
              const r = ringRadiusOf(gen);
              if (r === 0) return null;
              return (
                <g key={`ring-${gen}`}>
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={r * aspect.x}
                    ry={r * aspect.y}
                    fill="none"
                    stroke={RING_STROKE}
                    strokeWidth={1}
                    strokeDasharray="2 7"
                  />
                  <text
                    x={6}
                    y={-r * aspect.y - 6}
                    fontSize={9}
                    letterSpacing="0.12em"
                    fill={RING_LABEL}
                  >
                    GEN {gen}
                  </text>
                </g>
              );
            })}
          </g>

          {/* spouse chains first so blood lines sit on top */}
          <g aria-hidden>
            {edges
              .filter((e) => e.kind === "spouse")
              .map((e) => {
                const a = posRef.current.get(e.source);
                const b = posRef.current.get(e.target);
                if (!a || !b) return null;
                const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const len = Math.hypot(dx, dy) || 1;
                // trim the chain so it meets each medallion's edge, not its centre
                const ra = byId.get(e.source)?.r ?? 12;
                const rb = byId.get(e.target)?.r ?? 12;
                const pa = { x: a.x + (dx / len) * ra, y: a.y + (dy / len) * ra };
                const pb = { x: b.x - (dx / len) * rb, y: b.y - (dy / len) * rb };
                const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                const chainLen = Math.hypot(pb.x - pa.x, pb.y - pa.y);
                return (
                  <g key={e.id}>
                    <g transform={`translate(${pa.x} ${pa.y}) rotate(${angle})`}>
                      <ChainLink length={chainLen} />
                    </g>
                    {e.marriedYear
                      ? (() => {
                          // Sit the badge on the outward side of the chain so it
                          // never lands on a medallion: push it away from the
                          // ring centre along the couple's own normal.
                          const rA = byId.get(e.source)?.r ?? 12;
                          const lift = rA + 7;
                          const ux = -(dy / len);
                          const uy = dx / len;
                          const outward = mid.x * ux + mid.y * uy;
                          const sign = outward >= 0 ? 1 : -1;
                          return (
                            <g
                              transform={`translate(${mid.x + ux * lift * sign} ${
                                mid.y + uy * lift * sign
                              })`}
                            >
                              <rect
                                x={-17}
                                y={-7.5}
                                width={34}
                                height={15}
                                rx={7.5}
                                fill="#fffdf8"
                                stroke={SPOUSE}
                                strokeWidth={1}
                                opacity={0.97}
                              />
                              <text
                                y={3.6}
                                fontSize={9.5}
                                fontWeight={700}
                                textAnchor="middle"
                                fill={SPOUSE}
                              >
                                {e.marriedYear}
                              </text>
                            </g>
                          );
                        })()
                      : null}
                  </g>
                );
              })}
          </g>

          {/* blood lines — bright, and the only saturated thing here */}
          <g aria-hidden>
            {edges
              .filter((e) => e.kind === "blood")
              .map((e) => {
                const child = posRef.current.get(e.target);
                if (!child) return null;

                // The descent ORIGINATES AT THE UNION, not at one parent's
                // medallion. Anchoring on partner A (the previous approach)
                // drew a chord clean across the ring whenever the blood parent
                // happened to sit on the far side of the couple.
                const partners = (e.fromCouple ?? [e.source])
                  .map((id) => posRef.current.get(id))
                  .filter((p): p is { x: number; y: number } => Boolean(p));
                if (!partners.length) return null;
                const ox =
                  partners.reduce((sum, p) => sum + p.x, 0) / partners.length;
                const oy =
                  partners.reduce((sum, p) => sum + p.y, 0) / partners.length;

                const dx = child.x - ox;
                const dy = child.y - oy;
                const len = Math.hypot(dx, dy) || 1;
                const rb = byId.get(e.target)?.r ?? 12;
                const ex = child.x - (dx / len) * (rb + 1);
                const ey = child.y - (dy / len) * (rb + 1);

                const dim =
                  Boolean(query.trim()) &&
                  ![e.source, e.target].some((id) => {
                    const n = byId.get(id);
                    return n ? matches(n) : false;
                  });

                return (
                  <g key={e.id} opacity={dim ? 0.08 : 1}>
                    <line
                      x1={ox}
                      y1={oy}
                      x2={ex}
                      y2={ey}
                      stroke={BLOOD}
                      strokeWidth={1.7}
                      strokeLinecap="round"
                      opacity={0.85}
                    />
                    {/* where the descent leaves the couple */}
                    <circle cx={ox} cy={oy} r={1.7} fill={BLOOD} opacity={0.9} />
                  </g>
                );
              })}
          </g>

          {/* avatars only — no names, no dates */}
          <g>
            {nodes.map((n) => {
              const p = posRef.current.get(n.id);
              if (!p) return null;
              const hit = matches(n);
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
                  onClick={() => onPersonClick?.(n.id)}
                >
                  {n.marriedIn && (
                    <circle
                      r={n.r + 3.5}
                      fill="none"
                      stroke={SPOUSE}
                      strokeWidth={1.3}
                      opacity={0.85}
                    />
                  )}
                  {n.person.photoUrl ? (
                    <>
                      <image
                        href={n.person.photoUrl}
                        x={-n.r}
                        y={-n.r}
                        width={n.r * 2}
                        height={n.r * 2}
                        clipPath={`circle(${n.r}px at ${n.r}px ${n.r}px)`}
                        preserveAspectRatio="xMidYMid slice"
                      />
                      <circle
                        r={n.r}
                        fill="none"
                        stroke={deceased ? "#b9a98f" : isHover ? "#1f3d33" : "#fffdf8"}
                        strokeWidth={isHover ? 2.4 : 1.8}
                      />
                    </>
                  ) : (
                    <>
                      <circle
                        r={n.r}
                        fill={branchFill(n.person.branch)}
                        stroke={isHover ? "#1f3d33" : "#fffdf8"}
                        strokeWidth={isHover ? 2.4 : 1.8}
                      />
                      <text
                        fontSize={Math.max(8, n.r * 0.72)}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#fffdf8"
                        fontWeight={700}
                      >
                        {initials(n.person.fullName)}
                      </text>
                    </>
                  )}
                  {deceased && (
                    <g transform={`translate(${n.r - 5} ${n.r - 5})`}>
                      <circle r={6} fill="#1b1817" opacity={0.9} />
                      <g style={{ color: "#ffddae" }}>
                        <MourningRibbonSvg className="h-2.5 w-2.5" />
                      </g>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </g>
      </svg>

      {/* hover label — the only place a name appears, so the canvas stays clean */}
      {hoveredPerson && (
        <div className="pointer-events-none absolute bottom-3 left-3 rounded-xl border border-surface-variant bg-white/95 px-3 py-2 shadow-md backdrop-blur-xs">
          <p className="text-xs font-bold text-primary">
            {hoveredPerson.fullName}
          </p>
          <p className="text-[11px] text-bark-muted">
            {hoveredPerson.nickname ? `“${hoveredPerson.nickname}” · ` : ""}
            {[hoveredPerson.born, hoveredPerson.died].filter(Boolean).join("–") ||
              "years unknown"}{" "}
            · Gen {byId.get(hoveredPerson.id)?.gen ?? 0}
          </p>
        </div>
      )}

      {/* controls */}
      <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full border border-surface-variant bg-white/90 px-1.5 py-1 shadow-xs backdrop-blur-xs">
        <button
          type="button"
          onClick={() => setView((v) => ({ ...v, k: Math.min(3.4, v.k * 1.15) }))}
          aria-label="Zoom in"
          className="rounded-full p-1.5 text-primary hover:bg-surface-container"
        >
          <span className="material-symbols-outlined text-[17px]">add</span>
        </button>
        <button
          type="button"
          onClick={() => setView((v) => ({ ...v, k: Math.max(0.35, v.k / 1.15) }))}
          aria-label="Zoom out"
          className="rounded-full p-1.5 text-primary hover:bg-surface-container"
        >
          <span className="material-symbols-outlined text-[17px]">remove</span>
        </button>
        <button
          type="button"
          onClick={() => setFitKey((k) => k + 1)}
          className="rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-primary hover:bg-surface-container"
        >
          Reset
        </button>
      </div>

      <div className="absolute left-3 top-3">
        <div className="relative">
          <span className="material-symbols-outlined pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[15px] text-bark-muted">
            search
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a member…"
            className="w-40 rounded-full border border-surface-variant bg-white/90 py-1.5 pl-7 pr-3 text-[11px] text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <p className="pointer-events-none absolute bottom-3 right-3 hidden text-[10px] text-bark-muted sm:block">
        drag to pan · scroll to zoom · hover for a name
      </p>
    </div>
  );
}

/**
 * A chain link: two interlocking rounded rectangles. Drawn horizontally from
 * x=0 with the given length so it can be rotated onto the couple's axis.
 * Deliberately muted — the marriage is context, the blood is the subject.
 */
function ChainLink({ length }: { length: number }) {
  if (length <= 2) return null;

  // Two interlocking oval links, centred on the span and drawn at a FIXED size
  // so the glyph still reads as a chain when two medallions sit close together
  // (scaling the links to the span made them degenerate into dashes).
  const linkLen = 13;
  const linkH = 7;
  const overlap = 3.5;
  const total = linkLen * 2 - overlap;
  const scale = Math.min(1, length / total);
  const start = (length - total * scale) / 2;
  const mid = start + (total * scale) / 2;

  return (
    <g
      stroke={SPOUSE}
      strokeWidth={1.7}
      fill="none"
      strokeLinecap="round"
      opacity={0.95}
      transform={`translate(${mid} 0) scale(${scale} 1) translate(${-mid} 0)`}
    >
      <rect
        x={start}
        y={-linkH / 2}
        width={linkLen}
        height={linkH}
        rx={linkH / 2}
        ry={linkH / 2}
      />
      <rect
        x={start + linkLen - overlap}
        y={-linkH / 2}
        width={linkLen}
        height={linkH}
        rx={linkH / 2}
        ry={linkH / 2}
      />
      {/* knock a notch out of the first link so they look interlocked */}
      <path
        d={`M${start + linkLen - overlap - 1.2} ${-linkH / 2 + 0.6}
            h${overlap + 2.4}`}
        stroke="#fbf7ef"
        strokeWidth={2.4}
      />
      <path
        d={`M${start + linkLen - overlap - 1.2} ${linkH / 2 - 0.6}
            h${overlap + 2.4}`}
        stroke="#fbf7ef"
        strokeWidth={2.4}
      />
    </g>
  );
}
