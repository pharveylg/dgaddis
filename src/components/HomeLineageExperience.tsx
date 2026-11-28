"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BRANCH_PALETTES,
  BranchSlug,
  computeDynamicBranches,
  computeUnlinkedPeople,
  FamilyTreeConfig,
  formatClanName,
  formatFamilyName,
  formatPersonYears,
  getDisplayNickname,
  getInitials,
  getMonogram,
  getSampleImageLabel,
  isPersonDeceased,
  SiteConfig,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { Avatar, MourningRibbonSvg } from "./Avatar";
import { BotanicalTreeView } from "./BotanicalTreeView";
import { FamilyTreeExplorer } from "./FamilyTreeExplorer";
import { PersonProfileModal } from "./PersonProfileModal";
import { SmartRelativeModal } from "./SmartRelativeModal";
import { UnlinkedRelativesTray } from "./UnlinkedRelativesTray";
import { requestCreateClan } from "@/lib/ui-events";

interface HomeLineageExperienceProps {
  config: SiteConfig;
  householdCount: number;
  branchHouseholdCounts: Record<BranchSlug, number>;
}

export function HomeLineageExperience({
  config,
  householdCount,
  branchHouseholdCounts,
}: HomeLineageExperienceProps) {
  const { family, founders, branches, reunion } = config;

  // Live local tree state so inline edits/photo uploads in the Profile Modal reflect immediately
  const [liveTree, setLiveTree] = useState<FamilyTreeConfig>(config.tree);
  useEffect(() => {
    setLiveTree(config.tree);
  }, [config.tree]);

  // Selected person for the rich Profile Modal
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);

  // Smart Add / Link Relative modal state
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [smartModalPersonId, setSmartModalPersonId] = useState<string | null>(
    null
  );
  const [smartDefaultParentUnionId, setSmartDefaultParentUnionId] = useState<
    string | null
  >(null);

  const dynamicBranches = useMemo(
    () => computeDynamicBranches(liveTree, branches),
    [liveTree, branches]
  );

  const unlinkedPeople = useMemo(
    () => computeUnlinkedPeople(liveTree),
    [liveTree]
  );

  const [openBranches, setOpenBranches] = useState<Record<string, boolean>>({});

  const [searchTerm, setSearchTerm] = useState("");
  const [activeGenPill, setActiveGenPill] = useState<
    "all" | "root" | "gen1" | "gen2" | "gen3"
  >("all");
  const [canvasBranchFilter, setCanvasBranchFilter] = useState<
    BranchSlug | "all"
  >("all");
  const [canvasStyle, setCanvasStyle] = useState<"botanical" | "cards">(
    "botanical"
  );
  const [fitTreeKey, setFitTreeKey] = useState(0);
  const userToggledCanvasRef = React.useRef(false);

  // Quick-Action Welcome Prompt ("What would you like to do today?") + Step-by-Step Guide Prompts
  const [welcomePromptOpen, setWelcomePromptOpen] = useState(false);
  const [activeGuideStep, setActiveGuideStep] = useState<
    "tree" | "member_saved" | null
  >(null);
  const [lastSavedMember, setLastSavedMember] = useState<TreePerson | null>(
    null
  );

  useEffect(() => {
    // Arriving from the "Create a New Clan" link (?action=create-clan) means the
    // choice is already made, so the welcome prompt would only stack on top of
    // the dialog that is opening.
    let wantsCreate = false;
    try {
      wantsCreate =
        new URLSearchParams(window.location.search).get("action") ===
        "create-clan";
    } catch {
      wantsCreate = false;
    }
    if (wantsCreate) return;
    try {
      if (sessionStorage.getItem("cr_welcome_choice_done") !== "1") {
        setWelcomePromptOpen(true);
      }
    } catch {
      setWelcomePromptOpen(true);
    }
  }, []);

  // "Create a New Clan" opens the clan dialog owned by SiteChrome. Keep the
  // real href so middle-click / open-in-new-tab still work (the shell reads the
  // param on load), but handle a plain click in-page.
  function onCreateClanClick(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) {
      completeWelcomeChoice();
      return;
    }
    event.preventDefault();
    completeWelcomeChoice();
    requestCreateClan();
  }

  function completeWelcomeChoice() {
    setWelcomePromptOpen(false);
    try {
      sessionStorage.setItem("cr_welcome_choice_done", "1");
    } catch {
      // ignore
    }
  }
  useEffect(() => {
    if (userToggledCanvasRef.current) return;
    if (typeof window !== "undefined" && window.innerWidth < 768) {
      setCanvasStyle("cards");
    }
  }, []);

  const peopleById = useMemo(() => {
    const map = new Map<string, TreePerson>();
    for (const p of liveTree.people) {
      map.set(p.id, p);
    }
    return map;
  }, [liveTree.people]);

  const unionsByParent = useMemo(() => {
    const map = new Map<string, TreeUnion[]>();
    for (const u of liveTree.unions) {
      if (u.personAId) {
        map.set(u.personAId, [...(map.get(u.personAId) || []), u]);
      }
      if (u.personBId) {
        map.set(u.personBId, [...(map.get(u.personBId) || []), u]);
      }
    }
    return map;
  }, [liveTree.unions]);

  const rootUnion = useMemo(
    () =>
      liveTree.unions.find((u) => u.id === liveTree.rootUnionId) ||
      liveTree.unions[0] ||
      null,
    [liveTree.unions, liveTree.rootUnionId]
  );

  const rootPersonA = rootUnion
    ? peopleById.get(rootUnion.personAId)
    : undefined;
  const rootPersonB =
    rootUnion && rootUnion.personBId
      ? peopleById.get(rootUnion.personBId)
      : undefined;

  const isGenericProgenitorLabel = (
    val: string | undefined,
    role: "patriarch" | "matriarch"
  ) => {
    const clean = (val || "").trim().toLowerCase();
    return !clean || clean === role || clean.startsWith(`${role} `);
  };

  // Resolve live display names for Progenitor A & Progenitor B so the Progenitor tile
  // always displays their actual names (and updates immediately when edited in any modal)!
  const progenitorNameA = useMemo(() => {
    if (rootPersonA && !isGenericProgenitorLabel(rootPersonA.fullName, "patriarch")) {
      return rootPersonA.fullName;
    }
    if (!isGenericProgenitorLabel(founders.patriarch.fullName, "patriarch")) {
      return founders.patriarch.fullName;
    }
    if (!isGenericProgenitorLabel(founders.patriarch.shortName, "patriarch")) {
      return founders.patriarch.shortName;
    }
    return rootPersonA?.fullName || founders.patriarch.fullName || founders.patriarch.shortName || "Set Patriarch Name";
  }, [rootPersonA, founders.patriarch]);

  const progenitorNameB = useMemo(() => {
    if (rootPersonB && !isGenericProgenitorLabel(rootPersonB.fullName, "matriarch")) {
      return rootPersonB.fullName;
    }
    if (!isGenericProgenitorLabel(founders.matriarch.fullName, "matriarch")) {
      return founders.matriarch.fullName;
    }
    if (!isGenericProgenitorLabel(founders.matriarch.shortName, "matriarch")) {
      return founders.matriarch.shortName;
    }
    return rootPersonB?.fullName || founders.matriarch.fullName || founders.matriarch.shortName || "Set Matriarch Name";
  }, [rootPersonB, founders.matriarch]);

  const progenitorShortA = useMemo(() => {
    if (rootPersonA && !isGenericProgenitorLabel(rootPersonA.fullName, "patriarch")) {
      return getDisplayNickname(rootPersonA) || rootPersonA.fullName;
    }
    if (!isGenericProgenitorLabel(founders.patriarch.shortName, "patriarch")) {
      return founders.patriarch.shortName;
    }
    return progenitorNameA;
  }, [rootPersonA, founders.patriarch, progenitorNameA]);

  const progenitorShortB = useMemo(() => {
    if (rootPersonB && !isGenericProgenitorLabel(rootPersonB.fullName, "matriarch")) {
      return getDisplayNickname(rootPersonB) || rootPersonB.fullName;
    }
    if (!isGenericProgenitorLabel(founders.matriarch.shortName, "matriarch")) {
      return founders.matriarch.shortName;
    }
    return progenitorNameB;
  }, [rootPersonB, founders.matriarch, progenitorNameB]);

  function toggleBranch(branchId: string) {
    setOpenBranches((prev) => ({
      ...prev,
      [branchId]: !(prev[branchId] ?? branchId === dynamicBranches[0]?.id),
    }));
  }

  const allExpanded =
    dynamicBranches.length > 0 &&
    dynamicBranches.every(
      (b, idx) => openBranches[b.id] ?? idx === 0
    );

  function toggleAllBranches() {
    const next = !allExpanded;
    const map: Record<string, boolean> = {};
    for (const b of dynamicBranches) {
      map[b.id] = next;
    }
    setOpenBranches(map);
  }

  function handleGenPillClick(gen: "all" | "root" | "gen1" | "gen2" | "gen3") {
    setActiveGenPill(gen);
    if (gen === "root") {
      document
        .getElementById("roots-card")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (gen === "gen1") {
      const collapsed: Record<string, boolean> = {};
      for (const b of dynamicBranches) collapsed[b.id] = false;
      setOpenBranches(collapsed);
      document
        .getElementById("branchesContainer")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (gen === "gen2") {
      const expanded: Record<string, boolean> = {};
      for (const b of dynamicBranches) expanded[b.id] = true;
      setOpenBranches(expanded);
      document
        .getElementById("branchesContainer")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (gen === "gen3") {
      document
        .getElementById("canvas")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function jumpToCanvasForBranch(slug?: BranchSlug) {
    if (slug) setCanvasBranchFilter(slug);
    document
      .getElementById("canvas")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const normalizedSearch = searchTerm.trim().toLowerCase();

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col px-margin lg:px-margin-desktop">
      {/* Simple Guided Welcome Modal right after opening the page */}
      {welcomePromptOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5"
          onClick={completeWelcomeChoice}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="What would you like to do?"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl border border-secondary-container bg-surface-container-lowest p-5 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/logo-128.png?v=3"
                  alt="ClanRoots"
                  className="w-12 h-12 rounded-2xl shadow-md shrink-0 object-cover"
                />
                <div>
                  <span className="font-label-sm text-[10px] font-bold uppercase tracking-widest text-secondary">
                    {formatClanName(family.surname, { article: true })}
                  </span>
                  <h2 className="font-headline-md text-xl sm:text-2xl font-bold text-primary leading-tight">
                    What would you like to do?
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={completeWelcomeChoice}
                className="h-8 w-8 rounded-full bg-surface-container flex items-center justify-center text-bark-muted hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="grid gap-2.5 pt-1">
              {/* 1. Add / Update Member */}
              <button
                type="button"
                onClick={() => {
                  completeWelcomeChoice();
                  setSmartModalPersonId(null);
                  setSmartDefaultParentUnionId(null);
                  setSmartModalOpen(true);
                }}
                className="w-full flex items-center gap-3.5 rounded-2xl border-2 border-primary/20 bg-parchment-canvas hover:border-primary hover:bg-parchment-subtle p-4 text-left shadow-2xs transition group"
              >
                <div className="h-11 w-11 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">
                    person_add
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-title-md text-sm sm:text-base font-bold text-primary">
                    Add / Update Member
                  </p>
                  <p className="text-xs text-bark-muted leading-snug">
                    Add, edit or remove a member.
                  </p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-secondary group-hover:translate-x-0.5 transition">
                  arrow_forward
                </span>
              </button>

              {/* 2. View Tree */}
              <button
                type="button"
                onClick={() => {
                  completeWelcomeChoice();
                  setActiveGuideStep("tree");
                  setCanvasBranchFilter("all");
                  setFitTreeKey((k) => k + 1);
                  setTimeout(() => {
                    document
                      .getElementById("canvas")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 60);
                }}
                className="w-full flex items-center gap-3.5 rounded-2xl border-2 border-secondary-container bg-white hover:border-primary hover:bg-parchment-subtle p-4 text-left shadow-2xs transition group"
              >
                <div className="h-11 w-11 rounded-xl bg-secondary-fixed text-on-secondary-fixed-variant flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">
                    park
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-title-md text-sm sm:text-base font-bold text-primary">
                    View Tree
                  </p>
                  <p className="text-xs text-bark-muted leading-snug">
                    Jump to {liveTree.people.length} family members.
                  </p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-secondary group-hover:translate-x-0.5 transition">
                  arrow_forward
                </span>
              </button>

              {/* 3. Register to Reunion */}
              <Link
                href="/register"
                onClick={completeWelcomeChoice}
                className="w-full flex items-center gap-3.5 rounded-2xl border-2 border-secondary-container bg-white hover:border-primary hover:bg-parchment-subtle p-4 text-left shadow-2xs transition group"
              >
                <div className="h-11 w-11 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">
                    celebration
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-title-md text-sm sm:text-base font-bold text-primary">
                    Register to Reunion
                  </p>
                  <p className="text-xs text-bark-muted leading-snug">
                    RSVP your household ({householdCount} joined).
                  </p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-secondary group-hover:translate-x-0.5 transition">
                  arrow_forward
                </span>
              </Link>

              {/* 4. Create a New Clan — starts a separate clan tree. */}
              <Link
                href="/?action=create-clan"
                onClick={onCreateClanClick}
                className="w-full flex items-center gap-3.5 rounded-2xl border-2 border-dashed border-secondary-container bg-white hover:border-primary hover:bg-parchment-subtle p-4 text-left shadow-2xs transition group"
              >
                <div className="h-11 w-11 rounded-xl bg-surface-container-high text-primary flex items-center justify-center shrink-0 shadow-xs">
                  <span className="material-symbols-outlined text-[22px]">
                    add_home_work
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-title-md text-sm sm:text-base font-bold text-primary">
                    Create a New Clan
                  </p>
                  <p className="text-xs text-bark-muted leading-snug">
                    Start a separate clan tree.
                  </p>
                </div>
                <span className="material-symbols-outlined text-[18px] text-secondary group-hover:translate-x-0.5 transition">
                  arrow_forward
                </span>
              </Link>
            </div>

            <p className="text-[11px] text-center text-bark-muted pt-1">
              Tip: Not sure where to start? Pick <strong>View Tree</strong> to
              look around first — we’ll guide you step by step!
            </p>
          </div>
        </div>
      )}

      {/* Persistent Quick Action Strip at the very top of Home (4 choices) */}
      <section className="pt-space-md pb-1 min-w-0">
        <div className="rounded-3xl border border-secondary-container bg-parchment-canvas p-4 sm:p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-secondary">
                Quick Start ·{" "}
                {formatClanName(family.surname, { article: true })}
              </span>
              <h2 className="font-headline-sm text-base sm:text-lg font-bold text-primary">
                What would you like to do today?
              </h2>
            </div>
            <span className="text-[11px] italic text-bark-muted hidden sm:inline">
              Connected by roots, united by history.
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                setSmartModalPersonId(null);
                setSmartDefaultParentUnionId(null);
                setSmartModalOpen(true);
              }}
              className="flex items-center gap-3 rounded-2xl bg-primary text-on-primary px-4 py-3 text-left shadow-sm hover:bg-primary-container transition active:scale-[0.99]"
            >
              <span className="material-symbols-outlined text-[22px] text-bronze-burnished shrink-0">
                person_add
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold leading-tight">
                  Add / Update Member
                </p>
                <p className="text-[11px] text-on-primary/80 leading-snug">
                  Add or edit a member
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveGuideStep("tree");
                setCanvasBranchFilter("all");
                setFitTreeKey((k) => k + 1);
                document
                  .getElementById("canvas")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="flex items-center gap-3 rounded-2xl border border-secondary-container bg-white text-primary px-4 py-3 text-left shadow-xs hover:border-primary hover:bg-parchment-subtle transition active:scale-[0.99]"
            >
              <span className="material-symbols-outlined text-[22px] text-secondary shrink-0">
                park
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold leading-tight">
                  View Tree
                </p>
                <p className="text-[11px] text-bark-muted leading-snug">
                  {liveTree.people.length} family members
                </p>
              </div>
            </button>

            <Link
              href="/register"
              className="flex items-center gap-3 rounded-2xl border border-secondary-container bg-white text-primary px-4 py-3 text-left shadow-xs hover:border-primary hover:bg-parchment-subtle transition active:scale-[0.99]"
            >
              <span className="material-symbols-outlined text-[22px] text-secondary shrink-0">
                celebration
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold leading-tight">
                  Register to Reunion
                </p>
                <p className="text-[11px] text-bark-muted leading-snug">
                  {householdCount} households joined
                </p>
              </div>
            </Link>

            {/* Fourth option: start a brand-new clan rather than working inside
                the one currently loaded. */}
            <Link
              href="/?action=create-clan"
              onClick={onCreateClanClick}
              className="flex items-center gap-3 rounded-2xl border border-dashed border-secondary-container bg-white text-primary px-4 py-3 text-left shadow-xs hover:border-primary hover:bg-parchment-subtle transition active:scale-[0.99]"
            >
              <span className="material-symbols-outlined text-[22px] text-secondary shrink-0">
                add_home_work
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold leading-tight">
                  Create a New Clan
                </p>
                <p className="text-[11px] text-bark-muted leading-snug">
                  Separate tree &amp; link
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* Responsive Top Section: Narrative/Search on Left, Root / Progenitors Card on Right */}
      <section
        id="search"
        className="pt-space-md lg:pt-space-xl pb-space-md grid gap-6 lg:grid-cols-12 lg:items-stretch min-w-0"
      >
        {/* Left Column (7 cols on lg) */}
        <div className="lg:col-span-7 flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <Link
                href="/edit/family"
                title="Click to edit family identity & counts"
                className="group inline-flex items-center gap-space-xs hover:underline decoration-bronze-burnished underline-offset-4"
              >
                <span className="material-symbols-outlined material-symbols-filled text-[18px] text-secondary">
                  park
                </span>
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                  Centennial Lineage Record ·{" "}
                  {formatFamilyName(family.surname, { article: true })}
                </span>
                <span className="material-symbols-outlined text-[13px] text-secondary opacity-75 group-hover:opacity-100">
                  edit
                </span>
              </Link>

              <Link
                href="/edit/family"
                className="inline-flex items-center gap-1 rounded-full bg-surface-container-low px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-surface-container transition"
              >
                <span className="material-symbols-outlined text-[13px] text-secondary">
                  photo_camera
                </span>
                Edit hero &amp; identity
              </Link>
            </div>

            <h1 className="font-headline-lg text-headline-lg sm:text-display-hero text-primary tracking-tight">
              Our Family Branches
            </h1>

            <p className="mt-1 font-headline-sm text-sm sm:text-base italic text-secondary">
              “Connected by roots, united by history.”
            </p>

            <p className="font-body-md text-body-md sm:text-body-lg text-bark-muted mt-1.5 max-w-2xl leading-relaxed">
              Tracing our <strong>Progenitors</strong>{" "}
              {rootPersonA ? (
                <button
                  type="button"
                  onClick={() => setSelectedPersonId(rootPersonA.id)}
                  className="font-semibold text-primary underline decoration-bronze-burnished/60 decoration-dotted underline-offset-4 hover:text-secondary"
                >
                  {progenitorShortA}
                </button>
              ) : (
                progenitorShortA
              )}{" "}
              &amp;{" "}
              {rootPersonB ? (
                <button
                  type="button"
                  onClick={() => setSelectedPersonId(rootPersonB.id)}
                  className="font-semibold text-primary underline decoration-bronze-burnished/60 decoration-dotted underline-offset-4 hover:text-secondary"
                >
                  {progenitorShortB}
                </button>
              ) : (
                progenitorShortB
              )}{" "}
              down through <strong>1st Gen</strong> branches,{" "}
              <Link
                href="/edit/family"
                className="underline decoration-dotted underline-offset-4 hover:text-primary"
              >
                {family.grandchildrenCount} 2nd Gen grandchildren &amp;{" "}
                {family.greatGrandchildrenCount} 3rd Gen great-grandchildren
              </Link>
              . Tap any relative for their profile, spouse, children, social
              handles &amp; notes.
            </p>
          </div>

          <div className="mt-space-md">
            {/* Interactive Search Bar */}
            <div className="relative">
              <div className="bg-surface-container-low rounded-xl shadow-sm flex items-center px-space-md py-2.5 border border-surface-variant/60 focus-within:border-primary transition-all focus-within:shadow-md focus-within:bg-surface-container-lowest">
                <span className="material-symbols-outlined text-[20px] text-bark-muted mr-space-sm">
                  search
                </span>
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search relative name, nickname, @handle, branch, birth year..."
                  className="w-full bg-transparent font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none"
                />
                {searchTerm && (
                  <button
                    type="button"
                    aria-label="Clear Search"
                    onClick={() => setSearchTerm("")}
                    className="text-outline-variant hover:text-on-surface p-1"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      cancel
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Generational Quick Jump Track: Root / Progenitors -> 1st Gen -> 2nd Gen -> 3rd Gen */}
            <div className="mt-space-md -mx-margin px-margin lg:mx-0 lg:px-0 overflow-x-auto no-scrollbar flex lg:flex-wrap items-center gap-space-xs py-1">
              {[
                { id: "all", label: "All Lineages" },
                { id: "root", label: "Root: Progenitors (2)" },
                {
                  id: "gen1",
                  label: `1st Gen: ${dynamicBranches.length} ${
                    dynamicBranches.length === 1 ? "Branch" : "Branches"
                  }`,
                },
                {
                  id: "gen2",
                  label: `2nd Gen: ${family.grandchildrenCount} Grandchildren`,
                },
                {
                  id: "gen3",
                  label: `3rd Gen: ${family.greatGrandchildrenCount} Great-Grand`,
                },
              ].map((pill) => {
                const active = activeGenPill === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() =>
                      handleGenPillClick(
                        pill.id as "all" | "root" | "gen1" | "gen2" | "gen3"
                      )
                    }
                    className={`flex-shrink-0 px-3.5 py-1.5 rounded-full font-label-md text-label-md transition-all ${
                      active
                        ? "bg-primary text-on-primary shadow-sm"
                        : "bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column (5 cols on lg): Root / Progenitors Milestone Card */}
        <div id="roots-card" className="lg:col-span-5 flex min-w-0">
          <div className="w-full bg-parchment-surface rounded-2xl p-space-md sm:p-space-lg shadow-sm border border-branch-connector/70 relative overflow-hidden flex flex-col justify-between">
            <div className="absolute -right-6 -bottom-6 w-36 h-36 rounded-full bg-secondary-fixed/35 pointer-events-none blur-xl" />

            <div className="flex items-start gap-space-md relative z-10">
              {/* Hero Portrait Thumbnail -> Opens Progenitor Profile Modal */}
              <div className="relative flex-shrink-0 group">
                <button
                  type="button"
                  onClick={() =>
                    rootPersonA && setSelectedPersonId(rootPersonA.id)
                  }
                  title="Tap to view Progenitor profile, spouse & 1st Gen children"
                  className="block text-left"
                >
                  {family.heroPortrait ? (
                    <div className="relative overflow-hidden rounded-xl shadow-sm bg-surface-container ring-2 ring-white group-hover:scale-[1.02] transition w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={family.heroPortrait}
                        alt={`${progenitorNameA} & ${progenitorNameB}`}
                        className="w-full h-full object-cover"
                      />
                      {getSampleImageLabel(family.heroPortrait) && (
                        <span className="pointer-events-none absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 text-[8px] font-bold text-[#ffddae]">
                          {getSampleImageLabel(family.heroPortrait)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="w-16 h-16 sm:w-20 sm:h-20 lg:w-24 lg:h-24 rounded-xl bg-primary-container text-bronze-burnished flex items-center justify-center font-headline-md shadow-sm ring-2 ring-white">
                      {getMonogram(progenitorShortA, progenitorShortB)}
                    </div>
                  )}
                </button>
                <span className="absolute -bottom-1.5 -right-1 bg-secondary text-on-secondary text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-tighter shadow-sm">
                  Progenitors
                </span>
              </div>

              <div className="flex flex-col min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                    Tree Root · Progenitors
                  </span>
                  {(isPersonDeceased(rootPersonA) ||
                    isPersonDeceased(rootPersonB)) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1b1817] px-2 py-0.5 text-[9px] font-bold text-[#ffddae] ring-1 ring-[#D4AF37]/70">
                      <MourningRibbonSvg className="h-2.5 w-2.5" />
                      In Memoriam
                    </span>
                  )}
                  <Link
                    href="/edit/family"
                    className="font-label-sm text-label-sm text-secondary font-bold hover:underline"
                  >
                    Est. {family.establishedYear}
                  </Link>
                </div>

                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-headline-sm sm:text-headline-md text-primary leading-tight">
                  {rootPersonA ? (
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(rootPersonA.id)}
                      className="hover:underline decoration-bronze-burnished underline-offset-4 text-left"
                    >
                      {progenitorNameA}
                    </button>
                  ) : (
                    <Link
                      href="/edit/founders"
                      className="hover:underline decoration-bronze-burnished underline-offset-4"
                    >
                      {progenitorNameA}
                    </Link>
                  )}
                  <span>&amp;</span>
                  {rootPersonB ? (
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(rootPersonB.id)}
                      className="hover:underline decoration-bronze-burnished underline-offset-4 text-left"
                    >
                      {progenitorNameB}
                    </button>
                  ) : (
                    <Link
                      href="/edit/founders"
                      className="hover:underline decoration-bronze-burnished underline-offset-4"
                    >
                      {progenitorNameB}
                    </Link>
                  )}
                </div>

                <span className="font-body-sm text-body-sm text-bark-muted mt-0.5">
                  {family.origin}
                </span>

                <p className="mt-1 text-xs text-on-surface-variant line-clamp-2">
                  Tap either Progenitor name above to view their profile, children
                  &amp; notes — or use the edit pencil below.
                </p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-branch-connector/50 flex flex-wrap items-center justify-between gap-2 relative z-10 text-[11px] font-medium text-on-surface-variant">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 bg-surface-container-lowest/90 px-2.5 py-1 rounded-md shadow-xs">
                  <span className="material-symbols-outlined text-[13px] text-secondary">
                    family_restroom
                  </span>
                  {dynamicBranches.length}{" "}
                  {dynamicBranches.length === 1
                    ? "1st Gen Branch"
                    : "1st Gen Branches"}
                </span>
                <span className="inline-flex items-center gap-1 bg-surface-container-lowest/90 px-2.5 py-1 rounded-md shadow-xs">
                  <span className="material-symbols-outlined text-[13px] text-primary">
                    auto_stories
                  </span>
                  {liveTree.people.length} Kin · {householdCount} Households
                </span>
                {rootUnion?.marriedYear && (
                  <Link
                    href={`/edit/tree?union=${encodeURIComponent(
                      rootUnion.id
                    )}`}
                    title="Edit Progenitors marriage year on tree"
                    className="inline-flex items-center rounded-md bg-secondary-fixed px-2 py-1 text-[10px] font-bold text-on-secondary-fixed-variant hover:bg-secondary-container transition"
                  >
                    m. {family.foundersMarriageYear}
                  </Link>
                )}
              </div>

              <Link
                href="/edit/founders"
                title="Open Progenitors / Founders Editor"
                className="inline-flex items-center gap-1 bg-surface-container-lowest px-2.5 py-1 rounded-md shadow-xs text-primary font-semibold hover:bg-secondary-fixed/50 transition"
              >
                <span className="material-symbols-outlined text-[13px] text-secondary">
                  edit
                </span>
                Edit Progenitors
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 1st Generation Branches Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-2 mb-3">
        <div className="flex items-center gap-2">
          <h2 className="font-headline-sm sm:text-headline-md text-primary">
            1st Generation Branch Lineages
          </h2>
          <span className="hidden sm:inline-block rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-semibold text-bark-muted">
            Auto-created from Children of the Progenitors
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSmartModalPersonId(null);
              setSmartDefaultParentUnionId(rootUnion?.id || null);
              setSmartModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition"
          >
            <span className="material-symbols-outlined text-[15px] text-bronze-burnished">
              person_add
            </span>
            + Add 1st Gen Child / Relative
          </button>

          {dynamicBranches.length > 0 && (
            <button
              type="button"
              onClick={toggleAllBranches}
              className="inline-flex items-center gap-1 rounded-full bg-surface-container-low hover:bg-surface-container px-3 py-1.5 font-label-md text-label-md text-primary transition"
            >
              <span className="material-symbols-outlined text-[16px] text-secondary">
                {allExpanded ? "unfold_less" : "unfold_more"}
              </span>
              {allExpanded ? "Collapse all" : "Expand all"}
            </button>
          )}
        </div>
      </div>

      {/* Dynamic Branches Lineage Accordion Deck (Scales from 0 to N branches automatically!) */}
      {dynamicBranches.length === 0 ? (
        <section
          id="branchesContainer"
          className="mb-space-xl rounded-2xl border-2 border-dashed border-branch-connector bg-parchment-canvas p-6 sm:p-8 text-center space-y-3"
        >
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-secondary-fixed/70 text-secondary">
            <span className="material-symbols-outlined text-[24px]">
              account_tree
            </span>
          </span>
          <h3 className="font-headline-sm text-lg font-bold text-primary">
            No 1st Gen Branches Linked Yet
          </h3>
          <p className="mx-auto max-w-xl text-xs sm:text-sm text-bark-muted leading-relaxed">
            Branches are created <strong>100% automatically</strong> — whether
            your Progenitors had 1 child or 9 children. Click{" "}
            <strong>+ Add Relative</strong> and set their Parents to your{" "}
            <strong>Root Progenitors</strong> to create your first branch
            lineage!
          </p>
          <div>
            <button
              type="button"
              onClick={() => {
                setSmartModalPersonId(null);
                setSmartDefaultParentUnionId(rootUnion?.id || null);
                setSmartModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container transition"
            >
              <span className="material-symbols-outlined text-[17px] text-bronze-burnished">
                person_add
              </span>
              + Add First 1st Gen Child
            </button>
          </div>
        </section>
      ) : (
        <section
          id="branchesContainer"
          className="grid grid-cols-1 lg:grid-cols-2 lg:items-start gap-space-sm lg:gap-space-md mb-space-xl min-w-0"
        >
          {dynamicBranches.map((dyn, idx) => {
            const palette = BRANCH_PALETTES[dyn.paletteSlug];
            const legacyBranch = dyn.legacySlug
              ? branches[dyn.legacySlug]
              : undefined;
            const headPerson = dyn.headPerson;
            const headUnion = dyn.headUnion;
            const spousePerson = dyn.spousePerson;
            const secondGenChildren = dyn.secondGenChildren;
            const branchPeople = dyn.descendantPeople;
            const missingYearMembers = dyn.missingYearMembers;

            if (normalizedSearch) {
              const haystack = [
                dyn.displayName,
                dyn.headCouple,
                dyn.roleLine,
                dyn.homeCity,
                legacyBranch?.elderName || "",
                legacyBranch?.story || "",
                ...branchPeople.map(
                  (p) =>
                    `${p.fullName} ${p.nickname || ""} ${p.born} ${p.died} ${
                      p.socialHandle || ""
                    }`
                ),
              ]
                .join(" ")
                .toLowerCase();

              if (!haystack.includes(normalizedSearch)) {
                return null;
              }
            }

            const isExpanded =
              Boolean(normalizedSearch) ||
              (openBranches[dyn.id] ?? idx === 0);
            const portraitSrc = headPerson.photoUrl || "";
            const sampleBadge = getSampleImageLabel(portraitSrc);
            const hhCount = dyn.legacySlug
              ? branchHouseholdCounts[dyn.legacySlug] || 0
              : 0;

            return (
              <article
                key={dyn.id}
                className={`min-w-0 bg-surface-container-lowest rounded-2xl border border-surface-variant/80 overflow-hidden transition-all duration-300 ${
                  isExpanded ? "shadow-md" : "shadow-sm hover:shadow-md"
                }`}
              >
                {/* Accordion Header */}
                <div className="w-full p-space-md flex items-center justify-between gap-space-sm bg-surface-container-lowest hover:bg-surface-container-low/50 transition-colors">
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleBranch(dyn.id)}
                    className="flex items-center gap-space-md min-w-0 flex-1 text-left"
                  >
                    <div
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center font-headline-sm text-headline-sm flex-shrink-0 shadow-sm relative overflow-hidden ${
                        isPersonDeceased(headPerson)
                          ? "bg-[#2a231e] text-[#f5e7ca] ring-1 ring-[#D4AF37]/70"
                          : "bg-primary-container text-on-primary-container"
                      }`}
                    >
                      {portraitSrc ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={portraitSrc}
                            alt={dyn.displayName}
                            className={`w-full h-full object-cover ${
                              isPersonDeceased(headPerson)
                                ? "sepia-[.24] saturate-[.78]"
                                : ""
                            }`}
                          />
                          <div className="absolute inset-0 bg-primary/10" />
                          {sampleBadge && (
                            <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[7px] font-bold text-[#ffddae]">
                              {sampleBadge}
                            </span>
                          )}
                        </>
                      ) : (
                        <span>{getInitials(headPerson.fullName)}</span>
                      )}
                      {isPersonDeceased(headPerson) && (
                        <span
                          title="In Memoriam"
                          className="pointer-events-none absolute top-0.5 right-0.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#1b1817] text-[#ffddae] ring-1 ring-[#D4AF37]/80 shadow-xs"
                        >
                          <MourningRibbonSvg className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-headline-sm text-headline-sm text-primary truncate">
                          {dyn.displayName}
                        </span>
                        <span className="bg-secondary-fixed/60 text-on-secondary-fixed-variant text-[10px] font-bold px-1.5 py-0.5 rounded uppercase">
                          1st Gen · {dyn.romanLabel}
                        </span>
                        {isPersonDeceased(headPerson) && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#1b1817] px-2 py-0.5 text-[9px] font-bold text-[#ffddae] ring-1 ring-[#D4AF37]/70">
                            <MourningRibbonSvg className="h-2.5 w-2.5" />
                            In Memoriam
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-space-xs mt-0.5 flex-wrap">
                        <span className="font-label-sm text-label-sm text-secondary font-bold">
                          {branchPeople.length} Kin
                          {hhCount > 0
                            ? ` · ${hhCount} ${
                                hhCount === 1 ? "Household" : "Households"
                              }`
                            : ""}
                        </span>

                        {missingYearMembers.length > 0 ? (
                          <>
                            <span className="text-bark-muted text-[10px]">
                              •
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-secondary text-[11px] font-semibold bg-secondary-fixed/40 px-1.5 py-0.2 rounded">
                              <span className="material-symbols-outlined text-[13px]">
                                history_edu
                              </span>
                              Needs Review
                            </span>
                          </>
                        ) : dyn.homeCity ? (
                          <>
                            <span className="text-bark-muted text-[10px]">
                              •
                            </span>
                            <span className="inline-flex items-center gap-0.5 text-primary text-[11px] font-semibold">
                              <span className="material-symbols-outlined text-[14px]">
                                check_circle
                              </span>
                              {dyn.homeCity}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  {/* Edit 1st Gen Head / Link Family + Expand Toggle */}
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPersonId(headPerson.id)}
                      title={`Open ${headPerson.fullName}'s profile & edit`}
                      className="inline-flex items-center gap-1 rounded-full bg-parchment-canvas border border-branch-connector/70 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-secondary-fixed/50 transition"
                    >
                      <span className="material-symbols-outlined text-[14px] text-secondary">
                        person
                      </span>
                      <span className="hidden sm:inline">Profile</span>
                    </button>

                    <button
                      type="button"
                      aria-label={
                        isExpanded ? "Collapse branch" : "Expand branch"
                      }
                      onClick={() => toggleBranch(dyn.id)}
                      className={`w-8 h-8 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant transition-transform duration-300 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        expand_more
                      </span>
                    </button>
                  </div>
                </div>

                {/* Accordion Collapsible Content */}
                {isExpanded && (
                  <div className="px-space-md pb-space-md flex flex-col gap-space-md border-t border-surface-container">
                    {missingYearMembers.length > 0 && (
                      <div className="mt-space-sm bg-secondary-fixed/35 rounded-lg p-3 flex items-start gap-space-sm border border-secondary-container">
                        <span className="material-symbols-outlined text-[20px] text-secondary flex-shrink-0 mt-0.5">
                          info
                        </span>
                        <div className="flex flex-col">
                          <span className="font-title-md text-title-md text-on-secondary-fixed-variant font-bold leading-tight">
                            {missingYearMembers.length} Missing Birth Year
                            {missingYearMembers.length > 1 ? "s" : ""} on Record
                          </span>
                          <p className="font-body-sm text-body-sm text-bark-muted mt-0.5 leading-snug">
                            {missingYearMembers
                              .map((m) => m.fullName)
                              .join(", ")}{" "}
                            currently shows <em>add years</em> on the tree.
                          </p>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPersonId(missingYearMembers[0].id)
                            }
                            className="mt-1.5 self-start font-label-md text-label-md text-primary font-bold underline"
                          >
                            Open {missingYearMembers[0].fullName}&apos;s Profile
                            to Verify →
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 1st Gen Branch Head Detail Mini-Card */}
                    <div className="mt-space-sm bg-parchment-canvas rounded-lg p-space-sm flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-space-sm min-w-0">
                        <div
                          className={`w-2 h-9 rounded-full ${palette.barClass}`}
                        />
                        <div className="flex flex-col min-w-0">
                          <button
                            type="button"
                            onClick={() => setSelectedPersonId(headPerson.id)}
                            className="font-title-md text-title-md text-primary font-bold hover:underline decoration-bronze-burnished underline-offset-2 text-left"
                          >
                            {headPerson.fullName}
                          </button>
                          <span className="font-body-sm text-body-sm text-bark-muted">
                            {dyn.roleLine}
                          </span>
                        </div>
                      </div>

                      {spousePerson ? (
                        <button
                          type="button"
                          onClick={() => setSelectedPersonId(spousePerson.id)}
                          className="flex flex-col items-end hover:opacity-80 transition text-right"
                        >
                          <span className="text-[10px] font-semibold text-on-surface-variant bg-surface-container px-2 py-0.5 rounded">
                            {headUnion?.marriedYear
                              ? `Spouse · m. ${headUnion.marriedYear}`
                              : "Partner"}
                          </span>
                          <span className="font-body-sm text-body-sm text-primary font-medium mt-0.5 underline decoration-dotted">
                            {spousePerson.fullName}
                          </span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSmartModalPersonId(headPerson.id);
                            setSmartDefaultParentUnionId(null);
                            setSmartModalOpen(true);
                          }}
                          className="rounded-full bg-surface-container-lowest border border-outline-variant px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-surface-container"
                        >
                          + Link spouse / child
                        </button>
                      )}
                    </div>

                    {/* Optional Notes / Story */}
                    {(headPerson.notes || legacyBranch?.story) && (
                      <p className="font-body-sm text-body-sm text-bark-muted leading-relaxed px-1">
                        {headPerson.notes || legacyBranch?.story}
                      </p>
                    )}

                    {/* Nested 2nd Generation Children */}
                    {secondGenChildren.length > 0 && (
                      <div className="flex flex-col relative pl-4 mt-1 space-y-2.5">
                        <div className="absolute left-1 top-2 bottom-5 w-0.5 bg-branch-connector rounded-full" />

                        {secondGenChildren.map((child) => {
                          const childYears = formatPersonYears(
                            child.born,
                            child.died
                          );
                          const childUnion = (
                            unionsByParent.get(child.id) || []
                          )[0];
                          const childSpouse = childUnion
                            ? peopleById.get(
                                childUnion.personAId === child.id
                                  ? childUnion.personBId
                                  : childUnion.personAId
                              )
                            : undefined;
                          const thirdGenCount = childUnion
                            ? childUnion.childrenIds.length
                            : 0;

                          return (
                            <div key={child.id} className="relative">
                              <div className="absolute -left-3 top-5 w-3 h-0.5 bg-branch-connector" />
                              <div className="bg-surface-container rounded-lg p-3 shadow-xs hover:shadow-sm transition-shadow">
                                <div className="flex items-start justify-between gap-space-xs">
                                  <button
                                    type="button"
                                    onClick={() => setSelectedPersonId(child.id)}
                                    className="flex items-center gap-space-sm min-w-0 group text-left"
                                  >
                                    <Avatar
                                      name={child.fullName}
                                      photoUrl={child.photoUrl}
                                      branch={child.branch}
                                      size="md"
                                      deceased={isPersonDeceased(child)}
                                    />
                                    <div className="flex flex-col min-w-0">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-title-md text-title-md text-on-surface truncate group-hover:underline decoration-bronze-burnished">
                                          {child.fullName}
                                        </span>
                                        <span className="bg-primary/10 text-primary text-[10px] font-bold px-1.5 py-0.2 rounded">
                                          2nd Gen
                                        </span>
                                        {isPersonDeceased(child) && (
                                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#1b1817] px-1.5 py-0.2 text-[9px] font-bold text-[#ffddae] ring-1 ring-[#D4AF37]/60">
                                            <MourningRibbonSvg className="h-2.5 w-2.5" />
                                            In Memoriam
                                          </span>
                                        )}
                                      </div>
                                      <span
                                        className={`font-body-sm text-body-sm ${
                                          childYears.isMuted
                                            ? "italic text-secondary font-medium"
                                            : "text-bark-muted"
                                        }`}
                                      >
                                        {childYears.text}
                                        {child.roleOrOccupation
                                          ? ` • ${child.roleOrOccupation}`
                                          : ""}
                                      </span>
                                    </div>
                                  </button>

                                  {thirdGenCount > 0 && (
                                    <span className="text-bark-muted text-xs font-semibold bg-surface-container-high px-2 py-0.5 rounded-full flex-shrink-0">
                                      {thirdGenCount}{" "}
                                      {thirdGenCount === 1 ? "child" : "kids"}
                                    </span>
                                  )}
                                </div>

                                {(childSpouse || thirdGenCount > 0) && (
                                  <div className="mt-2.5 bg-surface-container-lowest/75 rounded p-2 flex items-center justify-between gap-2 text-xs">
                                    <div className="flex items-center gap-1.5 text-on-surface-variant min-w-0">
                                      <span className="material-symbols-outlined text-[14px] text-bark-muted">
                                        favorite
                                      </span>
                                      {childSpouse ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setSelectedPersonId(childSpouse.id)
                                          }
                                          className="truncate hover:underline text-left"
                                        >
                                          {childUnion?.marriedYear ? (
                                            <>
                                              m.{" "}
                                              <strong>
                                                {childSpouse.fullName}
                                              </strong>{" "}
                                              ({childUnion.marriedYear})
                                            </>
                                          ) : (
                                            <>
                                              partner:{" "}
                                              <strong>
                                                {childSpouse.fullName}
                                              </strong>
                                            </>
                                          )}
                                        </button>
                                      ) : (
                                        <span className="italic text-bark-muted">
                                          Single parent household
                                        </span>
                                      )}
                                    </div>

                                    {thirdGenCount > 0 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          jumpToCanvasForBranch(dyn.legacySlug)
                                        }
                                        className="text-secondary font-semibold hover:underline flex items-center gap-0.5 text-[11px] shrink-0"
                                      >
                                        View {thirdGenCount} 3rd Gen
                                        <span className="material-symbols-outlined text-[12px]">
                                          arrow_downward
                                        </span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSmartModalPersonId(null);
                          setSmartDefaultParentUnionId(
                            headUnion?.id || null
                          );
                          setSmartModalOpen(true);
                        }}
                        className="flex-1 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest hover:bg-surface-container text-primary font-label-md text-label-md flex items-center justify-center gap-1 transition"
                      >
                        <span className="material-symbols-outlined text-[16px] text-secondary">
                          person_add
                        </span>
                        + Add Child to {dyn.displayName}
                      </button>

                      <button
                        type="button"
                        onClick={() => jumpToCanvasForBranch(dyn.legacySlug)}
                        className="flex-1 py-2 rounded-lg bg-surface-container-high hover:bg-surface-container-highest text-primary font-label-md text-label-md flex items-center justify-center gap-1.5 transition-all"
                      >
                        <span className="material-symbols-outlined text-[17px]">
                          nature_people
                        </span>
                        View on Tree
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      {/* Home Unlinked Relatives Tray (if any exist and cards view is active, or before tree) */}
      {canvasStyle === "cards" && unlinkedPeople.length > 0 && (
        <section className="mb-space-lg">
          <UnlinkedRelativesTray
            unlinkedPeople={unlinkedPeople}
            onInspectPerson={(id) => setSelectedPersonId(id)}
            onLinkPerson={(id) => {
              setSmartModalPersonId(id);
              setSmartDefaultParentUnionId(null);
              setSmartModalOpen(true);
            }}
            onAddNewPerson={() => {
              setSmartModalPersonId(null);
              setSmartDefaultParentUnionId(null);
              setSmartModalOpen(true);
            }}
          />
        </section>
      )}

      {/* Full Interactive Lineage Tree Canvas (Botanical Tree w/ Avatars + Nicknames + Years OR Detailed Cards) */}
      <section id="canvas" className="mb-space-xl scroll-mt-20 space-y-3 min-w-0">
        {/* Post-Save Next-Steps Guide Banner (After Adding or Updating a Member) */}
        {activeGuideStep === "member_saved" && (
          <div className="rounded-2xl border-2 border-primary/30 bg-primary-fixed/45 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary mt-0.5">
                  <span className="material-symbols-outlined text-[16px]">
                    check
                  </span>
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">
                    Member Saved! · Suggested Next Steps
                  </p>
                  <p className="text-xs sm:text-sm text-on-surface mt-0.5 leading-snug">
                    <strong>
                      {lastSavedMember?.fullName || "Your family member"}
                    </strong>{" "}
                    is now updated on the tree below. What would you like to do
                    next?
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss guide"
                onClick={() => setActiveGuideStep(null)}
                className="text-bark-muted hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {lastSavedMember && (
                <button
                  type="button"
                  onClick={() => setSelectedPersonId(lastSavedMember.id)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-primary/30 px-3.5 py-1.5 text-xs font-bold text-primary shadow-2xs hover:bg-parchment-subtle transition"
                >
                  <span className="material-symbols-outlined text-[15px] text-secondary">
                    badge
                  </span>
                  Open {lastSavedMember.firstName || "Member"}’s Profile / Add
                  Child
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSmartModalPersonId(null);
                  setSmartDefaultParentUnionId(null);
                  setSmartModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary shadow-2xs hover:bg-primary-container transition"
              >
                <span className="material-symbols-outlined text-[15px]">
                  person_add
                </span>
                + Add Another Relative
              </button>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary text-on-secondary px-3.5 py-1.5 text-xs font-bold shadow-2xs hover:opacity-95 transition"
              >
                <span className="material-symbols-outlined text-[15px]">
                  celebration
                </span>
                Next: Register Household to Reunion →
              </Link>
            </div>
          </div>
        )}

        {/* Guided Tree Coach Banner (Shown when user chooses "View Tree") */}
        {activeGuideStep === "tree" && (
          <div className="rounded-2xl border-2 border-secondary-container bg-secondary-fixed/40 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-on-secondary mt-0.5">
                  <span className="material-symbols-outlined text-[16px]">
                    lightbulb
                  </span>
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-on-secondary-fixed-variant">
                    Viewing the Family Tree · How It Works &amp; Next Steps
                  </p>
                  <ul className="mt-1 space-y-1 text-xs text-on-surface leading-snug list-disc pl-4">
                    <li>
                      <strong>Tap any relative’s card or photo</strong> below to
                      view their story, upload a portrait, or{" "}
                      <strong>+ Add Child</strong> directly under them.
                    </li>
                    <li>
                      Switch between <strong>Mobile / Cards</strong> (easiest
                      reading on phones) and{" "}
                      <strong>View Full Tree (Fit to Screen)</strong> anytime.
                    </li>
                  </ul>
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss guide"
                onClick={() => setActiveGuideStep(null)}
                className="text-bark-muted hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  setSmartModalPersonId(null);
                  setSmartDefaultParentUnionId(null);
                  setSmartModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary shadow-2xs hover:bg-primary-container transition"
              >
                <span className="material-symbols-outlined text-[15px]">
                  person_add
                </span>
                Don’t see yourself yet? + Add / Update Member
              </button>
              <Link
                href="/register"
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-secondary-container px-3.5 py-1.5 text-xs font-bold text-primary shadow-2xs hover:bg-parchment-subtle transition"
              >
                <span className="material-symbols-outlined text-[15px] text-secondary">
                  celebration
                </span>
                Next: Register to Reunion →
              </Link>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline-sm sm:text-headline-md text-primary">
              Full Family Tree View
            </h2>
            <p className="text-xs text-bark-muted">
              Defaults to mobile-friendly view on phones — switch anytime between
              Detailed Cards and the Botanical Tree, or{" "}
              <Link href="/tree" className="font-semibold text-secondary underline">
                open the dedicated full-screen tree
              </Link>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                userToggledCanvasRef.current = true;
                setCanvasStyle("botanical");
                setFitTreeKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-secondary-fixed/85 border border-secondary-container px-3 py-1.5 text-xs font-bold text-on-secondary-fixed-variant shadow-xs hover:bg-secondary-fixed transition"
            >
              <span className="material-symbols-outlined text-[15px]">
                fit_screen
              </span>
              View Full Tree (Fit to Screen)
            </button>

            <div className="inline-flex rounded-full border border-surface-variant bg-surface-container-low p-1">
              <button
                type="button"
                onClick={() => {
                  userToggledCanvasRef.current = true;
                  setCanvasStyle("cards");
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  canvasStyle === "cards"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-primary"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  view_agenda
                </span>
                Mobile / Cards
              </button>
              <button
                type="button"
                onClick={() => {
                  userToggledCanvasRef.current = true;
                  setCanvasStyle("botanical");
                }}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  canvasStyle === "botanical"
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-primary"
                }`}
              >
                <span className="material-symbols-outlined text-[15px]">
                  park
                </span>
                Botanical Tree
              </button>
            </div>
          </div>
        </div>

        {canvasStyle === "botanical" ? (
          <BotanicalTreeView
            initialTree={liveTree}
            branches={branches}
            gallery={config.gallery}
            surname={family.surname}
            forceFitKey={fitTreeKey}
            onTreeChanged={(nextTree) => setLiveTree(nextTree)}
          />
        ) : (
          <FamilyTreeExplorer
            tree={liveTree}
            surname={family.surname}
            activeBranchFilter={canvasBranchFilter}
            onBranchFilterChange={setCanvasBranchFilter}
            onPersonClick={(id) => setSelectedPersonId(id)}
          />
        )}
      </section>

      {/* Secondary Reunion Strip */}
      <section className="mb-space-lg">
        <div className="relative overflow-hidden rounded-2xl bg-primary text-on-primary shadow-md">
          {reunion.coverPhoto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={reunion.coverPhoto}
              alt="Clan Reunion"
              className="absolute inset-0 h-full w-full object-cover opacity-25"
            />
          )}
          <div className="relative z-10 p-space-lg lg:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href="/edit/reunion"
                className="inline-flex items-center gap-1.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant px-3 py-1 text-[11px] font-bold uppercase tracking-wider"
              >
                <span className="material-symbols-outlined text-[14px]">
                  event
                </span>
                {reunion.status === "confirmed"
                  ? "Reunion Confirmed"
                  : `Reunion · ${reunion.editionLabel} (TBA)`}
                <span className="material-symbols-outlined text-[13px]">
                  edit
                </span>
              </Link>

              <Link
                href="/reunion"
                className="inline-flex items-center gap-1 text-label-md font-label-md text-secondary-fixed hover:underline"
              >
                View full reunion plans
                <span className="material-symbols-outlined text-[16px]">
                  chevron_right
                </span>
              </Link>
            </div>

            <div className="mt-4 grid gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-5">
                <h2 className="font-headline-md text-headline-md text-on-primary">
                  {reunion.theme ||
                    `${formatFamilyName(family.surname)} Gathering`}
                </h2>
                <Link
                  href="/edit/reunion"
                  className="mt-1.5 block font-body-sm text-body-sm text-primary-fixed hover:text-white leading-relaxed"
                >
                  {reunion.announcement}
                </Link>
              </div>

              <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {reunion.headlines.map((card) => (
                  <Link
                    key={card.key}
                    href="/edit/reunion"
                    className="rounded-xl bg-black/30 backdrop-blur-xs border border-white/15 p-3 hover:border-secondary-fixed transition"
                  >
                    <span className="block font-label-sm text-label-sm uppercase text-secondary-fixed">
                      {card.label}
                    </span>
                    <span className="mt-0.5 block font-headline-sm text-[15px] text-white">
                      {card.value}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PWA & Option A Live Sync Guarantee Badge */}
      <section className="mb-space-lg">
        <div className="bg-surface-container-low rounded-xl p-3.5 flex items-center justify-between shadow-xs border border-surface-variant/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-primary flex-shrink-0">
              <span className="material-symbols-outlined text-[17px]">
                verified
              </span>
            </div>
            <span className="font-body-sm text-body-sm text-bark-muted truncate">
              Installable PWA · Tap any relative to view their profile, spouse,
              children, socials &amp; notes
            </span>
          </div>
          <Link
            href="/edit"
            aria-label="Open All Option A Editors & Wipe Demo Data"
            title="Open Option A Editor Index & Wipe Demo Data"
            className="flex-shrink-0 ml-2 px-3 py-1 rounded-full bg-surface-container text-primary font-label-sm text-label-sm uppercase hover:bg-surface-container-high active:scale-95 transition"
          >
            All Editors / Wipe Demo
          </Link>
        </div>
      </section>

      {/* Mobile & Tablet Sticky Quick Action Dock */}
      <div className="lg:hidden sticky bottom-16 z-30 -mx-margin px-margin pb-3 pt-2 bg-gradient-to-t from-background via-background/95 to-transparent">
        <div className="flex items-center gap-space-sm max-w-xl mx-auto">
          <button
            type="button"
            onClick={() => {
              setSmartModalPersonId(null);
              setSmartDefaultParentUnionId(null);
              setSmartModalOpen(true);
            }}
            className="flex-1 h-12 rounded-full bg-primary text-on-primary font-label-lg text-label-lg flex items-center justify-center gap-2 shadow-md hover:bg-primary-container active:scale-[0.98] transition-all"
          >
            <span className="material-symbols-outlined text-[20px]">
              person_add
            </span>
            <span>+ Add Relative</span>
          </button>
          <Link
            href="/register"
            className="h-12 px-space-md rounded-full bg-surface-container-lowest border border-outline-variant text-primary shadow-md font-label-lg text-label-lg flex items-center justify-center gap-1.5 hover:bg-surface-container-low active:scale-[0.98] transition-all"
          >
            <span className="material-symbols-outlined text-[20px] text-secondary">
              how_to_reg
            </span>
            <span className="hidden sm:inline">Register</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              userToggledCanvasRef.current = true;
              setCanvasStyle("botanical");
              setFitTreeKey((k) => k + 1);
              document
                .getElementById("canvas")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            title="View Full Tree (Fit to Screen)"
            className="h-12 px-3.5 rounded-full bg-secondary-fixed border border-secondary-container text-on-secondary-fixed-variant shadow-md font-label-md text-xs font-bold flex items-center justify-center gap-1 hover:bg-secondary-container active:scale-[0.98] transition-all"
          >
            <span className="material-symbols-outlined text-[18px]">
              fit_screen
            </span>
            <span>Full Tree</span>
          </button>
        </div>
      </div>

      {/* Rich Member Profile Modal / Drawer */}
      <PersonProfileModal
        personId={selectedPersonId}
        tree={liveTree}
        branches={branches}
        gallery={config.gallery}
        crossClanMatches={config.crossClanMatches}
        onClose={() => setSelectedPersonId(null)}
        onSelectPerson={(nextId) => setSelectedPersonId(nextId)}
        onTreeUpdated={(nextTree) => setLiveTree(nextTree)}
        onEditConnections={(id) => {
          setSelectedPersonId(null);
          setSmartModalPersonId(id);
          setSmartDefaultParentUnionId(null);
          setSmartModalOpen(true);
        }}
      />

      {/* Smart Add / Link Relative Modal */}
      <SmartRelativeModal
        open={smartModalOpen}
        onClose={() => setSmartModalOpen(false)}
        tree={liveTree}
        gallery={config.gallery}
        initialPersonId={smartModalPersonId}
        defaultParentUnionId={smartDefaultParentUnionId}
        onSaved={(nextTree, savedPerson) => {
          setLiveTree(nextTree);
          setLastSavedMember(savedPerson || null);
          setActiveGuideStep("member_saved");
          setTimeout(() => {
            document
              .getElementById("canvas")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        }}
      />
    </div>
  );
}
