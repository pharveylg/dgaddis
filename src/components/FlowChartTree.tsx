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
 *    a couple's descent starts at the middle of their union link and ends on the
 *    card of each biological child. The start is the couple (both parents); the
 *    end is the child themselves, never the child's spouse. When that child grows
 *    up and has a family of their own, their descent starts from THEIR union.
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
const CARD_W = 208; // wide enough to show a full Filipino name uncut
const CARD_H = 96;
const COUPLE_GAP = 46; // space between the two spouse cards; also holds the marriage year
const SIBLING_GAP = 32;
// Depth 2+ are avatar-only, so their slot is just the circle plus breathing room.
const AVATAR_SLOT = 84;
const AVATAR_R = 26; // radius of the avatar-only nodes for depth 2+
const LEVEL_GAP = 168;
const PAD = 42;
const GUTTER = 62; // left margin reserved for the generation labels

const BLOOD = "#a4433f"; // blood relation — the only thing drawn in this colour
const MARRIAGE = "#c0a062"; // spouse link — the only thing drawn in this colour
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

/** "Antonio S. Dela Cruz" → "Antonio Cruz": given name plus the last word, enough to tell people apart. */
function shortLabel(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(" ");
  return parts[0] + " " + parts[parts.length - 1];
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

  const MAX_ZOOM = 6;
  const clampZoom = (z: number) =>
    Math.min(MAX_ZOOM, Math.max(1, Number(z.toFixed(2))));

  /** Keep the chart from being dragged off-screen: at zoom z the scaled chart
   *  overhangs the viewport by (z - 1) / 2 of its size on each side. */
  function clampOffset(o: { x: number; y: number }, z: number) {
    const el = viewportRef.current;
    if (!el) return o;
    const maxX = ((z - 1) * el.offsetWidth) / 2;
    const maxY = ((z - 1) * el.offsetHeight) / 2;
    return {
      x: Math.min(maxX, Math.max(-maxX, o.x)),
      y: Math.min(maxY, Math.max(-maxY, o.y)),
    };
  }

  function zoomTo(next: number) {
    const z = clampZoom(next);
    setZoom(z);
    setOffset((o) => clampOffset(o, z));
  }

  function resetView() {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }

  /**
   * The full-screen page forces landscape on a portrait phone by rotating its
   * whole shell 90deg in CSS. Pointer events are reported in SCREEN space but the
   * chart's translate() is applied in the rotated LOCAL space, so a drag has to be
   * rotated back or the chart slides sideways under the finger.
   */
  function isShellRotated(): boolean {
    const el = viewportRef.current;
    return Boolean(
      el?.closest(".fs-tree-shell") &&
        window.matchMedia("(orientation: portrait)").matches
    );
  }

  function onPointerDown(e: React.PointerEvent) {
    if (zoom <= 1) return;
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    // rotate(90deg): local +x runs down the screen, local +y runs left
    const [lx, ly] = isShellRotated() ? [dy, -dx] : [dx, dy];
    setOffset(clampOffset({ x: d.ox + lx, y: d.oy + ly }, zoom));
  }
  function onWheel(e: React.WheelEvent) {
    // Only in the full-screen view: embedded in a normal page the wheel must scroll the page.
    if (!viewportRef.current?.closest(".fs-tree-shell")) return;
    zoomTo(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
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
              width: depth + 1 <= 1 ? CARD_W : AVATAR_SLOT,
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
            width: depth + 1 <= 1 ? CARD_W : AVATAR_SLOT,
            x: 0,
            y: 0,
            branchId: childBranchId,
            children: [],
          });
        }
      }

      // Depth 0-1 are full cards; deeper unions are two avatars side by side.
      const nodeW = depth <= 1 ? CARD_W : AVATAR_SLOT;
      const selfWidth = personB ? nodeW * 2 + COUPLE_GAP : nodeW;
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
      // Track the actual painted extent of the cards, not the subtree width.
      // Using node.width here let an interior node's whole subtree count as its
      // own card, which inflated the bounds and pushed the left-hand rail into
      // the middle of the drawing.
      const nodeW = depth <= 1 ? CARD_W : AVATAR_SLOT;
      const halfCard = node.personB ? nodeW + COUPLE_GAP / 2 : nodeW / 2;
      minX = Math.min(minX, centre - halfCard);
      maxX = Math.max(maxX, centre + halfCard);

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

    // Root starts at x=0 only as a seed; offsetX below moves the whole drawing
    // into place, so do not reason about absolute x until after that shift.
    place(root, 0, 0);

    // Nodes are laid out around x=0, so the drawing's left edge is minX. Shift it
    // so that edge lands just past the generation rail: without this the root sat
    // at x=0 while the rail was drawn for a left-aligned drawing, leaving the
    // whole chart pushed right of centre and the rail stranded mid-drawing.
    const contentW = maxX - minX;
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
  // A couple's blood stem: from the middle of the union link straight down to the
  // sibling bus. Children attach to that bus, so every descent is anchored at the
  // union — not at the bottom edge of either partner's card.
  function unionStem(node: FlowNode, busY: number) {
    const midY = node.y + CARD_H / 2;
    const x = node.x;
    return `M ${x} ${midY} L ${x} ${busY}`;
  }

  // Bus position for a node's children.
  function childBusY(node: FlowNode) {
    const childTop = node.y + LEVEL_GAP;
    return node.y + CARD_H + (childTop - (node.y + CARD_H)) * 0.55;
  }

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

  // Bus → child: down the child's centre line into the top edge of its card.
  // A descent always terminates on the BIOLOGICAL CHILD'S OWN CARD — that is who
  // the blood relationship belongs to. When the child has a partner, they are the
  // left-hand (personA) card of the couple and the partner sits beside them by
  // marriage, so the line is aimed at their card, not at the gap between the two
  // cards and not at the spouse link.
  function childAnchorX(child: FlowNode) {
    const nodeW = child.depth <= 1 ? CARD_W : AVATAR_SLOT;
    return child.personB ? child.x - nodeW / 2 - COUPLE_GAP / 2 : child.x;
  }

  // Where the drop should stop vertically. Full cards are entered at their top
  // edge; avatar-only generations are a circle, so the line has to reach the TOP
  // OF THE CIRCLE. Using child.y (the slot's top corner) left the line floating
  // well above the avatar with an obvious gap.
  function childAnchorY(child: FlowNode) {
    if (child.depth <= 1) return child.y;
    return child.y + CARD_H / 2 - AVATAR_R;
  }

  function busToChild(busX: number, busY: number, child: FlowNode) {
    const targetX = childAnchorX(child);
    const targetY = childAnchorY(child);
    const r = Math.min(14, Math.abs(targetX - busX) / 2, Math.abs(targetY - busY));
    const dir = targetX > busX ? 1 : -1;
    if (Math.abs(targetX - busX) < 0.5) {
      return `M ${busX} ${busY} L ${targetX} ${targetY}`;
    }
    return [
      `M ${busX} ${busY}`,
      `L ${busX + dir * r} ${busY}`,
      `Q ${targetX} ${busY} ${targetX} ${busY + r}`,
      `L ${targetX} ${targetY}`,
    ].join(" ");
  }

  function card(node: FlowNode, person: TreePerson, cardX: number) {
    const accent = getAccent(person.branch);
    const isHover = hoveredId === person.id;
    const died = Boolean((person.died || "").trim());
    const nickname = (person.nickname || "").trim();
    const hasPhoto = Boolean((person.photoUrl || "").trim());
    const clipId = `avatar-clip-${node.id}-${person.id}`;
    // Root and 1st generation get the full card: avatar, name, nickname, years.
    // Everyone below that is just an avatar, so the deeper generations take a
    // fraction of the space and the chart stays compact.
    const full = node.depth <= 1;

    const avatar = (cx: number, cy: number, r: number) => (
      <>
        {hasPhoto ? (
          <>
            <defs>
              <clipPath id={clipId}>
                <circle cx={cx} cy={cy} r={r} />
              </clipPath>
            </defs>
            <image
              href={person.photoUrl}
              x={cx - r}
              y={cy - r}
              width={r * 2}
              height={r * 2}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
              style={{ filter: died ? "sepia(0.28) saturate(0.8)" : undefined }}
            />
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={accent}
              strokeWidth={1.8}
            />
          </>
        ) : (
          <>
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="#fcf9f5"
              stroke={accent}
              strokeWidth={1.6}
            />
            <text
              x={cx}
              y={cy + r * 0.36}
              textAnchor="middle"
              fontSize={Math.max(11, r * 0.62)}
              fontWeight={700}
              fill={accent}
            >
              {getInitials(person.fullName)}
            </text>
          </>
        )}
      </>
    );

    if (!full) {
      // Avatar-only: the circle IS the card. Name and nickname are available on
      // hover without costing any layout space.
      const r = AVATAR_R;
      // Centre inside the node's own width. Using CARD_W here pushed avatar-only
      // nodes off their slot centre, so their connectors missed them.
      const cx = cardX + AVATAR_SLOT / 2;
      const cy = node.y + CARD_H / 2;
      const label = isHover ? nickname || person.fullName : "";
      return (
        <g
          key={`${node.id}-${person.id}`}
          onMouseEnter={() => setHoveredId(person.id)}
          onMouseLeave={() => setHoveredId(null)}
        >
          <circle cx={cx} cy={cy} r={r + 5} fill={accent} fillOpacity={isHover ? 0.22 : 0} />
          {avatar(cx, cy, r)}
          {/* Semantic zoom: zoomed out the circles are enough; zoomed in, each one
              earns its name, so the canvas reads like a chart rather than a map of dots. */}
          {zoom >= 2 && !label ? (
            <text
              x={cx}
              y={cy + r + 15}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill={INK}
            >
              {truncate(shortLabel(person.fullName), 14)}
            </text>
          ) : null}
          {label ? (
            <>
              <rect
                x={cx - 74}
                y={cy - r - 30}
                width={148}
                height={22}
                rx={11}
                fill="#00251c"
                fillOpacity={0.92}
              />
              <text
                x={cx}
                y={cy - r - 15}
                textAnchor="middle"
                fontSize={11}
                fontWeight={700}
                fill="#ffddae"
              >
                {truncate(label, 24)}
              </text>
            </>
          ) : null}
        </g>
      );
    }

    const midY = node.y + CARD_H / 2;
    const avatarR = 21;
    const avatarX = cardX + 32;
    const textX = cardX + 60;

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
        <rect
          x={cardX}
          y={node.y + 10}
          width={3}
          height={CARD_H - 20}
          rx={1.5}
          fill={accent}
        />

        {avatar(avatarX, midY, avatarR)}

        <text
          x={textX}
          y={node.y + 27}
          fontSize={12}
          fontWeight={700}
          fill={died ? "#6b5b4a" : INK}
        >
          {truncate(person.fullName, 22)}
        </text>

        {nickname ? (
          <text
            x={textX}
            y={node.y + 43}
            fontSize={10}
            fontStyle="italic"
            fill="#0f6b5c"
          >
            “{truncate(nickname, 20)}”
          </text>
        ) : null}

        {lifeSpan(person) ? (
          <text
            x={textX}
            y={node.y + (nickname ? 59 : 45)}
            fontSize={10}
            fill="#7d6f60"
          >
            {lifeSpan(person)}
          </text>
        ) : null}

        {died ? (
          <text
            x={textX}
            y={node.y + (nickname ? 76 : 62)}
            fontSize={8.5}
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
        onWheel={onWheel}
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
            markerWidth={6}
            markerHeight={6}
            refX={3.5}
            refY={3.5}
          >
            <circle cx={3.5} cy={3.5} r={2.6} fill={BLOOD} />
          </marker>
        </defs>

        {/* ── Generation labels ────────────────────────────────────────── */}
        {Array.from({ length: maxDepth + 1 }).map((_, i) => (
          <g key={`gen-${i}`}>
            <line
              x1={GUTTER - 18}
              y1={PAD + i * LEVEL_GAP - 12}
              x2={GUTTER - 18}
              y2={PAD + i * LEVEL_GAP + CARD_H + 12}
              stroke="#e2d8c8"
              strokeWidth={1.5}
              strokeDasharray="3 4"
            />
            <text
              x={GUTTER - 26}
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
              x={GUTTER - 26}
              y={PAD + i * LEVEL_GAP + CARD_H / 2 + 10}
              textAnchor="end"
              fontSize={9.5}
              fill="#b0a28d"
            >
              {i === 0 ? "progenitors" : i === 1 ? "children" : "grandchildren"}
            </text>
          </g>
        ))}
        <g transform={`translate(${offsetX}, 0)`}>
          {/* ── Blood lines: union → each biological child ──────────────────
              A couple's line starts at the middle of their union link and drops
              to a sibling bus; each child is picked up from that bus by its own
              drop line. A union with one recorded parent starts from the bottom of
              their card. */}
          {all.map((node) => {
            if (node.children.length === 0) return null;
            const busY = childBusY(node);
            const first = node.children[0];
            const last = node.children[node.children.length - 1];
            return (
              <g key={`bloodset-${node.id}`}>
                <path
                  d={unionStem(node, busY)}
                  fill="none"
                  stroke={BLOOD}
                  strokeWidth={1.7}
                  strokeLinecap="round"
                />
                {node.children.length > 1 ? (
                  <path
                    d={`M ${childAnchorX(first)} ${busY} L ${childAnchorX(last)} ${busY}`}
                    fill="none"
                    stroke={BLOOD}
                    strokeWidth={1.7}
                    strokeLinecap="round"
                  />
                ) : null}
                {node.children.map((child) => (
                  <path
                    key={`blood-${node.id}-${child.id}`}
                    d={busToChild(child.x, busY, child)}
                    fill="none"
                    stroke={BLOOD}
                    strokeWidth={1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    markerEnd="url(#blood-dot)"
                  />
                ))}
              </g>
            );
          })}

          {/* ── Spouse links: only between the two partners ───────────────── */}
          {all.map((node) => {
            if (!node.personB) return null;
            const leftEdge = node.x - COUPLE_GAP / 2;
            const rightEdge = node.x + COUPLE_GAP / 2;
            const midY = node.y + CARD_H / 2;
            const marriedYear = (node.union?.marriedYear || "").trim();
            return (
              <g key={`spouse-${node.id}`}>
                <line
                  x1={leftEdge}
                  y1={midY - 3.5}
                  x2={rightEdge}
                  y2={midY - 3.5}
                  stroke={MARRIAGE}
                  strokeWidth={1.3}
                />
                <line
                  x1={leftEdge}
                  y1={midY + 3.5}
                  x2={rightEdge}
                  y2={midY + 3.5}
                  stroke={MARRIAGE}
                  strokeWidth={1.3}
                />
                <rect
                  x={node.x - 5}
                  y={midY - 5}
                  width={10}
                  height={10}
                  transform={`rotate(45 ${node.x} ${midY})`}
                  fill="#fffdf9"
                  stroke={MARRIAGE}
                  strokeWidth={1.3}
                />
                {/* Marriage year sits just above the union link. The couple gap is
                    too narrow for four digits at this scale, so it is shown only
                    when the union actually records a year. */}
                {marriedYear ? (
                  <text
                    x={node.x}
                    y={midY - 12}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={700}
                    fill={MARRIAGE}
                    letterSpacing={0.3}
                  >
                    {marriedYear}
                  </text>
                ) : null}
              </g>
            );
          })}

          {/* ── Cards ─────────────────────────────────────────────────────── */}
          {all.map((node) => {
            const nodeW = node.depth <= 1 ? CARD_W : AVATAR_SLOT;
            if (node.personB) {
              return (
                <g key={`cards-${node.id}`}>
                  {/* personA occupies the slot left of the union link, personB the
                      slot right of it, whatever the slot width is. */}
                  {card(node, node.personA, node.x - COUPLE_GAP / 2 - nodeW)}
                  {card(node, node.personB, node.x + COUPLE_GAP / 2)}
                </g>
              );
            }
            return (
              <g key={`cards-${node.id}`}>
                {card(node, node.personA, node.x - nodeW / 2)}
              </g>
            );
          })}

        </g>
      </svg>
      </div>

      {/* Zoom controls: the chart fits by default, these make the names readable
          on a phone where fitting alone scales it down to a few pixels. */}
      <div className="absolute bottom-1.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#d8cdb8] bg-[#fffdf9]/95 px-1.5 py-1 shadow-sm">
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => zoomTo(zoom / 1.5)}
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
          onClick={() => zoomTo(zoom * 1.5)}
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
