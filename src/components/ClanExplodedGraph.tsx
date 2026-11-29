"use client";

import React, { useMemo, useState } from "react";

export interface GraphPerson {
  id: string;
  fullName: string;
  initials: string;
  born: string;
  depth: number;
  isConnector: boolean;
  photoUrl: string;
}

const CANVAS_BG = "#f7f5f0";
const INK = "#3b3733";
const INK_DIM = "#8a8378";
const LINK_RED = "#d3453c";

/**
 * ── one clan, exploded ──────────────────────────────────────────────────────
 *
 * The map is a constellation of SEALS: good for seeing which clans exist and
 * who is linked, useless for seeing who inside a clan is doing the linking.
 * This is the other half — the same clan opened up, drawn radially so that
 * distance from the middle means descent, with the person behind the bridge
 * picked out in the link red.
 *
 * Two things it deliberately does NOT do:
 *   · draw a second clan. Each clan gets its own canvas; the relationship is
 *     the card above it, not an edge through somebody else's family.
 *   · name anyone before the graph was drawn. The names arrive only for
 *     published clans — an unpublished one has no card data at all.
 *
 * Only the root gets a photograph. Everyone else is initials, which is what
 * the spec asks for and what keeps a 27-person canvas readable.
 */
export function ClanExplodedGraph({
  clanSlug,
  clanName,
  root,
  people,
  truncated,
  accent,
}: {
  clanSlug: string;
  clanName: string;
  root: GraphPerson | null;
  people: GraphPerson[];
  truncated: boolean;
  accent: string;
}) {
  const [hovered, setHovered] = useState<string | null>(null);

  const layout = useMemo(() => {
    if (!root || people.length === 0) return null;

    // rings by generation, exactly as the Chart counts generations
    const rings = new Map<number, GraphPerson[]>();
    for (const p of people) {
      if (p.id === root.id) continue;
      const ring = rings.get(p.depth) ?? [];
      ring.push(p);
      rings.set(p.depth, ring);
    }

    const maxDepth = Math.max(0, ...Array.from(rings.keys()));
    const W = 760;

    // the progenitor's own generation sits BESIDE them, not on a ring: a ring
    // of radius ~60 around the root put the spouse on top of the portrait.
    // Depth 1 onwards gets real distance.
    const ringRadius = (depth: number) => 150 + Math.max(0, depth - 1) * 64;
    const outerY = maxDepth >= 1 ? ringRadius(maxDepth) * 0.8 : 40;
    const cx = W / 2;
    // room above for the root's photo and below for its name
    const cy = 92;
    const H = Math.round(cy + outerY + 64);

    const nodes = people.map((p) => {
      if (p.id === root.id) {
        return { ...p, x: cx, y: cy, r: 30, isRoot: true };
      }
      const ring = rings.get(p.depth) ?? [p];
      const idx = Math.max(0, ring.findIndex((q) => q.id === p.id));

      if (p.depth === 0) {
        // the other progenitor: shoulder to shoulder with the root
        const side = idx % 2 === 0 ? 1 : -1;
        const step = Math.floor(idx / 2) + 1;
        return {
          ...p,
          x: cx + side * (72 + (step - 1) * 46),
          y: cy,
          r: p.isConnector ? 21 : 18,
          isRoot: false,
        };
      }

      // stagger alternate rings by half a step so children do not line up
      // behind their parent and vanish
      const offset = (p.depth % 2 === 0 ? 0 : Math.PI / Math.max(1, ring.length)) as number;
      const angle = (idx / ring.length) * Math.PI * 2 + offset - Math.PI / 2;
      const rad = ringRadius(p.depth);
      // rings are ellipses: the canvas is wider than it is tall
      return {
        ...p,
        x: cx + Math.cos(angle) * rad * 1.55,
        y: cy + Math.sin(angle) * rad * 0.72,
        r: p.isConnector ? 21 : 17,
        isRoot: false,
      };
    });

    return { W, H, cx, cy, nodes, maxDepth };
  }, [root, people]);

  if (!layout || !root) {
    return (
      <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-low px-4 py-8 text-center">
        <p className="text-[12.5px] font-semibold text-primary">
          {truncated
            ? "This clan's tree is too large to draw here."
            : "No family members to draw yet."}
        </p>
      </div>
    );
  }

  const { W, H, nodes } = layout;
  const rootNode = nodes.find((n) => n.isRoot) ?? nodes[0];

  return (
    <div className="rounded-xl border border-[#e3ded4] overflow-hidden" style={{ background: CANVAS_BG }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="block w-full"
        style={{ maxHeight: 520 }}
        role="img"
        aria-label={`${clanName}, ${people.length} members`}
      >
        <defs>
          <pattern id={`grid-${clanSlug}`} width="26" height="26" patternUnits="userSpaceOnUse">
            <path d="M26 0H0V26" fill="none" stroke="#e6e1d7" strokeWidth="1" />
          </pattern>
          <clipPath id={`clip-${clanSlug}`}>
            <circle cx={rootNode.x} cy={rootNode.y} r={rootNode.r} />
          </clipPath>
        </defs>

        <rect width="100%" height="100%" fill={CANVAS_BG} />
        <rect width="100%" height="100%" fill={`url(#grid-${clanSlug})`} />

        {/* spokes from the root, so descent reads as descent */}
        {nodes
          .filter((n) => !n.isRoot)
          .map((n) => (
            <line
              key={`spoke-${n.id}`}
              x1={rootNode.x}
              y1={rootNode.y}
              x2={n.x}
              y2={n.y}
              stroke={n.isConnector ? LINK_RED : "#d8d2c6"}
              strokeWidth={n.isConnector ? 2 : 1}
              opacity={n.depth === 0 ? (n.isConnector ? 0.9 : 0.55) : n.isConnector ? 0.5 : 0.7}
              strokeDasharray={n.depth === 0 ? "4 3" : undefined}
            />
          ))}

        {nodes.map((n) => {
          const dim = hovered !== null && hovered !== n.id;
          if (n.isRoot) {
            return (
              <g key={n.id} opacity={dim ? 0.4 : 1}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r + 6}
                  fill="none"
                  stroke={n.isConnector ? LINK_RED : accent}
                  strokeWidth={n.isConnector ? 2.6 : 2}
                  opacity={n.isConnector ? 0.75 : 0.45}
                />
                {n.photoUrl ? (
                  <image
                    href={n.photoUrl}
                    x={n.x - n.r}
                    y={n.y - n.r}
                    width={n.r * 2}
                    height={n.r * 2}
                    clipPath={`url(#clip-${clanSlug})`}
                    preserveAspectRatio="xMidYMid slice"
                  />
                ) : (
                  <circle cx={n.x} cy={n.y} r={n.r} fill={accent} opacity={0.2} />
                )}
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={n.r}
                  fill="none"
                  stroke={n.isConnector ? LINK_RED : accent}
                  strokeWidth={2.4}
                />
                <text
                  x={n.x}
                  y={n.y + n.r + 20}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={800}
                  fill={INK}
                  style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                >
                  {n.fullName}
                </text>
                {n.born && (
                  <text
                    x={n.x}
                    y={n.y + n.r + 35}
                    textAnchor="middle"
                    fontSize={10.5}
                    fill={INK_DIM}
                    style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                  >
                    b. {n.born}
                  </text>
                )}
              </g>
            );
          }
          return (
            <g
              key={n.id}
              opacity={dim ? 0.28 : 1}
              onMouseEnter={() => setHovered(n.id)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: "default" }}
            >
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r}
                fill={n.isConnector ? "#fdeceb" : "#ffffff"}
                stroke={n.isConnector ? LINK_RED : "#d9d3c7"}
                strokeWidth={n.isConnector ? 2.2 : 1.4}
              />
              <text
                x={n.x}
                y={n.y + 4}
                textAnchor="middle"
                fontSize={n.r > 19 ? 12 : 10.5}
                fontWeight={700}
                fill={n.isConnector ? LINK_RED : INK_DIM}
              >
                {n.initials}
              </text>
              {/* the name is a hover reveal, so a big canvas stays legible */}
              {hovered === n.id && (
                <text
                  x={n.x}
                  y={n.y + n.r + 15}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={700}
                  fill={n.isConnector ? LINK_RED : INK}
                  style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                >
                  {n.fullName}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#e3ded4] px-3 py-2 text-[10.5px] text-[#8a8378]">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: LINK_RED }} />
          connects to another clan
        </span>
        <span>{people.length} members shown</span>
        {truncated && <span>· the rest are not drawn</span>}
      </div>
    </div>
  );
}
