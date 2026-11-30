"use client";

import React from "react";
import {
  BRANCH_PALETTES,
  formatPersonYears,
  getInitials,
  type FamilyTreeConfig,
  type TreePerson,
} from "@/lib/family";
import { summarizeBranches, type BranchSummary } from "@/lib/chart-model";
import { BLOOD, MARRIAGE } from "./BranchChart";

interface Props {
  tree: FamilyTreeConfig;
  onSelectBranch: (branchId: string) => void;
  onOpenProfile: (personId: string) => void;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function BranchOverview({ tree, onSelectBranch, onOpenProfile }: Props) {
  const branches = React.useMemo(() => summarizeBranches(tree), [tree]);
  const root = tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];
  const progenitors = root
    ? ([root.personAId, root.personBId]
        .map((id) => tree.people.find((p) => p.id === id))
        .filter(Boolean) as TreePerson[])
    : [];

  if (!root || progenitors.length === 0) {
    return (
      <p className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-sm text-bark-muted">
        Add the progenitors to start the chart.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* the progenitors, with the marriage link their children hang from */}
      <div className="flex flex-col items-center">
        <div className="flex items-stretch gap-0">
          {progenitors.map((p, i) => (
            <React.Fragment key={p.id}>
              {i > 0 ? (
                <div className="flex w-10 items-center justify-center" aria-hidden="true">
                  <svg width="40" height="24">
                    <line x1="0" y1="12" x2="40" y2="12" stroke={MARRIAGE} strokeWidth="3" strokeLinecap="round" />
                    <rect x="15" y="7" width="10" height="10" transform="rotate(45 20 12)" fill="#fffdf9" stroke={MARRIAGE} strokeWidth="2" />
                  </svg>
                </div>
              ) : null}
              <button
                type="button"
                onClick={() => onOpenProfile(p.id)}
                className="flex min-w-[10.5rem] max-w-[15rem] items-center gap-2.5 rounded-xl border border-secondary-container bg-secondary-fixed/40 px-3 py-2.5 text-left transition hover:border-secondary"
                title={`Open ${p.fullName}'s profile`}
              >
                <Initials person={p} />
                <span className="min-w-0">
                  <span className="line-clamp-2 text-[13px] font-bold leading-4 text-primary">{p.fullName}</span>
                  <span className="text-[11px] text-bark-muted">{formatPersonYears(p.born, p.died).text}</span>
                </span>
              </button>
            </React.Fragment>
          ))}
        </div>
        <svg width="4" height="26" aria-hidden="true">
          <line x1="2" y1="0" x2="2" y2="26" stroke={BLOOD} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-secondary">
          {plural(branches.length, "branch", "branches")}
        </p>
      </div>

      {branches.length === 0 ? (
        <p className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-center text-sm text-bark-muted">
          The progenitors have no children recorded yet. Add them from the Cards tab and each child
          becomes a branch here.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {branches.map((s) => (
            <li key={s.branch.id}>
              <BranchCard summary={s} onSelect={() => onSelectBranch(s.branch.id)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BranchCard({ summary, onSelect }: { summary: BranchSummary; onSelect: () => void }) {
  const { branch, bloodCount, spouseCount, depth } = summary;
  const accent = BRANCH_PALETTES[branch.paletteSlug].accentHex;
  const born = (branch.headPerson.born || "").trim();
  const descendants = bloodCount - 1;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group relative flex h-full w-full flex-col gap-2 overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 pt-5 text-left shadow-2xs transition hover:border-primary hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1.5" style={{ background: accent }} />
      <span className="text-[10.5px] font-bold uppercase tracking-wider text-secondary">
        {branch.romanLabel}
        {born ? ` · b. ${born}` : ""}
      </span>
      <span className="flex items-center gap-2.5">
        <span className="flex -space-x-2" aria-hidden="true">
          <Initials person={branch.headPerson} accent={accent} />
          {branch.spousePerson ? <Initials person={branch.spousePerson} accent="#9a8f7e" /> : null}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 text-[14px] font-bold leading-[18px] text-primary">
            {branch.headCouple}
          </span>
        </span>
      </span>
      <span className="text-[12px] italic text-bark-muted">{branch.displayName}</span>
      <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 pt-1 text-[11.5px] text-on-surface">
        <span>
          <strong>{descendants}</strong> {descendants === 1 ? "descendant" : "descendants"}
        </span>
        {spouseCount > 0 ? (
          <span>
            <strong>{spouseCount}</strong> married in
          </span>
        ) : null}
        <span>
          <strong>{depth + 1}</strong> {depth + 1 === 1 ? "generation" : "generations"}
        </span>
      </span>
      {branch.homeCity ? (
        <span className="text-[11px] text-bark-muted">{branch.homeCity}</span>
      ) : null}
      <span className="absolute right-3 top-4 text-secondary transition group-hover:translate-x-0.5" aria-hidden="true">
        →
      </span>
    </button>
  );
}

function Initials({ person, accent }: { person: TreePerson; accent?: string }) {
  const src = (person.photoUrl || "").trim();
  const color = accent || (BRANCH_PALETTES[person.branch] || BRANCH_PALETTES.root).accentHex;
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="h-9 w-9 shrink-0 rounded-full border-2 border-white object-cover" />
  ) : (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white"
      style={{ background: color }}
    >
      {getInitials(person.fullName)}
    </span>
  );
}
