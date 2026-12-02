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
// the canvas grows to fit its clans, between these two bounds; past the upper
// bound the scale takes over and the map reads as a whole island rather than
// a column to scroll through
const MIN_CANVAS_H = 400;
// breathing room between clans in the grid, and inside the canvas edge
const COL_GAP = 74;
const ROW_GAP = 54;
const GRID_PAD = 52;
const MAX_CANVAS_H = 2600;
/** one 300-person clan must not dwarf everyone else */
const radiusFor = (count: number, max: number) => {
  if (max <= 0) return MIN_R;
  const t = Math.log1p(count) / Math.log1p(max);
  return MIN_R + (MAX_R - MIN_R) * Math.max(0, Math.min(1, t));
};


/**
 * ── the founders' faces ─────────────────────────────────────────────────────
 *
 * One clan is drawn as its two progenitors. Two portraits side by side when
 * both exist; one centred when there is one; two lettered discs when neither
 * does, so a clan never renders as an empty circle.
 *
 * The rule the whole map rests on is visible right here: this component reads
 * `node.progenitors` and there is nothing else on a ClanStub to read. A clan's
 * other members are not in the payload at all, so no amount of styling can
 * leak one.
 */
function FounderFaces({ node }: { node: Node }) {
  const people = (node.progenitors || []).slice(0, 2);
  const size = node.r * (people.length > 1 ? 0.82 : 1.5);

  if (!people.length) {
    return (
      <>
        <circle
          r={node.r}
          fill="#ffffff"
          stroke={node.accent}
          strokeWidth={node.home ? 4 : 2.6}
        />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={node.r * 0.82}
          fontWeight={700}
          fill={node.accent}
        >
          {node.initial}
        </text>
      </>
    );
  }

  const spacing = people.length > 1 ? size * 0.52 : 0;
  const centres = people.length > 1 ? [-spacing, spacing] : [0];

  return (
    <>
      {/* the ring holds the pair together as one clan */}
      <circle
        r={node.r}
        fill="#ffffff"
        stroke={node.accent}
        strokeWidth={node.home ? 4 : 2.6}
      />
      {people.map((p, i) => {
        const cx = centres[i];
        const clipId = `cm-face-${node.slug}-${i}`;
        return (
          <g key={i} transform={`translate(${cx} 0)`}>
            <defs>
              <clipPath id={clipId}>
                <circle r={size / 2} />
              </clipPath>
            </defs>
            {p.photoUrl ? (
              <image
                href={p.photoUrl}
                x={-size / 2}
                y={-size / 2}
                width={size}
                height={size}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#${clipId})`}
              />
            ) : (
              <circle r={size / 2} fill={node.accent} opacity={0.14} />
            )}
            {!p.photoUrl && (
              <text
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={size * 0.46}
                fontWeight={700}
                fill={node.accent}
              >
                {p.initial}
              </text>
            )}
            <circle
              r={size / 2}
              fill="none"
              stroke={node.accent}
              strokeWidth={1.6}
            />
          </g>
        );
      })}
      {node.home ? (
        <circle
          r={node.r + 9}
          fill="none"
          stroke={node.accent}
          strokeWidth={1.2}
          strokeDasharray="3 4"
          opacity={0.75}
        />
      ) : null}
    </>
  );
}

/**
 * The room a clan occupies, in layout units: the seal, its name, its second
 * line, and the "YOUR CLAN" note above it.
 *
 * Text is allowed to overhang the seal — "The Villanueva Clan" is wider than
 * a small clan's disc — so a layout that only keeps discs apart will still
 * print one clan's name across its neighbour's. Widths are estimated from the
 * strings at their rendered size, which is close enough for laying out, and
 * exact enough that the fit never clips a caption.
 */
function clanBox(n: {
  r: number;
  displayName: string;
  place: string;
  memberCount: number;
  home: boolean;
  narrow?: boolean;
}) {
  // measure with the size the text will actually be drawn at, or the box
  // under-reports and two names collide on a phone while fitting on a laptop
  const nameFs = n.narrow ? 12 : 13;
  const subFs = n.narrow ? 9.5 : 10.5;
  const nameHalf = (n.displayName.length * nameFs * 0.56) / 2;
  const subHalf =
    ([n.place, `${n.memberCount} members`].filter(Boolean).join(" · ").length *
      subFs *
      0.53) /
    2;
  return {
    halfW: Math.max(n.r + 8, nameHalf, subHalf),
    top: -(n.r + (n.home ? 30 : 14)),
    bottom: n.r + (n.narrow ? 46 : 50),
  };
}

export function ClanMapGraph({ payload, homeSlug, onClanClick }: Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);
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
  // ── the layout ───────────────────────────────────────────────────────────
  //
  // A grid, not a force simulation, and the difference is the promise.
  //
  // The requirement is that every published clan is in full view: never
  // clipped, never covered by a neighbour, and its name still readable. A
  // force layout can satisfy the first two and cannot reliably satisfy the
  // third — it produces whatever extent the physics produces, and the fit has
  // to shrink that extent into the viewport. Ten clans, unlucky physics, and a
  // phone-width box means every name becomes a grey smudge that technically
  // exists.
  //
  // A grid inverts that. The column count comes from the measured width, so a
  // phone gets three columns and a desktop gets six; the map then GROWS DOWN
  // and the page scrolls. Nothing is scaled down to nothing, because nothing
  // needs to be: the layout is built at the size the screen can actually show.
  const narrow = size.w < 560;

  const home = useMemo(() => {
    const clans = payload.clans;
    if (!clans.length) return [] as Node[];

    const maxMembers = Math.max(...clans.map((c) => c.memberCount), 1);
    // radius and caption width both vary, so a uniform grid would waste the
    // space a small clan does not need — pack with the widest real box instead
    const boxes = clans.map((c) =>
      clanBox({
        r: radiusFor(c.memberCount, maxMembers),
        displayName: c.displayName,
        place: c.place,
        memberCount: c.memberCount,
        home: c.slug === homeSlug,
        narrow,
      })
    );
    const colW = Math.max(...boxes.map((b) => b.halfW * 2)) + (narrow ? 26 : COL_GAP);
    const rowH = Math.max(...boxes.map((b) => b.bottom - b.top)) + (narrow ? 26 : ROW_GAP);

    const usableW = Math.max(200, size.w - (narrow ? 16 : GRID_PAD) * 2);
    const perRow = Math.max(1, Math.min(clans.length, Math.floor(usableW / colW)));
    const rows = Math.ceil(clans.length / perRow);

    // The home clan leads, so "YOUR CLAN" is the first thing the eye lands on.
    // ── ordering: linked clans sit beside each other ─────────────────────────
    // A grid has no room for a long diagonal, so the arrangement decides
    // whether a line is one short hop or a slash across the whole map that
    // passes behind two unrelated clans. Greedy chain-building gives every
    // confirmed link the best chance of a neighbour: start from the home clan,
    // then repeatedly take the next clan that is connected to the last one
    // placed, falling back to alphabetical order when a chain ends.
    const linkedTo = new Map<string, Set<string>>();
    for (const l of payload.links) {
      for (const [x, y] of [
        [l.clanA, l.clanB],
        [l.clanB, l.clanA],
      ]) {
        if (!linkedTo.has(x)) linkedTo.set(x, new Set());
        linkedTo.get(x)!.add(y);
      }
    }
    const remaining = new Map(clans.map((c) => [c.slug, c]));
    const ordered: typeof clans = [];
    const home = homeSlug ? remaining.get(homeSlug) : undefined;
    if (home) {
      ordered.push(home);
      remaining.delete(home.slug);
    }
    while (remaining.size) {
      const last = ordered[ordered.length - 1];
      const neighbours = last ? [...(linkedTo.get(last.slug) || [])] : [];
      const nextSlug = neighbours.find((s) => remaining.has(s));
      const next = nextSlug
        ? remaining.get(nextSlug)!
        : [...remaining.values()].sort((a, b) =>
            a.displayName.localeCompare(b.displayName)
          )[0];
      ordered.push(next);
      remaining.delete(next.slug);
    }

    const nodes: Node[] = ordered.map((c, i) => {
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      // centre the last row rather than leaving a ragged hole on the right
      const inRow = Math.min(perRow, clans.length - row * perRow);
      const rowW = (inRow - 1) * colW;
      return {
        ...c,
        x: col * colW - rowW / 2,
        y: row * rowH - ((rows - 1) * rowH) / 2,
        vx: 0,
        vy: 0,
        // the home clan reads a little larger: it is the anchor of the map
        r: radiusFor(c.memberCount, maxMembers) * (c.slug === homeSlug ? 1.12 : 1),
        home: c.slug === homeSlug,
      };
    });

    return nodes;
  }, [payload.clans, homeSlug, size.w]);

  const bySlug = useMemo(() => new Map(home.map((n) => [n.slug, n])), [home]);
  const links = useMemo(
    () =>
      payload.links
        .map((l) => ({ link: l, a: bySlug.get(l.clanA), b: bySlug.get(l.clanB) }))
        .filter((e) => e.a && e.b) as Array<{ link: PublicClanLink; a: Node; b: Node }>,
    [payload.links, bySlug]
  );

  // ── the fit ──────────────────────────────────────────────────────────────
  //
  // The grid is built from the measured width, so its extent already fits that
  // width — the scale is 1 and stays 1. What is left is the height: the canvas
  // asks for exactly what the grid occupies, and the page scrolls if that is
  // taller than the viewport. "Full view" means the map is never cropped and
  // never shrunk; it does not mean every clan must fit above the fold.
  //
  // One guard remains, for the degenerate case: if a single clan's caption is
  // somehow wider than the canvas, shrink that one case rather than clip it.
  const pad = GRID_PAD;
  const extent = useMemo(() => {
    if (!home.length) return { x0: 0, x1: 0, y0: 0, y1: 0, w: 1, h: 1 };
    const bs = home.map((n) => ({ n, b: clanBox({ ...n, narrow }) }));
    const x0 = Math.min(...bs.map(({ n, b }) => n.x - b.halfW));
    const x1 = Math.max(...bs.map(({ n, b }) => n.x + b.halfW));
    const y0 = Math.min(...bs.map(({ n, b }) => n.y + b.top));
    const y1 = Math.max(...bs.map(({ n, b }) => n.y + b.bottom));
    return { x0, x1, y0, y1, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }, [home, size.w]);

  const k = Math.min(1, (size.w - 12) / extent.w);
  const wantedH = Math.round(
    Math.max(MIN_CANVAS_H, Math.min(MAX_CANVAS_H, extent.h * k + pad * 1.1))
  );

  const view = useMemo(() => {
    if (!home.length) return { k: 1, tx: 0, ty: 0 };
    return {
      k,
      tx: size.w / 2 - ((extent.x0 + extent.x1) / 2) * k,
      ty: wantedH / 2 - ((extent.y0 + extent.y1) / 2) * k,
    };
  }, [home, extent, size.w, wantedH, k]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    // width only: the height is ours to decide, and measuring it as well would
    // let the box argue with the layout that sized it
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.max(300, Math.round(r.width));
      setSize((prev) => (prev.w === w ? prev : { ...prev, w }));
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
      className={
        isFullscreen
          ? "fixed inset-0 z-50 overflow-hidden"
          : "relative w-full rounded-2xl border border-[#e3ded4] overflow-hidden"
      }
      style={{ background: CANVAS_BG, height: isFullscreen ? "100vh" : wantedH }}
    >
      <button
        type="button"
        onClick={() => setIsFullscreen((v) => !v)}
        aria-label={isFullscreen ? "Exit fullscreen map" : "Expand map to fullscreen"}
        className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-[#d6d0c4] bg-white/90 px-3 py-1.5 text-xs font-semibold text-[#16382b] shadow-sm backdrop-blur hover:bg-white transition"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
          {isFullscreen ? "close_fullscreen" : "open_in_full"}
        </span>
        {isFullscreen ? "Exit Fullscreen" : "Expand"}
      </button>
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

            // ── does this line pass behind somebody else's seal? ──────────────
            // In a grid, a link between two distant clans is a straight shot
            // through whatever sits between them, and a line drawn behind a
            // seal reads as a mistake. When that happens the line bows out to
            // the side, far enough to clear the widest clan it would cross.
            let bow = 0;
            {
              const px = -uy;
              const py = ux;
              let clear = 0;
              for (const o of home) {
                if (o.slug === a.slug || o.slug === b.slug) continue;
                // distance from the other clan's centre to this line segment
                const t = ((o.x - sx) * ux + (o.y - sy) * uy) / Math.max(1, d);
                if (t <= 0.06 || t >= 0.94) continue;
                const cx = sx + ux * d * t;
                const cy = sy + uy * d * t;
                const perp = (o.x - cx) * px + (o.y - cy) * py;
                const miss = Math.abs(perp);
                const need = o.r + 16;
                if (miss < need) {
                  // bow away from the obstruction, on the side it already leans
                  const away = perp === 0 ? 1 : -Math.sign(perp);
                  clear = Math.max(clear, (need - miss) * away);
                }
              }
              bow = clear;
            }
            const qx = (sx + ex) / 2 + -uy * bow;
            const qy = (sy + ey) / 2 + ux * bow;
            const mx = (sx + ex) / 2 + -uy * bow;
            const my = (sy + ey) / 2 + ux * bow;

            return (
              <g key={link.id} opacity={highlighted ? 1 : 0.12}>
                <path
                  d={`M ${sx} ${sy} Q ${qx} ${qy} ${ex} ${ey}`}
                  fill="none"
                  stroke={LINK_RED}
                  strokeWidth={2.6}
                  strokeLinecap="round"
                  opacity={0.85}
                />
                {/* The edge says what it IS, not just that it exists. The
                    label rides the curve's own midpoint, with a halo of canvas
                    colour behind it so it stays readable wherever it lands. */}
                <text
                  x={mx}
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
                {/* ── the seal ──────────────────────────────────────────
                    A published clan shows the faces of its FOUNDERS, because
                    publishing is the act that makes them public. Nobody else
                    ever appears: every other person in a clan is a name the
                    map does not have, and the payload does not carry them.

                    A founder with no portrait falls back to their initial —
                    an empty ring would read as a missing image. */}
                <circle r={n.r + 9} fill={n.accent} opacity={0.1} />
                <FounderFaces node={n} />
                <text
                  y={n.r + (narrow ? 18 : 20)}
                  textAnchor="middle"
                  fontSize={narrow ? 12 : 13}
                  fontWeight={600}
                  fill={INK}
                  style={{ paintOrder: "stroke", stroke: CANVAS_BG, strokeWidth: 4 }}
                >
                  {n.displayName}
                </text>
                <text
                  y={n.r + (narrow ? 32 : 36)}
                  textAnchor="middle"
                  fontSize={narrow ? 9.5 : 10.5}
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
