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
import { BotanicalTreeView } from "./BotanicalTreeView";
import { FamilyTreeExplorer } from "./FamilyTreeExplorer";
import { PersonProfileModal } from "./PersonProfileModal";
import { SmartRelativeModal } from "./SmartRelativeModal";

interface TreePageInteractiveClientProps {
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
}: TreePageInteractiveClientProps) {
  const [liveTree, setLiveTree] = useState<FamilyTreeConfig>(initialTree);
  useEffect(() => {
    setLiveTree(initialTree);
  }, [initialTree]);

  const [viewMode, setViewMode] = useState<"botanical" | "cards">("botanical");
  const [fitTreeKey, setFitTreeKey] = useState(0);
  const userToggledViewRef = useRef(false);

  // Default to mobile-fitted Cards view on phones (< 768px) unless user explicitly picks Botanical
  useEffect(() => {
    if (userToggledViewRef.current) return;
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setViewMode("cards");
    }
  }, []);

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
          <span className="material-symbols-outlined text-[18px] text-secondary shrink-0 mt-0.5">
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
          <button
            type="button"
            onClick={() => {
              setSmartModalPersonId(null);
              setSmartModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary shadow-2xs hover:bg-primary-container transition"
          >
            <span className="material-symbols-outlined text-[15px]">
              person_add
            </span>
            + Add / Update Member
          </button>
          <Link
            href="/register"
            className="inline-flex items-center gap-1 rounded-full border border-secondary-container bg-white px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-parchment-subtle transition"
          >
            <span className="material-symbols-outlined text-[15px] text-secondary">
              celebration
            </span>
            Register to Reunion →
          </Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary">
            Screen-Sensitive Lineage View
          </span>
          <h1 className="font-display-md text-2xl sm:text-3xl text-primary mt-0.5">
            {formatFamilyName(surname, { article: true })} Tree
          </h1>
          <p className="text-sm text-bark-muted mt-1 max-w-2xl">
            Automatically defaults to Mobile Cards on phones and Botanical Tree
            on wider screens — tap either toggle anytime, or tap any relative to
            inspect or edit their profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              userToggledViewRef.current = true;
              setViewMode("botanical");
              setFitTreeKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-secondary-fixed/85 border border-secondary-container px-3.5 py-2 text-xs font-bold text-on-secondary-fixed-variant shadow-xs hover:bg-secondary-fixed transition"
          >
            <span className="material-symbols-outlined text-[16px]">
              fit_screen
            </span>
            View Full Tree (Fit to Screen)
          </button>

          <Link
            href="/tree/fullscreen"
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-bold text-on-primary shadow-xs hover:bg-primary-container transition"
          >
            <span className="material-symbols-outlined text-[16px]">
              fullscreen
            </span>
            Full Screen (Landscape)
          </Link>

          <a
            href="/api/export?dataset=members&format=csv"
            download
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs font-bold text-primary shadow-xs hover:bg-surface-container transition"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary">
              download
            </span>
            Export CSV
          </a>

          <div className="inline-flex rounded-full border border-surface-variant bg-surface-container-low p-1">
            <button
              type="button"
              onClick={() => {
                userToggledViewRef.current = true;
                setViewMode("cards");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                viewMode === "cards"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                view_agenda
              </span>
              Mobile / Cards
            </button>
            <button
              type="button"
              onClick={() => {
                userToggledViewRef.current = true;
                setViewMode("botanical");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                viewMode === "botanical"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                park
              </span>
              Botanical Tree
            </button>
          </div>
        </div>
      </div>

      {viewMode === "botanical" ? (
        <BotanicalTreeView
          initialTree={liveTree}
          branches={branches}
          gallery={gallery}
          surname={surname}
          forceFitKey={fitTreeKey}
          onTreeChanged={(nextTree) => setLiveTree(nextTree)}
        />
      ) : (
        <FamilyTreeExplorer
          tree={liveTree}
          surname={surname}
          onPersonClick={(id) => setSelectedPersonId(id)}
        />
      )}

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
