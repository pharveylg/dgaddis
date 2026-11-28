"use client";

import React, { useMemo, useState } from "react";
import {
  BRANCH_PALETTES,
  FamilyTreeConfig,
  PersonBranch,
  sortChildIdsByBirthYear,
  TreePerson,
  TreeUnion,
} from "@/lib/family";

/**
 * Radial ("sunburst") view of the clan tree.
 *
 * The full-screen landscape view has a wide-but-short area to fill. A top-down
 * tree is width-hungry and height-poor in that shape — on a rotated 390x844
 * phone the botanical canvas (1642x877) had to shrink to ~15% to fit. A radial
 * layout instead grows outward from a centre, so the available *height* sets a
 * usable diameter and every generation becomes a ring, which uses that short
 * wide space far more efficiently.
 *
 * Rings: generation 0 (the progenitors) is the hub, generation 1 the first ring,
 * and so on. Each branch (1st-Gen child of the root couple) owns an angular
 * wedge, so descendants stay in the slice belonging to their founder and the
 * branch colours still read as branch membership.
 */

interface RadialTreeChartProps {
  tree: FamilyTreeConfig;
  /** Highlight ring focus, if the parent wants to dim non-matching branches. */
  activeBranchId?: string | null;
  onSelectBranch?: (branchId: string | null) => void;
}

interface RingNode {
  id: string;
  person: TreePerson;
  union?: TreeUnion;
  depth: number;
  /** Angle in radians, 0 = pointing up, increasing clockwise. */
  angle: number;
  /** Angular half-width available to this node's wedge. */
  span: number;
  branchId: string | null;
  children: RingNode[];
}

const DEPTH_LIMIT = 8;

function getBranchStroke(branch: PersonBranch): string {
  return (BRANCH_PALETTES[branch] || BRANCH_PALETTES.root).accentHex;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function RadialTreeChart({
  tree,
  activeBranchId = null,
  onSelectBranch,
}: RadialTreeChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);

  const model = useMemo(() => {
    const peopleById = new Map(tree.people.map((p) => [p.id, p]));
    const rootUnion =
      tree.unions.find((u) => u.id === tree.rootUnionId) ||
      tree.unions[0] ||
      null;
    if (!rootUnion) return null;

    const unionsByParent = new Map<string, TreeUnion[]>();
    for (const u of tree.unions) {
      for (const pid of [u.personAId, u.personBId]) {
        if (!pid) continue;
        const list = unionsByParent.get(pid) || [];
        list.push(u);
        unionsByParent.set(pid, list);
      }
    }

    const visited = new Set<string>();
    let maxDepth = 0;

    // How many leaf descendants hang under a union — used to give each subtree
    // a slice of its parent's wedge proportional to its size.
    function countLeaves(union: TreeUnion, depth = 0): number {
      if (depth > DEPTH_LIMIT) return 1;
      const kids = union.childrenIds
        .map((cid) => peopleById.get(cid))
        .filter((p): p is TreePerson => Boolean(p));
      if (kids.length === 0) return 1;
      let total = 0;
      for (const kid of kids) {
        const subs = unionsByParent.get(kid.id) || [];
        if (subs.length === 0) total += 1;
        else total += subs.reduce((acc, cu) => acc + countLeaves(cu, depth + 1), 0);
      }
      return Math.max(1, total);
    }

    function build(
      union: TreeUnion,
      depth: number,
      angle: number,
      span: number,
      branchId: string | null
    ): RingNode | null {
      if (visited.has(union.id) || depth > DEPTH_LIMIT) return null;
      visited.add(union.id);

      const personA = peopleById.get(union.personAId);
      if (!personA) return null;
      const personB = union.personBId
        ? peopleById.get(union.personBId)
        : undefined;

      maxDepth = Math.max(maxDepth, depth);

      // Sort children by birth year so siblings run around the ring in order,
      // matching the chronological ordering the rest of the app uses.
      const sortedIds = sortChildIdsByBirthYear(union.childrenIds, peopleById);
      const childEntries = sortedIds
        .map((cid) => peopleById.get(cid))
        .filter((p): p is TreePerson => Boolean(p));

      // Descendants must fit INSIDE the parent's wedge, not spread across the
      // whole ring again. Allocating each level a full `span / count` slot made
      // grandchildren drift far wider than their founder's slice and pushed
      // deep leaf nodes clean outside the chart radius, so they were clipped.
      // Here the parent's span is spent once: each child gets a fraction of it
      // in proportion to how many leaves hang under it, which keeps every
      // generation nested inside its branch.
      const childLeaves = childEntries.map((child) => {
        const subs = (unionsByParent.get(child.id) || []).filter(
          (cu) => !visited.has(cu.id)
        );
        if (subs.length === 0) return 1;
        return subs.reduce(
          (acc, cu) => acc + Math.max(1, countLeaves(cu)),
          0
        );
      });
      const totalLeaves = childLeaves.reduce((a, b) => a + b, 0) || 1;
      const children: RingNode[] = [];
      let cursor = angle - span / 2;

      childEntries.forEach((child, index) => {
        const childSpan = (span * childLeaves[index]) / totalLeaves;
        const childAngle = cursor + childSpan / 2;
        cursor += childSpan;

        const childUnions = (unionsByParent.get(child.id) || []).filter(
          (cu) => !visited.has(cu.id)
        );

        // Generation 1 sets who owns which wedge, for colouring and filtering.
        const childBranchId = depth === 0 ? child.id : branchId;

        if (childUnions.length > 0) {
          let placed = false;
          for (const cu of childUnions) {
            const built = build(cu, depth + 1, childAngle, childSpan, childBranchId);
            if (built) {
              children.push(built);
              placed = true;
            }
          }
          if (!placed) {
            maxDepth = Math.max(maxDepth, depth + 1);
            children.push({
              id: `leaf-${child.id}`,
              person: child,
              depth: depth + 1,
              angle: childAngle,
              span: childSpan,
              branchId: childBranchId,
              children: [],
            });
          }
        } else {
          maxDepth = Math.max(maxDepth, depth + 1);
          children.push({
            id: `leaf-${child.id}`,
            person: child,
            depth: depth + 1,
            angle: childAngle,
            span: childSpan,
            branchId: childBranchId,
            children: [],
          });
        }
      });

      return {
        id: union.id,
        person: personA,
        union,
        depth,
        angle,
        span,
        branchId,
        children,
      };
    }

    const root = build(rootUnion, 0, 0, Math.PI * 2, null);
    if (!root) return null;

    const nodes: RingNode[] = [];
    function collect(node: RingNode) {
      nodes.push(node);
      node.children.forEach(collect);
    }
    collect(root);

    // Generation 1 are the branch founders; they drive the legend and the
    // wedge highlighter, mirroring the branch filter on the /tree page.
    const branchNodes = nodes
      .filter((n) => n.depth === 1)
      .sort((a, b) => a.angle - b.angle);

    return { root, nodes, maxDepth, branchNodes };
  }, [tree]);

  if (!model) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-secondary/70">
        No tree data to display.
      </div>
    );
  }

  const { nodes, maxDepth } = model;

  // ── Geometry ────────────────────────────────────────────────────────────
  // The chart is built around a centre with a radius that is chosen from the
  // data, then the viewBox is the exact bounding square of the drawing. That
  // keeps the painted content centred and fully inside the SVG box: an earlier
  // version used a fixed 1000-unit viewBox and let rings grow past it, so nodes
  // were drawn outside the element's own box and got clipped.
  const HUB_RADIUS = 88;
  const NODE_MAX_R = 38;
  // Minimum distance from the hub to the first ring, so ring 1 never lands on
  // top of the centre when the tree is shallow (this tree has only 3 gens).
  const MIN_FIRST_RING = HUB_RADIUS + NODE_MAX_R + 42;

  const ringCount = Math.max(1, maxDepth); // rings beyond the hub
  const RING_STEP = 132;
  const OUTER = MIN_FIRST_RING + RING_STEP * (ringCount - 1) + NODE_MAX_R;
  const SIZE = OUTER * 2 + 20;
  const CENTER = SIZE / 2;

  function radiusFor(depth: number): number {
    if (depth <= 0) return 0;
    return MIN_FIRST_RING + RING_STEP * (depth - 1);
  }

  function polar(radius: number, angle: number) {
    // 0 rad points up; positive angles go clockwise.
    return {
      x: CENTER + radius * Math.sin(angle),
      y: CENTER - radius * Math.cos(angle),
    };
  }

  const hovered = hoveredId
    ? nodes.find((n) => n.id === hoveredId) || null
    : null;
  const focused = focusedId
    ? nodes.find((n) => n.id === focusedId) || null
    : null;
  const detail = hovered || focused;

  const dimFor = (node: RingNode) =>
    activeBranchId !== null &&
    node.branchId !== null &&
    node.branchId !== activeBranchId;

  return (
    <div className="flex h-full w-full items-center justify-center gap-3">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="h-full w-auto max-w-full"
        style={{ maxHeight: "100%" }}
        role="img"
        aria-label="Radial clan tree"
      >
        {/* Generation guide rings */}
        {Array.from({ length: ringCount }).map((_, i) => (
          <circle
            key={`guide-${i}`}
            cx={CENTER}
            cy={CENTER}
            r={radiusFor(i + 1)}
            fill="none"
            stroke="#e5ddd0"
            strokeWidth={1.5}
          />
        ))}

        {/* Connectors, drawn under the nodes */}
        {nodes.map((node) =>
          node.children.map((child) => {
            const from = polar(radiusFor(node.depth), node.angle);
            const to = polar(radiusFor(child.depth), child.angle);
            const color = getBranchStroke(child.person.branch);
            return (
              <line
                key={`edge-${node.id}-${child.id}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke={color}
                strokeWidth={2}
                strokeOpacity={
                  activeBranchId !== null && child.branchId !== activeBranchId
                    ? 0.12
                    : 0.42
                }
              />
            );
          })
        )}

        {/* Ring nodes */}
        {nodes.map((node) => {
          const point = polar(radiusFor(node.depth), node.angle);
          const hue = getBranchStroke(node.person.branch);
          const palette = BRANCH_PALETTES[node.person.branch] || BRANCH_PALETTES.root;
          const dim = dimFor(node);
          const r = NODE_MAX_R;
          return (
            <g
              key={node.id}
              opacity={dim ? 0.25 : 1}
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => setFocusedId(focusedId === node.id ? null : node.id)}
            >
              <circle
                cx={point.x}
                cy={point.y}
                r={r + 5}
                fill={hue}
                fillOpacity={
                  (hoveredId === node.id || focusedId === node.id) ? 0.35 : 0.16
                }
              />
              <circle
                cx={point.x}
                cy={point.y}
                r={r}
                fill="#fcf9f5"
                stroke={hue}
                strokeWidth={2.5}
              />
              <text
                x={point.x}
                y={point.y + r * 0.34}
                textAnchor="middle"
                fontSize={r * 0.95}
                fontWeight={700}
                fill={palette.accentHex}
                style={{ pointerEvents: "none" }}
              >
                {getInitials(node.person.fullName)}
              </text>
            </g>
          );
        })}

        {/* The hub: the progenitor couple */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={HUB_RADIUS * 0.82}
          fill="#00251c"
          stroke="#ffddae"
          strokeWidth={4}
        />
        <text
          x={CENTER}
          y={CENTER - 6}
          textAnchor="middle"
          fontSize={26}
          fontWeight={700}
          fill="#ffddae"
        >
          {getInitials(model.root.person.fullName)}
        </text>
        <text
          x={CENTER}
          y={CENTER + 26}
          textAnchor="middle"
          fontSize={18}
          fill="#a9cfc0"
        >
          {model.root.union?.personBId
            ? getInitials(
                tree.people.find(
                  (p) => p.id === model.root.union?.personBId
                )?.fullName || ""
              )
            : "ROOT"}
        </text>
      </svg>

      {/* The chart is square, so a wide landscape area always leaves spare
          width beside it. That space carries the branch legend instead of
          sitting empty, and doubles as the branch filter. */}
      <div className="hidden min-w-0 shrink-0 md:block" style={{ width: 190 }}>
        <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-secondary/60">
          Generations
        </p>
        <div className="mb-2.5 space-y-1">
          {model.branchNodes.map((node) => {
            const palette =
              BRANCH_PALETTES[node.person.branch] || BRANCH_PALETTES.root;
            const active = activeBranchId === node.branchId;
            return (
              <button
                key={node.id}
                type="button"
                onClick={() =>
                  onSelectBranch?.(active ? null : node.branchId)
                }
                className={`flex w-full items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition ${
                  active
                    ? "border-[#00695c]/40 bg-[#00695c]/10"
                    : "border-transparent hover:bg-[#00251c]/5"
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: palette.accentHex }}
                />
                <span className="truncate text-[10.5px] font-semibold text-primary">
                  {node.person.fullName}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-xl border border-branch-connector/70 bg-[#00251c]/[0.04] p-2">
          {detail ? (
            <>
              <p className="truncate text-[11px] font-bold text-primary">
                {detail.person.fullName}
              </p>
              <p className="mt-0.5 text-[10px] text-secondary/80">
                Gen {detail.depth} ·{" "}
                {
                  (BRANCH_PALETTES[detail.person.branch] ||
                    BRANCH_PALETTES.root).label
                }
              </p>
            </>
          ) : (
            <p className="text-[10px] leading-relaxed text-secondary/60">
              Centre is the progenitors; each ring is a generation. Tap a node
              to identify them, or a branch above to isolate it.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
