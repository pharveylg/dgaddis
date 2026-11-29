"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Pencil, MapPin, Users, ArrowRight } from "lucide-react";
import {
  BRANCH_PALETTES,
  BRANCH_SLUGS,
  BranchConfig,
  BranchSlug,
  FamilyTreeConfig,
} from "@/lib/family";
import { FamilyTreeExplorer } from "./FamilyTreeExplorer";
import { useClanHref } from "@/lib/use-clan-href";

interface HomeBranchesAndTreeProps {
  branches: Record<BranchSlug, BranchConfig>;
  branchHouseholdCounts: Record<BranchSlug, number>;
  tree: FamilyTreeConfig;
  surname: string;
}

export function HomeBranchesAndTree({
  branches,
  branchHouseholdCounts,
  tree,
  surname,
}: HomeBranchesAndTreeProps) {
  const href = useClanHref();
  const [selectedBranch, setSelectedBranch] = useState<BranchSlug | "all">(
    "all"
  );

  return (
    <div className="space-y-12">
      {/* Generation II — Four Branch Cards */}
      <div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between mb-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-gold-700">
              Generation II · Four Branches
            </p>
            <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-ink-900">
              Explore by Family Branch
            </h2>
          </div>
          <p className="text-xs text-ink-500">
            Click a card to filter the tree below, or click the{" "}
            <span className="font-medium text-ink-800">pencil / head name</span>{" "}
            to edit that branch.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BRANCH_SLUGS.map((slug) => {
            const branch = branches[slug];
            const palette = BRANCH_PALETTES[slug];
            const isSelected = selectedBranch === slug;
            const hhCount = branchHouseholdCounts[slug] || 0;

            return (
              <div
                key={slug}
                onClick={() =>
                  setSelectedBranch((prev) => (prev === slug ? "all" : slug))
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedBranch((prev) => (prev === slug ? "all" : slug));
                  }
                }}
                className={`group relative flex flex-col justify-between rounded-2xl border p-5 transition cursor-pointer ${
                  isSelected
                    ? `${palette.bg} ${palette.border} ring-2 ring-gold-400 shadow-md`
                    : `bg-white ${palette.border} hover:${palette.bgSoft} hover:shadow-md`
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${palette.badgeBg} ${palette.badgeText}`}
                    >
                      {branch.establishedLabel || branch.name}
                    </span>

                    <Link
                      href={href(`/edit/branches/${slug}`)}
                      onClick={(e) => e.stopPropagation()}
                      title={`Edit ${branch.name}`}
                      className="inline-flex items-center gap-1 rounded-full border border-parchment-300 bg-white px-2 py-1 text-[11px] font-medium text-ink-600 shadow-sm hover:border-gold-500 hover:text-gold-700 transition"
                    >
                      <Pencil className="h-3 w-3 text-gold-600" />
                      <span className="sr-only sm:not-sr-only">Edit</span>
                    </Link>
                  </div>

                  <h3 className="mt-3 font-serif text-lg font-bold text-ink-900">
                    {branch.name}
                  </h3>

                  <Link
                    href={href(`/edit/branches/${slug}`)}
                    onClick={(e) => e.stopPropagation()}
                    title={`Click to edit ${branch.name}`}
                    className="mt-0.5 inline-block text-sm font-medium text-forest-700 underline decoration-dotted underline-offset-4 hover:text-forest-800"
                  >
                    {branch.headCouple}
                  </Link>

                  <p className="mt-1 text-xs text-ink-500">{branch.roleLine}</p>

                  <p className="mt-3 text-xs leading-relaxed text-ink-700 line-clamp-3">
                    {branch.story}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-parchment-200 flex items-center justify-between text-xs text-ink-600">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-3.5 w-3.5 text-ink-400 shrink-0" />
                    <span className="truncate">{branch.homeCity}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-ink-800 shrink-0">
                    <Users className="h-3.5 w-3.5 text-ink-400" />
                    {hhCount} {hhCount === 1 ? "household" : "households"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Expanded Tree */}
      <div id="tree">
        <FamilyTreeExplorer
          tree={tree}
          surname={surname}
          activeBranchFilter={selectedBranch}
          onBranchFilterChange={setSelectedBranch}
        />
      </div>

      {/* Quick directory link */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-parchment-200 bg-parchment-100/70 px-6 py-4">
        <p className="text-sm text-ink-700">
          Don&apos;t see your household or want to add a photo alongside your branch?
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={href("/register")}
            className="inline-flex items-center gap-1.5 rounded-full bg-forest-700 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-800 transition"
          >
            Register your household
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href={href("/family")}
            className="inline-flex items-center gap-1.5 rounded-full border border-parchment-300 bg-white px-4 py-2 text-xs font-semibold text-ink-800 hover:bg-parchment-50 transition"
          >
            Browse directory
          </Link>
        </div>
      </div>
    </div>
  );
}
