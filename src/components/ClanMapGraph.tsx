"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ClanMapPayload, ClanStub, CLAN_LINK_KIND_LABEL, PublicClanLink } from "@/lib/family";

/**
 * ── the Clan Map ────────────────────────────────────────────────────────────
 *
 * One star per published clan, one edge per relationship both clans confirmed.
 * It is deliberately its own component rather than a mode of the Family Map:
 * the Family Map draws PEOPLE inside one clan, this draws CLANS, and the two
 * have different data, different privacy rules and different failure modes.
 * Sharing a component would have meant sharing a data model, and the public
 * one must never touch a private tree.
 *
 * The drawing language is the Family Map's, so the two read as one product:
 * off-white paper, hairline grey grid, accents, the same spring-and-glide
 * camera. What changes is the layout rule — a force-directed constellation
 * rather than a family tree, because clans do not have generations.
 */

const CANVAS_BG = "#f7f5f0";
const GRID_LINE = "#e6e2d9";
const INK = "#3b3733";
const INK_DIM = "#8a8378";
const LINK_RED = "#d3453c";

interface Props {
  payload: ClanMapPayload;
  /** the viewer's own clan, drawn at the centre and marked */
  homeSlug?: string;
  onClanClick?: (slug: string) => void;
}

interface Node extends ClanStub {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  home: boolean;
}

const MIN_R = 26;
const MAX_R = 56;
/** one 300-person clan must not dwarf everyone else */
const radiusFor = (count: number, max: number) => {
  if (max <= 0) return MIN_R;
  const t = Math.log1p(count) / Math.log1p(max);
  return MIN_R + (MAX_R - MIN_R) * Math.max(0, Math.min(1, t));
};

export function ClanMapGraph({ payload, homeSlug, onClanClick }: Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 900, h: 620 });
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  // ── static layout ────────────────────────────────────────────────────────
  //
  // A small force simulation, run to rest before the first paint. Clans have no
  // generations, so the family-tree radial rule does not apply; what matters is
  // that linked clans end up near each other and nothing overlaps. Running it
  // synchronously keeps the map still — this is a map you read, not a toy that
  // keeps breathing.
  const home = useMemo(() => {
    const clans = payload.clans;
    if (!clans.length) return [] as Node[];

    const maxMembers = Math.max(...clans.map((c) => c.memberCount), 1);
    const nodes: Node[] = clans.map((c, i) => {
      const a = (i / Math.max(1, clans.length)) * Math.PI * 2 - Math.PI / 2;
      const ring = c.slug === homeSlug ? 0 : 300;
      return {
        ...c,
        x: Math.cos(a) * ring,
        y: Math.sin(a) * ring * 0.8,
        vx: 0,
        vy: 0,
        r: radiusFor(c.memberCount, maxMembers),
        home: c.slug === homeSlug,
      };
    });

    const bySlug = new Map(nodes.map((n) => [n.slug, n]));
    const edges = payload.links
      .map((l) => [bySlug.get(l.clanA), bySlug.get(l.clanB)] as const)
      .filter(([a, b]) => a && b);

    const ITER = 320;
    for (let step = 0; step < ITER; step++) {
      const t = 1 - step / ITER;
      // repulsion: every pair pushes apart, which is what prevents overlaps
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          let dx = b.x - a.x;
          let dy = b.y - a.y;
          let d = Math.hypot(dx, dy);
          if (d < 0.01) {
            dx = Math.cos(i * 7.1);
            dy = Math.sin(i * 7.1);
            d = 1;
          }
          const want = a.r + b.r + 78;
          const push = ((want * want) / (d * d)) * 6 * t;
          const ux = dx / d;
          const uy = dy / d;
          a.vx -= ux * push;
          a.vy -= uy * push;
          b.vx += ux * push;
          b.vy += uy * push;
        }
      }
      // springs: a confirmed link pulls its two clans together
      for (const [a, b] of edges) {
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        // room for a seal, two lines of caption, and an edge long enough to
        // carry its own label without landing on either caption
        const want = a.r + b.r + 235;
        const force = ((d - want) / d) * 0.06 * t;
        a.vx += dx * force;
        a.vy += dy * force;
        b.vx -= dx * force;
        b.vy -= dy * force;
      }
      // the viewer's own clan is the anchor and does not drift
      for (const n of nodes) {
        if (n.home) {
          n.vx += -n.x * 0.2;
          n.vy += -n.y * 0.2;
        } else {
          n.vx += -n.x * 0.004;
          n.vy += -n.y * 0.004;
        }
        n.x += n.vx * 0.55;
        n.y += n.vy * 0.55;
        n.vx *= 0.72;
        n.vy *= 0.72;
      }
    }
    return nodes;
  }, [payload.clans, payload.links, homeSlug]);

  const bySlug = useMemo(() => new Map(home.map((n) => [n.slug, n])), [home]);
  const links = useMemo(
    () =>
      payload.links
        .map((l) => ({ link: l, a: bySlug.get(l.clanA), b: bySlug.get(l.clanB) }))
        .filter((e) => e.a && e.b) as Array<{ link: PublicClanLink; a: Node; b: Node }>,
    [payload.links, bySlug]
  );

  // ── crisp screen units, not a scaled graph ───────────────────────────────
  //
  // The family map zooms a graph; this one needs to stay legible at every
  // width and has a handful of nodes, so the fit is a single uniform scale
  // computed from its own extent. Simpler, and it keeps label sizes honest.
  const view = useMemo(() => {
    if (!home.length) return { k: 1, tx: 0, ty: 0 };
    const pad = 96;
    const xs = home.map((n) => n.x);
    const ys = home.map((n) => n.y);
    const x0 = Math.min(...xs) - MAX_R, x1 = Math.max(...xs) + MAX_R;
    const y0 = Math.min(...ys) - MAX_R - 30, y1 = Math.max(...ys) + MAX_R + 46;
    const w = Math.max(1, x1 - x0);
    const h = Math.max(1, y1 - y0);
    const k = Math.min((size.w - pad * 2) / w, (size.h - pad * 2) / h, 1.35);
    return {
      k,
      tx: size.w / 2 - ((x0 + x1) / 2) * k,
      ty: size.h / 2 - ((y0 + y1) / 2) * k,
    };
  }, [home, size.w, size.h]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(300, r.width), h: Math.max(340, r.height) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // a gentle arrival: the same bloom the family map opens with
  const [reveal, setReveal] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now();
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / 720);
      setReveal(1 - Math.pow(1 - t, 3));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [payload.clans.length]);

  void tick;
  void setTick;

  if (!payload.clans.length) {
    return (
      <div
        ref={wrapRef}
        className="relative w-full h-[520px] rounded-2xl border border-[#e3ded4] overflow-hidden flex items-center justify-center"
        style={{ background: CANVAS_BG }}
      >
        <div className="max-w-sm text-center px-6">
          <p className="text-[15px] font-semibold" style={{ color: INK }}>
            No clan has joined the Clan Map yet
          </p>
          <p className="mt-2 text-[13px] leading-relaxed" style={{ color: INK_DIM }}>
            A clan appears here only when its own family chooses to publish it.
            Nothing is listed by default.
          </p>
        </div>
      </div>
    );
  }

  const sel = selected ? bySlug.get(selected) : null;
  const hoveredNode = hovered ? bySlug.get(hovered) : null;
  const focus = sel ?? hoveredNode;

  return (
    <div
      ref={wrapRef}
      className="relative w-full h-[520px] sm:h-[600px] rounded-2xl border border-[#e3ded4] overflow-hidden"
      style={{ background: CANVAS_BG }}
    >
      <svg
        ref={undefined}
        className="w-full h-full block"
        role="img"
        aria-label="Map of published clans and the relationships between them"
      >
        <defs>
          <pattern id="cm-grid" width="31" height="31" patternUnits="userSpaceOnUse">
            <path d="M 31 0 L 0 0 0 31" fill="none" stroke={GRID_LINE} strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={CANVAS_BG} />
        <rect width="100%" height="100%" fill="url(#cm-grid)" />

        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k})`}>
          {/* links first, so clans sit on top of their own edges */}
          {links.map(({ link, a, b }) => {
            const highlighted =
              !focus || focus.slug === a.slug || focus.slug === b.slug;
            // trim the line to each disc's edge so it reads as a relationship
            // between clans, not as a chord through them
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 1;
            const ux = dx / d;
            const uy = dy / d;
            const sx = a.x + ux * (a.r + 4);
            const sy = a.y + uy * (a.r + 4);
            const ex = b.x - ux * (b.r + 4);
            const ey = b.y - uy * (b.r + 4);
            const mx = (sx + ex) / 2;
            const my = (sy + ey) / 2;
            return (
              <g key={link.id} opacity={highlighted ? 1 : 0.12}>
                <line
                  x1={sx}
                  y1={sy}
                  x2={ex}
                  y2={ey}
                  stroke={LINK_RED}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  opacity={0.85}
                />
                {/* The edge says what it IS, not just that it exists. It sits
                    a third of the way along rather than at the midpoint: both
                    clans print their name under their seal, and the midpoint of
                    a short edge lands right on top of them. */}
                <text
                  x={sx + (ex - sx) * 0.5}
                  y={my}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={800}
                  letterSpacing="0.07em"
                  dy={-9}
                  fill={LINK_RED}
                  style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                >
                  {CLAN_LINK_KIND_LABEL[link.kind].toUpperCase()}
                  {link.evidenceCount > 1 ? ` ×${link.evidenceCount}` : ""}
                </text>
              </g>
            );
          })}

          {home.map((n, i) => {
            const dim = Boolean(focus) && focus!.slug !== n.slug &&
              !links.some(
                (l) =>
                  (l.a.slug === focus!.slug && l.b.slug === n.slug) ||
                  (l.b.slug === focus!.slug && l.a.slug === n.slug)
              );
            const s = 0.82 + 0.18 * Math.min(1, Math.max(0, (reveal - i * 0.05) * 3));
            return (
              <g
                key={n.slug}
                data-clan-slug={n.slug}
                transform={`translate(${n.x} ${n.y}) scale(${s})`}
                opacity={dim ? 0.22 : reveal}
                style={{ cursor: "pointer" }}
                onPointerEnter={() => setHovered(n.slug)}
                onPointerLeave={() => setHovered((h) => (h === n.slug ? null : h))}
                onClick={() => {
                  setSelected(n.slug);
                  onClanClick?.(n.slug);
                }}
              >
                {/* seal: a disc in the clan's accent, initial inside */}
                <circle r={n.r + 9} fill={n.accent} opacity={0.1} />
                <circle
                  r={n.r}
                  fill="#ffffff"
                  stroke={n.accent}
                  strokeWidth={n.home ? 4 : 2.6}
                />
                {n.home ? (
                  <circle
                    r={n.r + 9}
                    fill="none"
                    stroke={n.accent}
                    strokeWidth={1.2}
                    strokeDasharray="3 4"
                    opacity={0.75}
                  />
                ) : null}
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={n.r * 0.82}
                  fontWeight={700}
                  fill={n.accent}
                >
                  {n.initial}
                </text>
                <text
                  y={n.r + 20}
                  textAnchor="middle"
                  fontSize={13}
                  fontWeight={600}
                  fill={INK}
                  style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                >
                  {n.displayName}
                </text>
                <text
                  y={n.r + 36}
                  textAnchor="middle"
                  fontSize={10.5}
                  fill={INK_DIM}
                  style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                >
                  {[n.place, `${n.memberCount} members`].filter(Boolean).join(" · ")}
                </text>
                {n.home ? (
                  <text
                    y={-n.r - 16}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={800}
                    letterSpacing="0.08em"
                    fill={INK_DIM}
                  >
                    YOUR CLAN
                  </text>
                ) : null}
              </g>
            );
          })}
        </g>
      </svg>

      {/* the honest empty state: one clan, no links yet */}
      {payload.clans.length === 1 ? (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-5 max-w-md px-5 text-center">
          <p className="text-[12.5px] leading-relaxed" style={{ color: INK_DIM }}>
            You are the only clan on the map so far. Connections appear here once
            two clans have both confirmed a link between them.
          </p>
        </div>
      ) : null}

      {sel ? (
        <div className="absolute right-4 top-4 w-[264px] rounded-xl border border-[#e3ded4] bg-white/95 p-4 shadow-sm">
          <p className="text-[13px] font-bold" style={{ color: INK }}>
            {sel.displayName}
          </p>
          <p className="mt-0.5 text-[11.5px]" style={{ color: INK_DIM }}>
            {[sel.place, sel.establishedYear ? `est. ${sel.establishedYear}` : "", `${sel.memberCount} members`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="mt-3 space-y-1.5">
            {links
              .filter((l) => l.a.slug === sel.slug || l.b.slug === sel.slug)
              .map((l) => {
                const other = l.a.slug === sel.slug ? l.b : l.a;
                return (
                  <div key={l.link.id} className="text-[11.5px] leading-snug">
                    <span className="font-semibold" style={{ color: LINK_RED }}>
                      {CLAN_LINK_KIND_LABEL[l.link.kind]}
                    </span>{" "}
                    <span style={{ color: INK }}>with {other.displayName}</span>
                  </div>
                );
              })}
            {links.every((l) => l.a.slug !== sel.slug && l.b.slug !== sel.slug) ? (
              <p className="text-[11.5px]" style={{ color: INK_DIM }}>
                No confirmed connections yet.
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="mt-3 text-[11px] font-semibold underline-offset-2 hover:underline"
            style={{ color: INK_DIM }}
          >
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}
