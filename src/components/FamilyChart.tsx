"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  formatGenerationDepth,
  computeGenerationDepthMap,
  type CrossClanBridgeMatch,
  type FamilyTreeConfig,
} from "@/lib/family";
import { branchOfEachPerson, summarizeBranches } from "@/lib/chart-model";
import { useClanHref } from "@/lib/use-clan-href";
import { BranchChart, Legend, type SharedMember } from "./chart/BranchChart";
import { BranchOverview } from "./chart/BranchOverview";
import { FamilyTreeExplorer } from "./FamilyTreeExplorer";
import { FlowChartTree } from "./FlowChartTree";

interface Props {
  tree: FamilyTreeConfig;
  surname: string;
  crossClanMatches?: CrossClanBridgeMatch[];
  /** open a person's profile (the page owns that dialog) */
  onPersonClick: (personId: string) => void;
}

type View = "branches" | "canvas" | "cards";

const TABS: Array<{ id: View; label: string; icon: string }> = [
  { id: "branches", label: "Branches", icon: "account_tree" },
  { id: "canvas", label: "Full canvas", icon: "zoom_out_map" },
  { id: "cards", label: "Cards", icon: "view_agenda" },
];

/** "The Ayudtud - Labis Clan" → "Ayudtud - Labis" */
function shortClanName(name: string): string {
  return name.replace(/^the\s+/i, "").replace(/\s+clan$/i, "").trim() || name;
}

/**
 * The family chart, in three views of the same tree:
 *
 *   Branches     overview of every first-generation branch, then a readable
 *                chart of the one you open — the default
 *   Full canvas  the whole clan on one zoomable canvas
 *   Cards        the original nested cards, where people are added and edited
 */
export function FamilyChart({ tree, surname, crossClanMatches, onPersonClick }: Props) {
  const href = useClanHref();
  const [view, setView] = useState<View>("branches");
  const [branchId, setBranchId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const branchOf = useMemo(() => branchOfEachPerson(tree), [tree]);
  const summaries = useMemo(() => summarizeBranches(tree), [tree]);
  const depthMap = useMemo(() => computeGenerationDepthMap(tree), [tree]);

  // if the open branch disappears (a person was edited away), go back to the overview
  useEffect(() => {
    if (branchId && !summaries.some((s) => s.branch.id === branchId)) {
      setBranchId(null);
      setFocusId(null);
    }
  }, [branchId, summaries]);

  // people who also appear in another clan (a SHARED member, not a surname hint)
  const shared = useMemo(() => {
    const map = new Map<string, SharedMember>();
    for (const m of crossClanMatches ?? []) {
      if (m.matchType !== "exact_member" || map.has(m.localPersonId)) continue;
      map.set(m.localPersonId, { slug: m.remoteClanSlug, name: shortClanName(m.remoteClanName) });
    }
    return map;
  }, [crossClanMatches]);

  const activeBranch = summaries.find((s) => s.branch.id === branchId) || null;

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return tree.people
      .filter((p) => p.fullName.toLowerCase().includes(q) || (p.nickname || "").toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, tree.people]);

  function jumpTo(personId: string) {
    setQuery("");
    setView("branches");
    const b = branchOf.get(personId);
    if (b) {
      setBranchId(b);
      setFocusId(personId);
    } else {
      // a progenitor: nothing to open, show the overview
      setBranchId(null);
      setFocusId(null);
    }
  }

  return (
    <section className="space-y-4" aria-label="Family chart">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div role="tablist" aria-label="Chart views" className="inline-flex rounded-full border border-outline-variant bg-surface-container-lowest p-1 text-xs font-semibold">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={view === t.id}
              type="button"
              onClick={() => setView(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition ${
                view === t.id ? "bg-primary text-on-primary shadow-xs" : "text-bark-muted hover:text-primary"
              }`}
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {t.icon}
              </span>
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <label className="sr-only" htmlFor="chart-search">
            Find a person
          </label>
          <input
            id="chart-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a person…"
            autoComplete="off"
            className="w-full rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs text-on-surface outline-none focus:border-primary"
          />
          {results.length > 0 ? (
            <ul className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-outline-variant bg-surface-container-lowest py-1 shadow-lg">
              {results.map((p) => {
                const depth = depthMap.get(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => jumpTo(p.id)}
                      className="flex w-full items-baseline justify-between gap-2 px-3 py-1.5 text-left text-xs hover:bg-surface-container"
                    >
                      <span className="truncate font-semibold text-primary">{p.fullName}</span>
                      <span className="shrink-0 text-[10.5px] text-bark-muted">
                        {formatGenerationDepth(depth, true)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </div>

      {view === "branches" ? (
        activeBranch ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBranchId(null);
                  setFocusId(null);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-container transition"
              >
                <span aria-hidden="true">←</span> All branches
              </button>
              <h2 className="text-sm font-bold text-primary">
                {activeBranch.branch.romanLabel} · {activeBranch.branch.headCouple}
              </h2>
              <span className="text-xs text-bark-muted">
                {activeBranch.bloodCount - 1} descendants
              </span>
            </div>
            <BranchChart
              tree={tree}
              headPersonId={activeBranch.branch.headPerson.id}
              focusId={focusId}
              onFocus={setFocusId}
              onOpenProfile={onPersonClick}
              shared={shared}
            />
          </div>
        ) : (
          <BranchOverview
            tree={tree}
            onSelectBranch={(id) => {
              setBranchId(id);
              setFocusId(null);
            }}
            onOpenProfile={onPersonClick}
          />
        )
      ) : null}

      {view === "canvas" ? (
        <div className="space-y-3">
          <div className="h-[72vh] min-h-[420px] overflow-hidden rounded-2xl border border-outline-variant bg-parchment-subtle">
            <FlowChartTree tree={tree} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Legend />
            <Link
              href={href("/tree/fullscreen")}
              className="inline-flex items-center gap-1 text-xs font-bold text-secondary underline-offset-2 hover:underline"
            >
              Open full screen →
            </Link>
          </div>
        </div>
      ) : null}

      {view === "cards" ? (
        <FamilyTreeExplorer tree={tree} surname={surname} onPersonClick={onPersonClick} />
      ) : null}
    </section>
  );
}
