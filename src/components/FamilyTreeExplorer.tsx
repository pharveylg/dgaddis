"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BRANCH_PALETTES,
  BranchSlug,
  computeDynamicBranches,
  computeGenerationDepthMap,
  FamilyTreeConfig,
  formatGenerationDepth,
  formatPersonYears,
  getDisplayNickname,
  isPersonDeceased,
  normalizeClanSurname,
  parseBirthYearNum,
  sortChildIdsByBirthYear,
  sortPeopleChronologically,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { Avatar, MourningRibbonSvg } from "./Avatar";
import { useClanHref } from "@/lib/use-clan-href";

interface FamilyTreeExplorerProps {
  tree: FamilyTreeConfig;
  surname: string;
  activeBranchFilter?: BranchSlug | "all";
  onBranchFilterChange?: (branch: BranchSlug | "all") => void;
  /**
   * When provided (e.g. on the Home page), clicking a person opens their rich Profile Drawer/Modal.
   * When omitted (e.g. inside /edit/tree preview), clicking jumps/highlights in the tree editor.
   */
  onPersonClick?: (personId: string) => void;
}

function PersonNodeCard({
  person,
  generationDepth,
  highlightMatch,
  onPersonClick,
}: {
  person: TreePerson;
  generationDepth?: number;
  highlightMatch?: boolean;
  onPersonClick?: (personId: string) => void;
}) {
  const href = useClanHref();
  const years = formatPersonYears(person.born, person.died);
  const deceased = isPersonDeceased(person);
  const genLabel = formatGenerationDepth(generationDepth, true);

  const inner = (
    <>
      <Avatar
        name={person.fullName}
        photoUrl={person.photoUrl}
        branch={person.branch}
        size="sm"
        deceased={deceased}
      />
      <div className="min-w-0 pr-4">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`rounded px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wider ${
              deceased
                ? "bg-[#26201c] text-[#f5e7ca]"
                : generationDepth === 0
                ? "bg-secondary-fixed text-on-secondary-fixed-variant"
                : "bg-primary/10 text-primary"
            }`}
          >
            {genLabel}
          </span>
          {deceased && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#1b1817] px-1.5 py-0.2 text-[9px] font-bold text-[#ffddae] ring-1 ring-[#D4AF37]/60">
              <MourningRibbonSvg className="h-2.5 w-2.5" />
              In Memoriam
            </span>
          )}
          {person.socialHandle && !deceased && (
            <span
              title={person.socialHandle}
              className="text-[10px] text-secondary font-medium truncate max-w-[75px]"
            >
              {person.socialHandle}
            </span>
          )}
        </div>
        <p
          className={`truncate font-headline-sm text-[14px] underline decoration-transparent group-hover:decoration-bronze-burnished underline-offset-2 transition mt-0.5 ${
            deceased ? "text-[#2a231e]" : "text-primary"
          }`}
        >
          {person.fullName}
        </p>
        <p
          className={`text-[11px] truncate ${
            deceased
              ? "font-semibold text-[#5a473a]"
              : years.isMuted
              ? "italic text-secondary font-semibold"
              : "text-bark-muted"
          }`}
        >
          “{getDisplayNickname(person)}” · {years.text}
        </p>
      </div>
      <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-full bg-parchment-surface p-0.5 opacity-0 group-hover:opacity-100 transition">
        <span className="material-symbols-outlined text-[13px] text-secondary">
          {onPersonClick ? "Badge" : "edit"}
        </span>
      </span>
    </>
  );

  const cardClassName = `group relative flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
    highlightMatch
      ? "border-bronze-burnished bg-secondary-fixed/40 ring-2 ring-bronze-burnished/40"
      : deceased
      ? "border-[#5a473a]/50 bg-gradient-to-r from-[#f7f2e8] to-[#efe7d8] hover:border-[#D4AF37]"
      : "border-branch-connector/80 bg-surface-container-lowest hover:border-secondary"
  }`;

  if (onPersonClick) {
    return (
      <button
        type="button"
        onClick={() => onPersonClick(person.id)}
        title={`View ${person.fullName}'s profile, spouse, children & notes`}
        className={cardClassName}
      >
        {inner}
      </button>
    );
  }

  return (
    <Link
      href={href(`/edit/tree?person=${encodeURIComponent(person.id)}`)}
      title={`Click to edit ${person.fullName}`}
      className={cardClassName}
    >
      {inner}
    </Link>
  );
}

/**
 * Link language — deliberately identical to the full-screen flow chart, so the
 * same relationship looks the same in both views:
 *
 *   BLOOD  (crimson)  a couple's descent. Starts at the middle of their marriage
 *                     link and ends on the card of each biological child. It is
 *                     the only line that continues downward.
 *   SPOUSE (gold)     runs only between the two partners and stops there. It
 *                     never descends to children.
 */

const BLOOD_COLOR = "#a4433f";
const MARRIAGE_COLOR = "#c0a062";

/** A gold bar with a ring at its midpoint: the pair, and nobody else. */
function SpouseLinkH({ marriedYear, unionId }: { marriedYear?: string; unionId: string }) {
  const href = useClanHref();
  const year = (marriedYear || "").trim();
  return (
    <Link
      href={href(`/edit/tree?union=${encodeURIComponent(unionId)}`)}
      title={
        year
          ? `Married ${year} — click to edit the couple`
          : "Partners — click to edit the union or add a marriage year"
      }
      aria-label={year ? `Married ${year}` : "Partners"}
      className="group/spouse inline-flex shrink-0 flex-col items-center gap-1"
    >
      <span className="relative block h-0.5 w-9 rounded-full" style={{ backgroundColor: MARRIAGE_COLOR }}>
        <span
          className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[1px] ring-1 ring-white/70"
          style={{ backgroundColor: MARRIAGE_COLOR }}
        />
      </span>
      {year ? (
        <span className="whitespace-nowrap text-[10px] font-bold leading-none" style={{ color: MARRIAGE_COLOR }}>
          m. {year}
        </span>
      ) : (
        <span className="whitespace-nowrap font-serif text-[10px] italic leading-none text-bark-muted">
          partner
        </span>
      )}
    </Link>
  );
}

/** The same pair link turned on its side, for partners stacked on a phone. */
function SpouseLinkV({ marriedYear, unionId }: { marriedYear?: string; unionId: string }) {
  const href = useClanHref();
  const year = (marriedYear || "").trim();
  return (
    <Link
      href={href(`/edit/tree?union=${encodeURIComponent(unionId)}`)}
      title={
        year
          ? `Married ${year} — click to edit the couple`
          : "Partners — click to edit the union or add a marriage year"
      }
      aria-label={year ? `Married ${year}` : "Partners"}
      className="group/spouse flex items-center gap-1.5"
    >
      <span className="relative block h-4 w-0.5 rounded-full" style={{ backgroundColor: MARRIAGE_COLOR }}>
        <span
          className="absolute left-1/2 top-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[1px] ring-1 ring-white/70"
          style={{ backgroundColor: MARRIAGE_COLOR }}
        />
      </span>
      {year ? (
        <span className="whitespace-nowrap text-[10px] font-bold" style={{ color: MARRIAGE_COLOR }}>
          m. {year}
        </span>
      ) : (
        <span className="whitespace-nowrap font-serif text-[10px] italic text-bark-muted">
          partner
        </span>
      )}
    </Link>
  );
}

export function FamilyTreeExplorer({
  tree,
  surname,
  activeBranchFilter: controlledFilter,
  onBranchFilterChange,
  onPersonClick,
}: FamilyTreeExplorerProps) {
  const href = useClanHref();
  const [internalFilter, setInternalFilter] = useState<BranchSlug | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const treeScrollRef = useRef<HTMLDivElement>(null);
  const panStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollY: number;
    moved: boolean;
  }>({ active: false, startX: 0, startY: 0, scrollLeft: 0, scrollY: 0, moved: false });
  const [isPanning, setIsPanning] = useState(false);
  // folding: the person's own choices per couple, plus an "open everything" switch
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [allOpen, setAllOpen] = useState(false);

  const activeFilter = controlledFilter ?? internalFilter;
  const setFilter = (next: BranchSlug | "all") => {
    setInternalFilter(next);
    onBranchFilterChange?.(next);
  };

  const peopleById = useMemo(() => {
    const map = new Map<string, TreePerson>();
    for (const p of tree.people) {
      map.set(p.id, p);
    }
    return map;
  }, [tree.people]);

  const depthMap = useMemo(() => computeGenerationDepthMap(tree), [tree]);
  const dynamicBranches = useMemo(() => computeDynamicBranches(tree), [tree]);

  const unionsByPrimaryParent = useMemo(() => {
    const map = new Map<string, TreeUnion[]>();
    for (const u of tree.unions) {
      if (u.personAId) {
        map.set(u.personAId, [...(map.get(u.personAId) || []), u]);
      }
      if (u.personBId) {
        map.set(u.personBId, [...(map.get(u.personBId) || []), u]);
      }
    }
    return map;
  }, [tree.unions]);

  const rootUnion = useMemo(
    () =>
      tree.unions.find((u) => u.id === tree.rootUnionId) ||
      tree.unions[0] ||
      null,
    [tree.unions, tree.rootUnionId]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  // overview first: the progenitors and their children. Pick one lineage and its
  // own children open too.
  const openDepth = activeFilter === "all" ? 1 : 2;

  function matchesSearch(p: TreePerson | undefined): boolean {
    if (!p || !normalizedQuery) return false;
    return (
      p.fullName.toLowerCase().includes(normalizedQuery) ||
      p.born.includes(normalizedQuery) ||
      p.died.includes(normalizedQuery) ||
      (p.socialHandle || "").toLowerCase().includes(normalizedQuery)
    );
  }

  function subtreeMatchesBranch(
    union: TreeUnion,
    targetBranch: BranchSlug,
    visited: Set<string>
  ): boolean {
    if (visited.has(union.id)) return false;
    visited.add(union.id);
    const pA = peopleById.get(union.personAId);
    const pB = union.personBId ? peopleById.get(union.personBId) : undefined;
    if (pA?.branch === targetBranch || pB?.branch === targetBranch) return true;
    for (const cid of union.childrenIds) {
      const child = peopleById.get(cid);
      if (child?.branch === targetBranch) return true;
      const childUnions = unionsByPrimaryParent.get(cid) || [];
      for (const cu of childUnions) {
        if (subtreeMatchesBranch(cu, targetBranch, visited)) return true;
      }
    }
    return false;
  }

  const renderedUnionIds = new Set<string>();
  const renderedPersonIds = new Set<string>();
  // people tucked away inside a collapsed couple: not "unattached", just folded
  const hiddenPersonIds = new Set<string>();
  // people whose card has actually been drawn, so nobody appears twice
  const drawnPersonIds = new Set<string>();

  /** blood descendants under a couple, counted once each */
  function descendantCount(union: TreeUnion, seenUnions = new Set<string>()): number {
    if (seenUnions.has(union.id)) return 0;
    seenUnions.add(union.id);
    let n = 0;
    for (const cid of union.childrenIds) {
      if (!peopleById.has(cid)) continue;
      n += 1;
      for (const cu of unionsByPrimaryParent.get(cid) || []) {
        n += descendantCount(cu, seenUnions);
      }
    }
    return n;
  }

  /** does anyone below this couple (or a partner they married) match the search? */
  function hasMatchBelow(union: TreeUnion, seenUnions = new Set<string>()): boolean {
    if (seenUnions.has(union.id)) return false;
    seenUnions.add(union.id);
    for (const cid of union.childrenIds) {
      const child = peopleById.get(cid);
      if (!child) continue;
      if (matchesSearch(child)) return true;
      for (const cu of unionsByPrimaryParent.get(cid) || []) {
        const otherId = cu.personAId === cid ? cu.personBId : cu.personAId;
        if (otherId && matchesSearch(peopleById.get(otherId))) return true;
        if (hasMatchBelow(cu, seenUnions)) return true;
      }
    }
    return false;
  }

  function isExpanded(union: TreeUnion, depth: number): boolean {
    const chosen = overrides[union.id];
    if (chosen !== undefined) return chosen; // the person's own choice always wins
    if (allOpen) return true;
    if (normalizedQuery && hasMatchBelow(union)) return true; // open the way to a search hit
    return depth < openDepth;
  }

  function markFolded(union: TreeUnion) {
    const seen = new Set<string>();
    const walk = (u: TreeUnion) => {
      if (seen.has(u.id)) return;
      seen.add(u.id);
      for (const cid of u.childrenIds) {
        if (!peopleById.has(cid)) continue;
        hiddenPersonIds.add(cid);
        for (const cu of unionsByPrimaryParent.get(cid) || []) {
          hiddenPersonIds.add(cu.personAId);
          if (cu.personBId) hiddenPersonIds.add(cu.personBId);
          walk(cu);
        }
      }
    };
    walk(union);
  }

  function renderUnionTree(union: TreeUnion, depth: number): React.ReactNode {
    if (renderedUnionIds.has(union.id) || depth > 8) return null;
    renderedUnionIds.add(union.id);

    const personA = peopleById.get(union.personAId);
    if (!personA) return null;
    const personB = union.personBId ? peopleById.get(union.personBId) : undefined;

    // each person's card is drawn exactly once, in the first couple that shows them
    const showA = !drawnPersonIds.has(personA.id);
    const showB = Boolean(personB && !drawnPersonIds.has(personB.id));

    renderedPersonIds.add(personA.id);
    if (personB) renderedPersonIds.add(personB.id);
    if (showA) drawnPersonIds.add(personA.id);
    if (showB && personB) drawnPersonIds.add(personB.id);

    const sortedUnionChildrenIds = sortChildIdsByBirthYear(
      union.childrenIds,
      peopleById
    );

    const filteredChildrenIds = sortedUnionChildrenIds.filter((cid) => {
      if (!peopleById.has(cid)) return false;
      if (activeFilter === "all" || depth > 0) return true;
      const child = peopleById.get(cid)!;
      if (child.branch === activeFilter) return true;
      const childUnions = unionsByPrimaryParent.get(cid) || [];
      return childUnions.some((cu) =>
        subtreeMatchesBranch(cu, activeFilter, new Set())
      );
    });

    // depth 0 (the progenitors) is always open; everything below can fold
    const canFold = depth > 0 && filteredChildrenIds.length > 0;
    const expanded = !canFold || isExpanded(union, depth);
    if (canFold && !expanded) markFolded(union);
    const visibleChildrenIds = expanded ? filteredChildrenIds : [];
    const foldedCount = canFold ? descendantCount(union) : 0;

    const foldChip = canFold ? (
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOverrides((prev) => ({ ...prev, [union.id]: !expanded }))}
        className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-[11px] font-bold text-primary shadow-2xs transition hover:border-primary hover:bg-surface-container"
      >
        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
          {expanded ? "expand_less" : "expand_more"}
        </span>
        {expanded
          ? "Hide descendants"
          : `${foldedCount} ${foldedCount === 1 ? "descendant" : "descendants"}`}
      </button>
    ) : null;

    const hasSecondPartner = Boolean(personB);
    const hasMarriedYear = Boolean(union.marriedYear && union.marriedYear.trim());

    return (
      <div key={union.id} className="flex flex-col items-center">
        {/* Couple / Parent Row — the gold link joins the two partners and stops
            there. Wide screens put it between the cards; on a phone the cards
            must stack, so the union moves into a left gutter instead of sitting
            above the spouse. That keeps the descent leaving the union rather
            than appearing to come out of the spouse's card. */}
        {hasSecondPartner ? (
          <>
            <div className="relative hidden sm:flex sm:flex-row sm:flex-nowrap sm:items-center sm:justify-center sm:gap-2">
              {showA && (
                <PersonNodeCard
                  person={personA}
                  generationDepth={depth}
                  highlightMatch={matchesSearch(personA)}
                  onPersonClick={onPersonClick}
                />
              )}
              {showA && showB && (
                <SpouseLinkH marriedYear={union.marriedYear} unionId={union.id} />
              )}
              {showB && (
                <PersonNodeCard
                  person={personB!}
                  generationDepth={depth}
                  highlightMatch={matchesSearch(personB)}
                  onPersonClick={onPersonClick}
                />
              )}
            </div>

            <div className="relative flex items-stretch gap-1.5 sm:hidden">
              {showA && showB ? (
                <div className="flex flex-col items-center">
                  <span aria-hidden className="flex-1" />
                  <SpouseLinkV marriedYear={union.marriedYear} unionId={union.id} />
                  {/* always flex-1 so the link stays centred even when the line is empty */}
                  <span
                    aria-hidden
                    className="w-0.5 flex-1 rounded-full"
                    style={{
                      backgroundColor:
                        visibleChildrenIds.length > 0 ? BLOOD_COLOR : "transparent",
                    }}
                  />
                </div>
              ) : null}
              <div className="flex flex-col items-center gap-1">
                {showA && (
                  <PersonNodeCard
                    person={personA}
                    generationDepth={depth}
                    highlightMatch={matchesSearch(personA)}
                    onPersonClick={onPersonClick}
                  />
                )}
                {showB && (
                  <PersonNodeCard
                    person={personB!}
                    generationDepth={depth}
                    highlightMatch={matchesSearch(personB)}
                    onPersonClick={onPersonClick}
                  />
                )}
              </div>
            </div>
            {/* a second partner of someone already drawn: say whose partner they are */}
            {showA !== showB ? (
              <span className="mt-1 text-[10px] italic text-bark-muted">
                also partner of{" "}
                {(showA ? personB! : personA).fullName.trim().split(/\s+/)[0]}
              </span>
            ) : null}
          </>
        ) : showA ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <PersonNodeCard
              person={personA}
              generationDepth={depth}
              highlightMatch={matchesSearch(personA)}
              onPersonClick={onPersonClick}
            />
          </div>
        ) : (
          // a one-parent branch of someone already drawn above: no second card
          <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[10.5px] font-semibold text-bark-muted">
            Children of {personA.fullName.trim().split(/\s+/)[0]}
          </span>
        )}

        {foldChip}

        {/* Children Connector & Subtrees — the BLOOD line. It leaves from the
            middle of the couple's marriage link (not from a card's bottom edge)
            and terminates on each child's own card. */}
        {visibleChildrenIds.length > 0 && (
          <div className="relative flex flex-col items-center w-full">
            <span
              aria-hidden
              className={
                hasSecondPartner && !foldChip
                  ? // phone: the gutter beside the spouse already carried the line down
                    "hidden sm:block w-0.5 rounded-full"
                  : "block w-0.5 rounded-full"
              }
              style={{
                backgroundColor: BLOOD_COLOR,
                height: hasSecondPartner ? 34 : 20,
              }}
            />
            {/* The horizontal rail is the only part of the descent that runs
                sideways; each child then gets their own crimson drop that ends
                at the top edge of their card. */}
            <div className="relative flex flex-wrap lg:flex-nowrap items-start justify-center gap-5 px-2 pt-0">
              <span
                aria-hidden
                className="absolute inset-x-3 top-2 h-0.5 rounded-full"
                style={{ backgroundColor: BLOOD_COLOR }}
              />
              {visibleChildrenIds.map((childId) => {
                const child = peopleById.get(childId);
                if (!child) return null;
                renderedPersonIds.add(child.id);

                const childUnions = [
                  ...(unionsByPrimaryParent.get(child.id) || []),
                ]
                  .filter((cu) => !renderedUnionIds.has(cu.id))
                  .sort((ua, ub) => {
                    // a marriage draws the person's card with their spouse; a
                    // one-parent branch has no spouse, so it goes after
                    const pa = ua.personBId ? 0 : 1;
                    const pb = ub.personBId ? 0 : 1;
                    if (pa !== pb) return pa - pb;
                    return (
                      parseBirthYearNum(ua.marriedYear) -
                      parseBirthYearNum(ub.marriedYear)
                    );
                  });

                if (childUnions.length > 0) {
                  return (
                    <div
                      key={child.id}
                      className="relative flex flex-col items-center gap-2 pt-2"
                    >
                      <span
                        aria-hidden
                        className="block h-3 w-0.5 rounded-full"
                        style={{ backgroundColor: BLOOD_COLOR }}
                      />
                      {childUnions.map((cu) => renderUnionTree(cu, depth + 1))}
                    </div>
                  );
                }

                const drawnAlready = drawnPersonIds.has(child.id);
                drawnPersonIds.add(child.id);
                return (
                  <div
                    key={child.id}
                    className="relative flex flex-col items-center pt-2"
                  >
                    <span
                      aria-hidden
                      className="block h-3 w-0.5 rounded-full"
                      style={{ backgroundColor: BLOOD_COLOR }}
                    />
                    {drawnAlready ? null : (
                      <PersonNodeCard
                        person={child}
                        generationDepth={depth + 1}
                        highlightMatch={matchesSearch(child)}
                        onPersonClick={onPersonClick}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  const treeContent = rootUnion ? renderUnionTree(rootUnion, 0) : null;

  const unattachedPeople = sortPeopleChronologically(
    tree.people.filter(
      (p) =>
        !renderedPersonIds.has(p.id) &&
        !hiddenPersonIds.has(p.id) &&
        (activeFilter === "all" || p.branch === activeFilter)
    )
  );

  return (
    <div className="w-full min-w-0 max-w-full rounded-2xl border border-branch-connector/70 bg-parchment-canvas p-4 sm:p-6 shadow-sm overflow-hidden">
      {/* Canvas Header */}
      <div className="flex flex-col gap-3 border-b border-branch-connector/60 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[16px] text-secondary">
              account_tree
            </span>
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
              <span className="sm:hidden">Full lineage · tap a member</span>
              <span className="hidden sm:inline">
                {onPersonClick
                  ? "Full Lineage Canvas · Tap Any Member for Profile, Spouse, Socials & Notes"
                  : "Full Lineage Canvas · Root / Progenitor → 1st Gen → 2nd Gen → 3rd Gen"}
              </span>
            </span>
          </div>
          <h3 className="mt-0.5 font-headline-md text-headline-md text-primary">
            The Expanded {normalizeClanSurname(surname)} Tree
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[16px] text-bark-muted">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find name or @handle…"
              className="w-40 sm:w-48 rounded-full border border-outline-variant bg-surface-container-lowest pl-8 pr-3 py-1.5 text-xs text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
            />
          </div>

          <Link
            href={href("/edit/tree")}
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 font-label-md text-label-md text-primary hover:bg-surface-container transition"
          >
            Edit tree structure →
          </Link>

          <Link
            href={href("/edit/tree")}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition"
          >
            <span className="material-symbols-outlined text-[15px]">add</span>
            Add a person
          </Link>
        </div>
      </div>

      {/* Branch Filter Pills */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
        {/* one swipeable row on a phone, wrapping pills on a wide screen */}
        <div className="-mx-4 flex w-[calc(100%+2rem)] flex-nowrap items-center gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1 font-label-md text-label-md transition ${
              activeFilter === "all"
                ? "bg-primary text-on-primary shadow-xs"
                : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            All Lineages ({tree.people.length})
          </button>
          {dynamicBranches.map((db) => {
            const active = activeFilter === db.paletteSlug;
            const pal = BRANCH_PALETTES[db.paletteSlug];
            return (
              <button
                key={db.id}
                type="button"
                onClick={() => setFilter(active ? "all" : db.paletteSlug)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 font-label-md text-label-md transition ${
                  active
                    ? "bg-secondary text-on-secondary border-secondary shadow-xs"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active ? "#ffddae" : pal.accentHex,
                  }}
                />
                <span className="hidden sm:inline">1st Gen · </span>
                {db.romanLabel} ({db.displayName})
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-wrap items-center gap-3 text-[11px] text-bark-muted sm:w-auto">
          <button
            type="button"
            onClick={() => {
              setOverrides({});
              setAllOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1 text-xs font-bold text-primary transition hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              {allOpen ? "unfold_less" : "unfold_more"}
            </span>
            {allOpen ? "Collapse all" : "Expand all"}
          </button>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="rounded bg-secondary-fixed px-1.5 py-0.2 text-[9px] font-bold uppercase text-on-secondary-fixed-variant">
              Root
            </span>
            Progenitor
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="rounded bg-primary/10 px-1.5 py-0.2 text-[9px] font-bold uppercase text-primary">
              1st Gen
            </span>
            Progenitors&apos; children
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <span className="rounded-full bg-secondary-fixed px-2 py-0.2 font-bold text-on-secondary-fixed-variant">
              m. 1928
            </span>
            married
          </span>
        </div>
      </div>

      {/* Scrollable Tree Canvas — Free drag-to-pan & wheel/touch scrolling without bottom scrollbar */}
      <div
        ref={treeScrollRef}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest("button, a, input, select, textarea")) return;
          const el = treeScrollRef.current;
          if (!el) return;
          panStateRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            scrollLeft: el.scrollLeft,
            scrollY: window.scrollY,
            moved: false,
          };
          setIsPanning(true);
          el.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const pan = panStateRef.current;
          if (!pan.active) return;
          const dx = e.clientX - pan.startX;
          const dy = e.clientY - pan.startY;
          if (!pan.moved && Math.hypot(dx, dy) > 4) {
            pan.moved = true;
          }
          if (pan.moved && treeScrollRef.current) {
            treeScrollRef.current.scrollLeft = pan.scrollLeft - dx;
            window.scrollTo({ top: pan.scrollY - dy, behavior: "instant" as ScrollBehavior });
          }
        }}
        onPointerUp={(e) => {
          if (!panStateRef.current.active) return;
          panStateRef.current.active = false;
          setIsPanning(false);
          try {
            treeScrollRef.current?.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerCancel={() => {
          panStateRef.current.active = false;
          setIsPanning(false);
        }}
        className={`mt-6 w-full max-w-full overflow-x-auto pb-3 select-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
          isPanning ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div className="w-full lg:w-auto lg:min-w-fit mx-auto flex justify-center px-1 sm:px-2">
          {treeContent || (
            <div className="py-10 text-center text-sm text-bark-muted">
              No Root / Progenitor union selected yet.{" "}
              <Link href={href("/edit/tree")} className="text-primary underline">
                Open the tree editor
              </Link>{" "}
              to choose the progenitors.
            </div>
          )}
        </div>
      </div>

      {unattachedPeople.length > 0 && (
        <div className="mt-5 border-t border-dashed border-branch-connector pt-4">
          <p className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted mb-2.5">
            Unattached Kin (Tap to View Profile or Attach to a Couple)
          </p>
          <div className="flex flex-wrap gap-2">
            {unattachedPeople.map((person) => (
              <PersonNodeCard
                key={person.id}
                person={person}
                generationDepth={depthMap.get(person.id)}
                highlightMatch={matchesSearch(person)}
                onPersonClick={onPersonClick}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
