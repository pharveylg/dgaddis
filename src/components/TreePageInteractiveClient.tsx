"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BranchConfig,
  BranchSlug,
  CrossClanBridgeMatch,
  FamilyTreeConfig,
  formatFamilyName,
  GalleryPhoto,
} from "@/lib/family";
import { FamilyChart } from "./FamilyChart";
import { PersonProfileModal } from "./PersonProfileModal";
import { SmartRelativeModal } from "./SmartRelativeModal";
import { useClanHref } from "@/lib/use-clan-href";

interface TreePageInteractiveClientProps {
  /** The home space is read-only; it shows no editors. */
  readOnly?: boolean;
  initialTree: FamilyTreeConfig;
  branches: Record<BranchSlug, BranchConfig>;
  gallery?: GalleryPhoto[];
  crossClanMatches?: CrossClanBridgeMatch[];
  surname: string;
}

const EMPTY_TREE_GALLERY: GalleryPhoto[] = [];

export function TreePageInteractiveClient({
  initialTree,
  branches,
  gallery = EMPTY_TREE_GALLERY,
  crossClanMatches,
  surname,
  readOnly = false,
}: TreePageInteractiveClientProps) {
  const href = useClanHref();
  const [liveTree, setLiveTree] = useState<FamilyTreeConfig>(initialTree);
  useEffect(() => {
    setLiveTree(initialTree);
  }, [initialTree]);

  // People live in the Chart. Clans live on the Clan Map (/clan-map) — the
  // radial Family Map that used to sit here drew the same clan at two different
  // scales and made "which map am I looking at?" a real question.
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [smartModalPersonId, setSmartModalPersonId] = useState<string | null>(
    null
  );

  return (
    <div className="space-y-5 w-full min-w-0 max-w-full">
      {/* Clear Guide & Next-Steps Strip */}
      <div className="rounded-2xl border border-secondary-container bg-parchment-canvas p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-on-surface">
          <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-secondary shrink-0 mt-0.5">
            assistant_direction
          </span>
          <p className="leading-relaxed">
            <strong>Guide:</strong> Tap any relative’s card or medallion below
            to view their story, upload a photo, or <strong>+ Add Child</strong>.
            Don’t see someone yet? Tap{" "}
            <strong>+ Add / Update Member</strong>, or continue to{" "}
            <strong>Register to Reunion</strong>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!readOnly && (
          <button
            type="button"
            onClick={() => {
              setSmartModalPersonId(null);
              setSmartModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary shadow-2xs hover:bg-primary-container transition"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
              person_add
            </span>
            + Add / Update Member
          </button>
          )}
          <Link
            href={href("/register")}
            className="inline-flex items-center gap-1 rounded-full border border-secondary-container bg-white px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-parchment-subtle transition"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
              celebration
            </span>
            Register to Reunion →
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary">
            The Chart
          </span>
          <h1 className="font-display-md text-2xl sm:text-3xl text-primary mt-0.5">
            {formatFamilyName(surname, { article: true })} Tree
          </h1>
          <p className="text-sm text-bark-muted mt-1 max-w-2xl">
            Every relative, their unions and their branches. Tap anyone to
            inspect or edit their profile — and see how this clan connects to
            others on the{" "}
            <Link href={href("/clan-map")} className="font-semibold text-secondary underline-offset-2 hover:underline">
              Clan Map
            </Link>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">

          <Link
            href={href("/tree/fullscreen")}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-bold text-on-primary shadow-xs hover:bg-primary-container transition"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
              fullscreen
            </span>
            Full Screen (Landscape)
          </Link>

          <a
            href="/api/export?dataset=members&format=csv"
            download
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs font-bold text-primary shadow-xs hover:bg-surface-container transition"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
              download
            </span>
            Export CSV
          </a>

        </div>
      </div>

      <FamilyChart
        tree={liveTree}
        surname={surname}
        crossClanMatches={crossClanMatches}
        onPersonClick={(id) => setSelectedPersonId(id)}
      />

      <PersonProfileModal
        personId={selectedPersonId}
        tree={liveTree}
        branches={branches}
        gallery={gallery}
        crossClanMatches={crossClanMatches}
        onClose={() => setSelectedPersonId(null)}
        onSelectPerson={(nextId) => setSelectedPersonId(nextId)}
        onTreeUpdated={(nextTree) => setLiveTree(nextTree)}
        onEditConnections={(id) => {
          setSelectedPersonId(null);
          setSmartModalPersonId(id);
          setSmartModalOpen(true);
        }}
      />
      <SmartRelativeModal
        open={smartModalOpen}
        onClose={() => setSmartModalOpen(false)}
        tree={liveTree}
        gallery={gallery}
        initialPersonId={smartModalPersonId}
        onSaved={(nextTree) => setLiveTree(nextTree)}
      />
    </div>
  );
}
