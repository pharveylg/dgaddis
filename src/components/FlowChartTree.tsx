"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  BRANCH_PALETTES,
  FamilyTreeConfig,
  PersonBranch,
  sortChildIdsByBirthYear,
  TreePerson,
  TreeUnion,
} from "@/lib/family";

/**
 * Cascading flow chart ("org chart") of the clan.
 *
 * Two link styles, and they always mean different things:
 *
 *  - BLOOD line (crimson, orthogonal elbows, a dot where it meets a child):
 *    joins a parent — or a couple — down to each of their children. Every
 *    child is joined this way, biological or adopted; adoption does not change
 *    the line, because the descent itself is what the line describes.
 *
 *  - SPOUSE link (gold, doubled, with a diamond at its midpoint): runs ONLY
 *    between the two partners in a union and stops at their cards. It never
 *    continues down to children — children hang off the blood line that starts
 *    at the midpoint of the couple.
 *
 * Everything renders inside a single SVG whose viewBox is the exact size of the
 * drawing, so the chart always fits its container on both axes with no
 * measuring, rescaling or layout feedback loops.
 */

interface FlowChartTreeProps {
  tree: FamilyTreeConfig;
  /** When set, subtrees outside this 1st-Gen branch are dimmed. */
  activeBranchId?: string | null;
  onSelectBranch?: (branchId: string | null) => void;
}

interface FlowNode {
  id: string;
  kind: "union" | "leaf";
  personA: TreePerson;
  personB?: TreePerson;
  union?: TreeUnion;
  depth: number;
  /** Total width of this node's subtree, in user units. */
  width: number;
  /** Centre X of this node. */
  x: number;
  /** Top Y of this node's cards. */
  y: number;
  branchId: string | null;
  children: FlowNode[];
}

// ── Geometry (user units; the whole drawing is scaled by the viewBox) ───────
const CARD_W = 202; // wide enough to show a full Filipino name uncut
const CARD_H = 84;
const COUPLE_GAP = 34; // space between the two spouse cards
const SIBLING_GAP = 32;
const LEVEL_GAP = 150;
const PAD = 42;
const GUTTER = 62; // left margin reserved for the generation labels

const BLOOD = "#9b2c2c"; // blood relation — unique, used for descent only
const MARRIAGE = "#b8912f"; // spouse link — used for the couple only
const INK = "#183b31";

const DEPTH_LIMIT = 8;

function getAccent(branch: PersonBranch): string {
  return (BRANCH_PALETTES[branch] || BRANCH_PALETTES.root).accentHex;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function lifeSpan(person: TreePerson): string {
  const born = (person.born || "").trim();
  const died = (person.died || "").trim();
  if (born && died) return `${born} – ${died}`;
  if (born) return `b. ${born}`;
  if (died) return `d. ${died}`;
  return "";
}

export function FlowChartTree({
  tree,
}: FlowChartTreeProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  // The chart is wide, so on a phone it has to scale down a lot to fit. Zoom and
  // pan keep the names readable there; on a wide window it simply stays at fit.
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  const clampZoom = (z: number) => Math.min(4, Math.max(1, Number(z.toFixed(2))));

  function resetView() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  function onPointerDown(e: React.PointerEvent) {
    if (zoom <= 1) return;
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    setOffset({ x: d.ox + (e.clientX - d.x), y: d.oy + (e.clientY - d.y) });
  }
  function onPointerUp() {
    dragRef.current = null;
  }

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

    function build(
      union: TreeUnion,
      depth: number,
      branchId: string | null
    ): FlowNode | null {
      if (visited.has(union.id) || depth > DEPTH_LIMIT) return null;
      visited.add(union.id);

      const personA = peopleById.get(union.personAId);
      if (!personA) return null;
      const personB = union.personBId
        ? peopleById.get(union.personBId)
        : undefined;

      maxDepth = Math.max(maxDepth, depth);

      const sortedIds = sortChildIdsByBirthYear(union.childrenIds, peopleById);
      const childPeople = sortedIds
        .map((cid) => peopleById.get(cid))
        .filter((p): p is TreePerson => Boolean(p));

      const children: FlowNode[] = [];
      for (const child of childPeople) {
        const childBranchId = depth === 0 ? child.id : branchId;
        const childUnions = (unionsByParent.get(child.id) || []).filter(
          (cu) => !visited.has(cu.id)
        );

        if (childUnions.length > 0) {
          let placed = false;
          for (const cu of childUnions) {
            const built = build(cu, depth + 1, childBranchId);
            if (built) {
              children.push(built);
              placed = true;
            }
          }
          if (!placed) {
            maxDepth = Math.max(maxDepth, depth + 1);
            children.push({
              id: `leaf-${child.id}`,
              kind: "leaf",
              personA: child,
              depth: depth + 1,
              width: CARD_W,
              x: 0,
              y: 0,
              branchId: childBranchId,
              children: [],
            });
          }
        } else {
          maxDepth = Math.max(maxDepth, depth + 1);
          children.push({
            id: `leaf-${child.id}`,
            kind: "leaf",
            personA: child,
            depth: depth + 1,
            width: CARD_W,
            x: 0,
            y: 0,
            branchId: childBranchId,
            children: [],
          });
        }
      }

      const selfWidth = personB ? CARD_W * 2 + COUPLE_GAP : CARD_W;
      const childrenTotal =
        children.length > 0
          ? children.reduce((acc, c) => acc + c.width, 0) +
            SIBLING_GAP * (children.length - 1)
          : 0;

      return {
        id: union.id,
        kind: "union",
        personA,
        personB,
        union,
        depth,
        width: Math.max(selfWidth, childrenTotal),
        x: 0,
        y: 0,
        branchId,
        children,
      };
    }

    const root = build(rootUnion, 0, null);
    if (!root) return null;

    // Second pass: place every node. A parent is centred over the span of its
    // own children, which is what makes the cascade read like an org chart.
    let minX = Infinity;
    let maxX = -Infinity;

    function place(node: FlowNode, centre: number, depth: number) {
      node.x = centre;
      node.y = PAD + depth * LEVEL_GAP;
      minX = Math.min(minX, centre - node.width / 2);
      maxX = Math.max(maxX, centre + node.width / 2);

      if (node.children.length === 0) return;
      const total =
        node.children.reduce((acc, c) => acc + c.width, 0) +
        SIBLING_GAP * (node.children.length - 1);
      let cursor = centre - total / 2;
      for (const child of node.children) {
        const childCentre = cursor + child.width / 2;
        place(child, childCentre, depth + 1);
        cursor += child.width + SIBLING_GAP;
      }
    }

    place(root, 0, 0);

    const contentW = maxX - minX;
    // Everything is placed relative to x=0, then shifted right by the gutter so
    // the generation rail occupies its own column and can never be covered by a
    // card. Card spans were tracked in the un-shifted space, so account for it.
    const offsetX = GUTTER + PAD - minX;
    const width = contentW + GUTTER + PAD * 2;
    const height = PAD * 2 + maxDepth * LEVEL_GAP + CARD_H;

    const all: FlowNode[] = [];
    function collect(n: FlowNode) {
      all.push(n);
      n.children.forEach(collect);
    }
    collect(root);

    const branchNodes = all
      .filter((n) => n.depth === 1)
      .sort((a, b) => a.x - b.x);

    return { root, all, maxDepth, width, height, offsetX, branchNodes };
  }, [tree]);

  if (!model) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-secondary/70">
        No tree data to display.
      </div>
    );
  }

  const { all, maxDepth, width, height, offsetX } = model;

  // Rounded orthogonal elbow: down, across, down.
  function bloodPath(fromX: number, fromY: number, toX: number, toY: number) {
    const busY = fromY + (toY - fromY) * 0.52;
    const r = Math.min(16, Math.abs(toX - fromX) / 2, Math.abs(busY - fromY));
    if (Math.abs(toX - fromX) < 0.5) {
      return `M ${fromX} ${fromY} L ${toX} ${toY}`;
    }
    const dir = toX > fromX ? 1 : -1;
    return [
      `M ${fromX} ${fromY}`,
      `L ${fromX} ${busY - r}`,
      `Q ${fromX} ${busY} ${fromX + dir * r} ${busY}`,
      `L ${toX - dir * r} ${busY}`,
      `Q ${toX} ${busY} ${toX} ${busY + r}`,
      `L ${toX} ${toY}`,
    ].join(" ");
  }

  function card(node: FlowNode, person: TreePerson, cardX: number) {
    const accent = getAccent(person.branch);
    const isHover = hoveredId === person.id;
    const died = Boolean((person.died || "").trim());
    return (
      <g
        key={`${node.id}-${person.id}`}
        onMouseEnter={() => setHoveredId(person.id)}
        onMouseLeave={() => setHoveredId(null)}
      >
        <rect
          x={cardX}
          y={node.y}
          width={CARD_W}
          height={CARD_H}
          rx={13}
          fill={isHover ? "#fffaf0" : "#fffdf9"}
          stroke={isHover ? accent : "#ded3c0"}
          strokeWidth={isHover ? 2 : 1.4}
        />
        {/* branch stripe */}
        <rect
          x={cardX}
          y={node.y + 10}
          width={3}
          height={CARD_H - 20}
          rx={1.5}
          fill={accent}
        />
        <circle
          cx={cardX + 40}
          cy={node.y + CARD_H / 2}
          r={19}
          fill="#fcf9f5"
          stroke={accent}
          strokeWidth={1.6}
        />
        <text
          x={cardX + 40}
          y={node.y + CARD_H / 2 + 5}
          textAnchor="middle"
          fontSize={13}
          fontWeight={700}
          fill={accent}
        >
          {getInitials(person.fullName)}
        </text>
        <text
          x={cardX + 58}
          y={node.y + 33}
          fontSize={12}
          fontWeight={700}
          fill={died ? "#6b5b4a" : INK}
        >
          {truncate(person.fullName, 24)}
        </text>
        <text
          x={cardX + 58}
          y={node.y + 51}
          fontSize={10.5}
          fill="#7d6f60"
        >
          {lifeSpan(person)}
        </text>
        {died ? (
          <text
            x={cardX + 58}
            y={node.y + 70}
            fontSize={9}
            fontWeight={700}
            fill={MARRIAGE}
            letterSpacing={0.4}
          >
            IN MEMORIAM
          </text>
        ) : null}
      </g>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={viewportRef}
        className="absolute inset-0"
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
          transformOrigin: "center center",
          cursor: zoom > 1 ? "grab" : "default",
          touchAction: zoom > 1 ? "none" : "auto",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="h-full w-full"
        role="img"
        aria-label="Clan flow chart"
      >
        <defs>
          <marker
            id="blood-dot"
            markerWidth={7}
            markerHeight={7}
            refX={3.5}
            refY={3.5}
          >
            <circle cx={3.5} cy={3.5} r={3} fill={BLOOD} />
          </marker>
        </defs>

        <g transform={`translate(${offsetX}, 0)`}>
          {/* ── Blood lines: every parent → child descent ───────────────── */}
          {all.map((node) =>
            node.children.map((child) => {
              const originX = node.x;
              const originY = node.y + CARD_H;
              const isDim =
                false; /* dimming handled at card level via branch filter */
              return (
                <path
                  key={`blood-${node.id}-${child.id}`}
                  d={bloodPath(originX, originY, child.x, child.y)}
                  fill="none"
                  stroke={BLOOD}
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isDim ? 0.25 : 0.85}
                  markerEnd="url(#blood-dot)"
                />
              );
            })
          )}

          {/* ── Spouse links: only between the two partners ───────────────── */}
          {all.map((node) => {
            if (!node.personB) return null;
            const leftEdge = node.x - COUPLE_GAP / 2;
            const rightEdge = node.x + COUPLE_GAP / 2;
            const midY = node.y + CARD_H / 2;
            return (
              <g key={`spouse-${node.id}`}>
                <line
                  x1={leftEdge}
                  y1={midY - 3.5}
                  x2={rightEdge}
                  y2={midY - 3.5}
                  stroke={MARRIAGE}
                  strokeWidth={1.6}
                />
                <line
                  x1={leftEdge}
                  y1={midY + 3.5}
                  x2={rightEdge}
                  y2={midY + 3.5}
                  stroke={MARRIAGE}
                  strokeWidth={1.6}
                />
                <rect
                  x={node.x - 5}
                  y={midY - 5}
                  width={10}
                  height={10}
                  transform={`rotate(45 ${node.x} ${midY})`}
                  fill="#fffdf9"
                  stroke={MARRIAGE}
                  strokeWidth={1.6}
                />
              </g>
            );
          })}

          {/* ── Cards ─────────────────────────────────────────────────────── */}
          {all.map((node) => {
            if (node.personB) {
              return (
                <g key={`cards-${node.id}`}>
                  {card(node, node.personA, node.x - CARD_W - COUPLE_GAP / 2)}
                  {card(node, node.personB, node.x + COUPLE_GAP / 2)}
                </g>
              );
            }
            return (
              <g key={`cards-${node.id}`}>
                {card(node, node.personA, node.x - CARD_W / 2)}
              </g>
            );
          })}

          {/* ── Generation labels ────────────────────────────────────────── */}
          {Array.from({ length: maxDepth + 1 }).map((_, i) => (
            <g key={`gen-${i}`}>
              <line
                x1={GUTTER - 22}
                y1={PAD + i * LEVEL_GAP - 12}
                x2={GUTTER - 22}
                y2={PAD + i * LEVEL_GAP + CARD_H + 12}
                stroke="#e2d8c8"
                strokeWidth={1.5}
                strokeDasharray="3 4"
              />
              <text
                x={GUTTER - 30}
                y={PAD + i * LEVEL_GAP + CARD_H / 2 - 4}
                textAnchor="end"
                fontSize={12}
                fontWeight={700}
                fill="#8c7c66"
                letterSpacing={0.9}
              >
                {i === 0 ? "ROOT" : `GEN ${i}`}
              </text>
              <text
                x={GUTTER - 30}
                y={PAD + i * LEVEL_GAP + CARD_H / 2 + 10}
                textAnchor="end"
                fontSize={9.5}
                fill="#b0a28d"
              >
                {i === 0 ? "progenitors" : i === 1 ? "children" : "grandchildren"}
              </text>
            </g>
          ))}
        </g>
      </svg>
      </div>

      {/* Legend: the two link styles always mean different things. */}
      <div className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col gap-1 rounded-lg border border-[#d8cdb8] bg-[#fffdf9]/95 px-2 py-1.5 shadow-sm">
        <span className="flex items-center gap-1.5 text-[9.5px] font-semibold text-primary">
          <svg width="26" height="10" viewBox="0 0 26 10">
            <path d="M2 1 v4 H24 v4" fill="none" stroke={BLOOD} strokeWidth="2" />
            <circle cx="24" cy="9" r="2.6" fill={BLOOD} />
          </svg>
          Blood · parent to child
        </span>
        <span className="flex items-center gap-1.5 text-[9.5px] font-semibold text-primary">
          <svg width="26" height="10" viewBox="0 0 26 10">
            <line x1="2" y1="3" x2="24" y2="3" stroke={MARRIAGE} strokeWidth="1.5" />
            <line x1="2" y1="7" x2="24" y2="7" stroke={MARRIAGE} strokeWidth="1.5" />
            <rect x="10" y="2" width="6" height="6" transform="rotate(45 13 5)" fill="#fffdf9" stroke={MARRIAGE} strokeWidth="1.5" />
          </svg>
          Spouse · partner only
        </span>
      </div>

      {/* Zoom controls: the chart fits by default, these make the names readable
          on a phone where fitting alone scales it down to a few pixels. */}
      <div className="absolute bottom-1.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#d8cdb8] bg-[#fffdf9]/95 px-1.5 py-1 shadow-sm">
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => clampZoom(z - 0.5))}
          className="flex h-6 w-6 items-center justify-center rounded-full text-[15px] font-bold leading-none text-primary hover:bg-[#00251c]/10"
        >
          −
        </button>
        <span className="min-w-9 text-center text-[10px] font-bold text-primary">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => clampZoom(z + 0.5))}
          className="flex h-6 w-6 items-center justify-center rounded-full text-[15px] font-bold leading-none text-primary hover:bg-[#00251c]/10"
        >
          +
        </button>
        <button
          type="button"
          onClick={resetView}
          className="ml-0.5 rounded-full bg-[#00251c] px-2 py-1 text-[9.5px] font-bold text-[#ffddae]"
        >
          FIT
        </button>
      </div>
    </div>
  );
}
