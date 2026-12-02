"use client";

import React, { useEffect, useMemo, useRef } from "react";
import {
  BRANCH_PALETTES,
  formatGenerationDepth,
  formatPersonYears,
  getInitials,
  type FamilyTreeConfig,
  type TreePerson,
} from "@/lib/family";
import { clanHref } from "@/lib/clan-routing";
import {
  CARD_H,
  CARD_W,
  COL_GAP,
  HEADER_H,
  SPOUSE_GAP,
  bloodChain,
  buildBranchBlocks,
  buildChartIndex,
  computeFocus,
  entryY,
  layoutBlocks,
  stemOffset,
  type ChartBlock,
} from "@/lib/chart-model";

export const BLOOD = "#a4433f"; // blood relation — the only thing drawn in this colour
export const MARRIAGE = "#c0a062"; // marriage link — the only thing drawn in this colour

export interface SharedMember {
  slug: string;
  /** short display name of the other clan */
  name: string;
}

interface Props {
  tree: FamilyTreeConfig;
  headPersonId: string;
  focusId: string | null;
  onFocus: (id: string | null) => void;
  onOpenProfile: (id: string) => void;
  /** personId → the other clan they also appear in */
  shared: Map<string, SharedMember>;
}

type EdgeState = "path" | "descendant" | "dim" | "normal";

export function BranchChart({
  tree,
  headPersonId,
  focusId,
  onFocus,
  onOpenProfile,
  shared,
}: Props) {
  const index = useMemo(() => buildChartIndex(tree), [tree]);
  const layout = useMemo(() => {
    const root = buildBranchBlocks(index, headPersonId);
    return root ? layoutBlocks(root) : null;
  }, [index, headPersonId]);
  const focus = useMemo(
    () => (focusId ? computeFocus(index, focusId) : null),
    [index, focusId]
  );
  const chain = useMemo(
    () => (focusId ? bloodChain(index, focusId) : []),
    [index, focusId]
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());

  // bring a person into view when focus moves (search, breadcrumb)
  useEffect(() => {
    if (!focusId) return;
    const el = cardRefs.current.get(focusId);
    const box = scrollRef.current;
    if (!el || !box) return;
    const e = el.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    const inView =
      e.left >= b.left && e.right <= b.right && e.top >= b.top + HEADER_H && e.bottom <= b.bottom;
    if (!inView) {
      box.scrollTo({
        left: Math.max(0, el.offsetLeft - b.width / 2 + CARD_W / 2),
        top: Math.max(0, el.offsetTop - b.height / 2 + CARD_H / 2),
        behavior: "smooth",
      });
    }
  }, [focusId]);

  if (!layout) {
    return (
      <p className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-sm text-bark-muted">
        This branch has no chart yet. Add the progenitors and their children to draw it.
      </p>
    );
  }

  const edgeState = (unionId: string, childId: string): EdgeState => {
    if (!focus) return "normal";
    const key = `${unionId}>${childId}`;
    if (focus.pathEdges.has(key)) return "path";
    if (focus.descendantEdges.has(key)) return "descendant";
    return "dim";
  };

  const lineStyle = (s: EdgeState) => {
    switch (s) {
      case "path":
        return { width: 3, opacity: 1 };
      case "descendant":
        return { width: 2, opacity: 0.8 };
      case "dim":
        return { width: 1.5, opacity: 0.16 };
      default:
        return { width: 1.6, opacity: 0.85 };
    }
  };

  const lines: React.ReactNode[] = [];
  const emphasised: React.ReactNode[] = [];

  for (const b of layout.blocks) {
    const mid = b.y + stemOffset(b);
    const trunkX = b.x + CARD_W + COL_GAP / 2;
    const cx = b.x + CARD_W / 2;
    const twoCards = b.cards.length >= 2;

    if (twoCards) {
      // marriage link between the spouse cards, with a diamond at its middle
      lines.push(
        <g key={`m-${b.key}`}>
          <line
            x1={cx}
            y1={b.y + CARD_H}
            x2={cx}
            y2={b.y + CARD_H + SPOUSE_GAP}
            stroke={MARRIAGE}
            strokeWidth={3}
            strokeLinecap="round"
          />
          <rect
            x={cx - 5}
            y={mid - 5}
            width={10}
            height={10}
            transform={`rotate(45 ${cx} ${mid})`}
            fill="#fffdf9"
            stroke={MARRIAGE}
            strokeWidth={2}
          />
        </g>
      );
    }

    const kids = b.children.filter((c) => c.fromUnionId);
    if (kids.length === 0) continue;

    const push = (state: EdgeState, node: React.ReactNode) =>
      (state === "path" || state === "descendant" ? emphasised : lines).push(node);

    // Two kinds of line leave a block. A MARRIAGE's children hang from the diamond;
    // a one-parent child connects straight to its parent's card. Each gets its own
    // stem and trunk, so a son from another relationship is never drawn under the
    // marriage link of the woman who is not his mother.
    const groups: Array<{ kind: "diamond" | "card"; kids: ChartBlock[] }> = [
      { kind: "diamond", kids: kids.filter((c) => !c.viaCard) },
      { kind: "card", kids: kids.filter((c) => c.viaCard) },
    ];

    for (const g of groups) {
      if (g.kids.length === 0) continue;
      const fromCard = g.kind === "card";
      const startX = fromCard ? b.x + CARD_W : twoCards ? cx + 7 : b.x + CARD_W;
      const startY = fromCard ? b.y + CARD_H / 2 : mid;
      // a card trunk sits close to the card, a diamond trunk further out, so the two never share a line
      const tX = fromCard && twoCards ? b.x + CARD_W + 16 : trunkX;

      const states = g.kids.map((c) => edgeState(c.fromUnionId!, c.bloodPersonId ?? ""));
      const stemState: EdgeState = states.includes("path")
        ? "path"
        : states.includes("descendant")
        ? "descendant"
        : states.every((s) => s === "dim")
        ? "dim"
        : "normal";
      const sw = lineStyle(stemState);
      push(
        stemState,
        <path
          key={`s-${b.key}-${g.kind}`}
          d={`M ${startX} ${startY} H ${tX}`}
          fill="none"
          stroke={BLOOD}
          strokeWidth={sw.width}
          strokeOpacity={sw.opacity}
          strokeLinecap="round"
        />
      );
      g.kids.forEach((c, i) => {
        const st = states[i];
        const s = lineStyle(st);
        const y = entryY(c);
        push(
          st,
          <g key={`c-${b.key}-${g.kind}-${c.key}`}>
            <path
              d={`M ${tX} ${startY} V ${y} H ${c.x - 4}`}
              fill="none"
              stroke={BLOOD}
              strokeWidth={s.width}
              strokeOpacity={s.opacity}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx={c.x - 3} cy={y} r={s.width + 1} fill={BLOOD} fillOpacity={s.opacity} />
          </g>
        );
      });
    }
  }

  const columns = Array.from({ length: layout.maxDepth + 1 }, (_, d) => d);

  const renderCard = (b: ChartBlock, i: number) => {
    const card = b.cards[i];
    const p = card.person;
    const top = b.y + i * (CARD_H + SPOUSE_GAP);
    const accent = (BRANCH_PALETTES[p.branch] || BRANCH_PALETTES.root).accentHex;
    const years = formatPersonYears(p.born, p.died);
    const isFocus = focusId === p.id;
    const inPath = Boolean(focus?.path.has(p.id)) && !isFocus;
    const isDesc = Boolean(focus?.descendants.has(p.id));
    const isPartner = Boolean(focus?.partners.has(p.id));
    const dimmed = Boolean(focus) && !isFocus && !inPath && !isDesc && !isPartner;
    const other = shared.get(p.id);

    let tone = "border-outline-variant bg-surface-container-lowest";
    if (card.role === "spouse") tone = "border-dashed border-outline-variant bg-parchment-canvas";
    if (card.role === "root") tone = "border-secondary-container bg-secondary-fixed/40";
    if (isDesc) tone = "border-secondary bg-surface-container-lowest";
    if (inPath) tone = "border-primary bg-primary/5";
    if (isFocus) tone = "border-primary bg-primary/10 ring-2 ring-primary";

    return (
      <div
        key={`${b.key}-${p.id}-${i}`}
        ref={(el) => {
          if (!el) return;
          // a person who repeats is registered once, on their first card
          if (!card.repeat) cardRefs.current.set(p.id, el);
        }}
        role="button"
        tabIndex={0}
        aria-pressed={isFocus}
        aria-label={`${p.fullName}${years.text ? `, ${years.text}` : ""}. Tap to light up their line.`}
        title={p.fullName}
        onClick={() => onFocus(isFocus ? null : p.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onFocus(isFocus ? null : p.id);
          }
        }}
        className={`absolute flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 text-left shadow-2xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tone} ${
          dimmed ? "opacity-40" : ""
        }`}
        style={{ left: b.x, top, width: CARD_W, height: CARD_H }}
      >
        <span
          aria-hidden="true"
          className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full"
          style={{ background: card.role === "spouse" ? "#c9bfae" : accent }}
        />
        <Photo person={p} accent={accent} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[12.5px] font-bold leading-[15px] text-primary">
            {p.fullName}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-[14px] text-bark-muted">
            {years.text ? <span className="shrink-0">{years.text}</span> : null}
            {card.repeat ? <span className="shrink-0 italic">· also above</span> : null}
            {other ? (
              <a
                href={clanHref(other.slug, "/tree")}
                onClick={(e) => e.stopPropagation()}
                title={`Also in ${other.name}. Open their tree.`}
                className="min-w-0 truncate rounded-full bg-[#ece6f7] px-1.5 py-px text-[10px] font-bold text-[#4b2f86] hover:underline"
              >
                ↔ {other.name}
              </a>
            ) : null}
          </span>
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* focus bar: where this person sits, and the way into their profile */}
      <div className="flex min-h-[2.5rem] flex-wrap items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs">
        {focusId && chain.length > 0 ? (
          <>
            <nav aria-label="Line back to the progenitors" className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
              <span className="font-semibold text-bark-muted">Line:</span>
              <RootCrumb tree={tree} />
              {chain.map((p) => (
                <React.Fragment key={p.id}>
                  <span aria-hidden="true" className="text-bark-muted">
                    →
                  </span>
                  <button
                    type="button"
                    onClick={() => onFocus(p.id)}
                    className={`rounded-full px-2 py-0.5 font-bold transition ${
                      p.id === focusId
                        ? "bg-primary text-on-primary"
                        : "bg-surface-container text-primary hover:bg-surface-container-high"
                    }`}
                  >
                    {firstGiven(p.fullName)}
                  </button>
                </React.Fragment>
              ))}
            </nav>
            <button
              type="button"
              onClick={() => onOpenProfile(focusId)}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 font-bold text-on-primary hover:bg-primary-container transition"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">person</span>
              Open profile
            </button>
            <button
              type="button"
              onClick={() => onFocus(null)}
              className="rounded-full border border-outline-variant px-3 py-1 font-bold text-primary hover:bg-surface-container transition"
            >
              Clear
            </button>
          </>
        ) : (
          <p className="text-bark-muted">
            Tap a person to light up their line back to the progenitors and their descendants.
          </p>
        )}
      </div>

      <div
        ref={scrollRef}
        className="max-h-[78vh] overflow-auto rounded-2xl border border-outline-variant bg-parchment-subtle"
      >
        <div className="relative" style={{ width: layout.width, height: layout.height }}>
          {/* generation headers stay in view while the chart scrolls */}
          <div
            className="sticky top-0 z-10 border-b border-outline-variant/70 bg-parchment-subtle/95 backdrop-blur-sm"
            style={{ height: HEADER_H, width: layout.width }}
          >
            {columns.map((d) => (
              <span
                key={d}
                className="absolute top-0 flex items-center text-[10.5px] font-bold uppercase tracking-wider text-secondary"
                style={{ left: 16 + d * (CARD_W + COL_GAP), height: HEADER_H }}
              >
                {d === 0 ? "Progenitors" : formatGenerationDepth(d, true)}
              </span>
            ))}
          </div>

          <svg
            className="pointer-events-none absolute left-0 top-0"
            width={layout.width}
            height={layout.height}
            role="presentation"
            aria-hidden="true"
          >
            {lines}
            {emphasised}
          </svg>

          {layout.blocks.flatMap((b) => b.cards.map((_, i) => renderCard(b, i)))}
        </div>
      </div>

      <Legend />
    </div>
  );
}

function Photo({ person, accent }: { person: TreePerson; accent: string }) {
  const src = (person.photoUrl || "").trim();
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      className="h-9 w-9 shrink-0 rounded-full border border-outline-variant object-cover"
    />
  ) : (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
      style={{ background: accent }}
    >
      {getInitials(person.fullName)}
    </span>
  );
}

function firstGiven(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName;
}

function RootCrumb({ tree }: { tree: FamilyTreeConfig }) {
  const root = tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];
  if (!root) return null;
  const names = [root.personAId, root.personBId]
    .map((id) => tree.people.find((p) => p.id === id))
    .filter((p): p is TreePerson => Boolean(p))
    .map((p) => firstGiven(p.fullName));
  return (
    <span className="rounded-full bg-secondary-fixed/60 px-2 py-0.5 font-bold text-primary">
      {names.join(" & ") || "Progenitors"}
    </span>
  );
}

export function Legend() {
  return (
    <ul
      aria-label="Chart legend"
      className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-[11px] text-bark-muted"
    >
      <li className="inline-flex items-center gap-1.5">
        <svg width="26" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="25" y2="4" stroke={BLOOD} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        Blood link
      </li>
      <li className="inline-flex items-center gap-1.5">
        <svg width="26" height="8" aria-hidden="true">
          <line x1="1" y1="4" x2="25" y2="4" stroke={BLOOD} strokeWidth="3" strokeLinecap="round" />
        </svg>
        Line to the progenitors
      </li>
      <li className="inline-flex items-center gap-1.5">
        <svg width="18" height="14" aria-hidden="true">
          <rect x="4" y="2" width="9" height="9" transform="rotate(45 8.5 6.5)" fill="#fffdf9" stroke={MARRIAGE} strokeWidth="2" />
        </svg>
        Marriage (children hang from it)
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-5 rounded border border-dashed border-outline-variant bg-parchment-canvas" aria-hidden="true" />
        Married in
      </li>
      <li className="inline-flex items-center gap-1.5">
        <span className="rounded-full bg-[#ece6f7] px-1.5 py-px text-[10px] font-bold text-[#4b2f86]">↔ Clan</span>
        Also in another clan
      </li>
    </ul>
  );
}
