"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BRANCH_PALETTES,
  BranchConfig,
  BranchSlug,
  computeDynamicBranches,
  computeUnlinkedPeople,
  FamilyTreeConfig,
  formatPersonYears,
  getDisplayNickname,
  GalleryPhoto,
  isPersonDeceased,
  normalizeClanSurname,
  parseBirthYearNum,
  sortChildIdsByBirthYear,
  TreePerson,
  TreeUnion,
} from "@/lib/family";
import { Avatar, MourningRibbonSvg } from "./Avatar";
import { PersonProfileModal } from "./PersonProfileModal";
import { SmartRelativeModal } from "./SmartRelativeModal";
import { UnlinkedRelativesTray } from "./UnlinkedRelativesTray";

interface BotanicalTreeViewProps {
  initialTree: FamilyTreeConfig;
  branches: Record<BranchSlug, BranchConfig>;
  gallery: GalleryPhoto[];
  surname: string;
  forceFitKey?: number;
  /**
   * Explicit available height in px, measured by the caller from a height-CONSTRAINED
   * ancestor. When set, the auto-fit zoom also scales down vertically so the ENTIRE tree
   * is visible at once (used by the full-screen landscape view).
   *
   * This must NOT be read from the canvas wrapper itself: that element has no height
   * constraint, so its clientHeight is the tree's own rendered height (canvasHeight *
   * zoom) and feeding it back here makes the fit oscillate instead of converging.
   */
  fitToHeightPx?: number;
  onTreeChanged?: (nextTree: FamilyTreeConfig) => void;
}

interface LayoutNode {
  id: string;
  kind: "union" | "leaf";
  union?: TreeUnion;
  personA: TreePerson;
  personB?: TreePerson;
  depth: number;
  width: number;
  x: number; // center X
  y: number; // center Y of avatars
  children: LayoutNode[];
  branchColor: string;
}

const LEVEL_HEIGHT = 178;
const LEAF_WIDTH = 128;
const SINGLE_UNION_WIDTH = 136;
const COUPLE_UNION_WIDTH = 228;
const SIBLING_GAP = 22;

function getBranchStroke(branch: TreePerson["branch"]): string {
  switch (branch) {
    case "root":
      return "#6B4E35";
    case "daniel":
      return "#234F3E";
    case "miriam":
      return "#8A5A19";
    case "caleb":
      return "#5A4436";
    case "grace":
      return "#3A6356";
    default:
      return "#7A624B";
  }
}

export function BotanicalTreeView({
  initialTree,
  branches,
  gallery,
  surname,
  forceFitKey = 0,
  fitToHeightPx,
  onTreeChanged,
}: BotanicalTreeViewProps) {
  const [liveTree, setLiveTree] = useState<FamilyTreeConfig>(initialTree);
  useEffect(() => {
    setLiveTree(initialTree);
  }, [initialTree]);

  // Dynamic 1st Gen headPerson.id filter (or "all")
  const [branchHeadFilter, setBranchHeadFilter] = useState<string>("all");
  const [zoom, setZoom] = useState(1);
  const userAdjustedZoomRef = useRef(false);
  const canvasWrapRef = useRef<HTMLDivElement>(null);
  // Height of the controls/header block above the canvas, so the full-screen fit can
  // budget only the space the canvas can actually use.
  const headerRef = useRef<HTMLDivElement>(null);
  const [headerHeightPx, setHeaderHeightPx] = useState(0);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [smartModalPersonId, setSmartModalPersonId] = useState<string | null>(
    null
  );

  const dynamicBranches = useMemo(
    () => computeDynamicBranches(liveTree, branches),
    [liveTree, branches]
  );

  const unlinkedPeople = useMemo(
    () => computeUnlinkedPeople(liveTree),
    [liveTree]
  );

  function syncTree(nextTree: FamilyTreeConfig) {
    setLiveTree(nextTree);
    if (onTreeChanged) onTreeChanged(nextTree);
  }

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

  // Build hierarchical layout tree with exact X/Y coordinates for organic curved SVG branches
  const layout = useMemo(() => {
    if (!rootUnion) return null;

    const visitedUnions = new Set<string>();

    function buildUnionNode(union: TreeUnion, depth: number): LayoutNode | null {
      if (visitedUnions.has(union.id) || depth > 8) return null;
      visitedUnions.add(union.id);

      const personA = peopleById.get(union.personAId);
      if (!personA) return null;
      const personB = union.personBId
        ? peopleById.get(union.personBId)
        : undefined;

      const childNodes: LayoutNode[] = [];
      const sortedIds = sortChildIdsByBirthYear(union.childrenIds, peopleById);

      for (const cid of sortedIds) {
        const child = peopleById.get(cid);
        if (!child) continue;

        if (branchHeadFilter !== "all" && depth === 0) {
          if (child.id !== branchHeadFilter) continue;
        }

        const childUnions = [...(unionsByParent.get(cid) || [])]
          .filter((cu) => !visitedUnions.has(cu.id))
          .sort(
            (ua, ub) =>
              parseBirthYearNum(ua.marriedYear) -
              parseBirthYearNum(ub.marriedYear)
          );

        if (childUnions.length > 0) {
          for (const cu of childUnions) {
            const built = buildUnionNode(cu, depth + 1);
            if (built) childNodes.push(built);
          }
        } else {
          childNodes.push({
            id: `leaf-${child.id}`,
            kind: "leaf",
            personA: child,
            depth: depth + 1,
            width: LEAF_WIDTH,
            x: 0,
            y: 0,
            children: [],
            branchColor: getBranchStroke(child.branch),
          });
        }
      }

      const selfWidth = personB ? COUPLE_UNION_WIDTH : SINGLE_UNION_WIDTH;
      const childrenTotalWidth =
        childNodes.length > 0
          ? childNodes.reduce((acc, c) => acc + c.width, 0) +
            SIBLING_GAP * (childNodes.length - 1)
          : 0;

      return {
        id: union.id,
        kind: "union",
        union,
        personA,
        personB,
        depth,
        width: Math.max(selfWidth, childrenTotalWidth),
        x: 0,
        y: 0,
        children: childNodes,
        branchColor: getBranchStroke(personA.branch),
      };
    }

    const rootNode = buildUnionNode(rootUnion, 0);
    if (!rootNode) return null;

    let maxDepth = 0;
    function assignPositions(node: LayoutNode, leftX: number) {
      maxDepth = Math.max(maxDepth, node.depth);
      node.x = leftX + node.width / 2;
      node.y = 95 + node.depth * LEVEL_HEIGHT;

      if (node.children.length > 0) {
        const childrenSpan =
          node.children.reduce((acc, c) => acc + c.width, 0) +
          SIBLING_GAP * (node.children.length - 1);
        let cursor = node.x - childrenSpan / 2;
        for (const child of node.children) {
          assignPositions(child, cursor);
          cursor += child.width + SIBLING_GAP;
        }
      }
    }

    const horizontalPadding = 32;
    const canvasWidth = Math.max(
      340,
      rootNode.width + horizontalPadding * 2
    );
    assignPositions(rootNode, (canvasWidth - rootNode.width) / 2);
    const canvasHeight = 165 + (maxDepth + 1) * LEVEL_HEIGHT;

    const allNodes: LayoutNode[] = [];
    const edges: {
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      depth: number;
      color: string;
    }[] = [];

    function collect(node: LayoutNode) {
      allNodes.push(node);
      for (const child of node.children) {
        edges.push({
          id: `${node.id}->${child.id}`,
          x1: node.x,
          y1: node.y + 42,
          x2: child.x,
          y2: child.y - 40,
          depth: node.depth,
          color: child.branchColor,
        });
        collect(child);
      }
    }
    collect(rootNode);

    return {
      rootNode,
      allNodes,
      edges,
      canvasWidth,
      canvasHeight,
      maxDepth,
    };
  }, [rootUnion, peopleById, unionsByParent, branchHeadFilter]);

  const computeAutoFitZoom = (containerWidth?: number) => {
    if (!layout) return 1;
    let fit = 1;

    // In the full-screen view the controls header shares <main> with the canvas, so
    // the canvas only gets whatever the header leaves behind. Budget both axes from
    // that leftover space rather than from the raw viewport: subtracting the header
    // from a height-only budget made the tree shrink far more than needed, because
    // this tree is wide and short (it is width-limited, so height was never the
    // binding constraint, but the height figure still forced it down).
    const isFullscreenFit = typeof fitToHeightPx === "number";

    if (isFullscreenFit) {
      // Header is measured live; fall back to the viewport if it has not landed yet.
      const header = headerHeightPx;
      // The canvas wrapper is `py-4 px-3`, i.e. 16px top/bottom and 12px left/right.
      const availH = fitToHeightPx - header - 32;
      const availW =
        (containerWidth ?? canvasWrapRef.current?.clientWidth ?? window.innerWidth) - 24;
      if (availH > 0 && availW > 0) {
        fit = Math.min(availW / layout.canvasWidth, availH / layout.canvasHeight);
      }
    } else {
      const avail =
        (containerWidth ??
          canvasWrapRef.current?.clientWidth ??
          (typeof window !== "undefined" ? window.innerWidth - 32 : 1024)) - 20;
      if (avail > 0 && layout.canvasWidth > avail) {
        // Scale down smoothly so the entire clan tree fits inside any mobile screen width without horizontal scrolling!
        fit = avail / layout.canvasWidth;
      }
    }

    return Math.max(0.05, Math.min(1, Number(fit.toFixed(3))));
  };

  // Track the controls header height. In the full-screen view it sits inside the
  // same <main> as the canvas, so it has to be subtracted from the fit budget or
  // the canvas is scaled for space the header already occupies.
  useEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const measure = () => setHeaderHeightPx(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Screen-sensitive auto-fit: fit the botanical tree into the viewport on load, resize, or explicit "Fit to Screen" request
  useEffect(() => {
    if (!layout) return;
    if (forceFitKey > 0) {
      userAdjustedZoomRef.current = false;
      setBranchHeadFilter("all");
    }
    if (userAdjustedZoomRef.current) return;
    const applyFit = () => {
      if (userAdjustedZoomRef.current) return;
      setZoom(computeAutoFitZoom());
    };
    // Measure immediately and once more after layout frame so container clientWidth is exact
    applyFit();
    const raf = requestAnimationFrame(applyFit);
    window.addEventListener("resize", applyFit);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", applyFit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, forceFitKey, fitToHeightPx, headerHeightPx]);

  function renderCompactMemberMedallion(person: TreePerson, isRoot = false) {
    const nickname = getDisplayNickname(person);
    const deceased = isPersonDeceased(person);
    const years = formatPersonYears(person.born, person.died);
    const bYear = person.born.trim();

    return (
      <button
        key={person.id}
        type="button"
        onClick={() => setSelectedPersonId(person.id)}
        title={`${person.fullName}${deceased ? " (In Memoriam)" : ""} — Tap to view profile, spouse, children & notes`}
        className="group flex flex-col items-center focus:outline-none"
      >
        <div
          className={`relative rounded-full p-1 transition duration-200 group-hover:scale-105 group-hover:shadow-lg ${
            deceased
              ? "bg-gradient-to-b from-[#2b2521] via-[#4a3e35] to-[#1e1a18] ring-1 ring-[#D4AF37]/80 shadow-md"
              : isRoot
              ? "bg-gradient-to-b from-bronze-burnished via-secondary-container to-secondary shadow-md"
              : "bg-surface-container-lowest ring-2 ring-branch-connector group-hover:ring-bronze-burnished shadow-sm"
          }`}
        >
          <Avatar
            name={person.fullName}
            photoUrl={person.photoUrl}
            branch={person.branch}
            size={isRoot ? "lg" : "md"}
            deceased={deceased}
          />
          {/* Subtle leaf accent (living) or In Memoriam gold-trimmed top pin */}
          {deceased ? (
            <span
              title="In Memoriam"
              className="pointer-events-none absolute -top-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#1b1817] text-[#ffddae] ring-1 ring-[#D4AF37] shadow-xs"
            >
              <MourningRibbonSvg className="h-3 w-3" />
            </span>
          ) : (
            <span className="pointer-events-none absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-bronze-burnished shadow-xs opacity-90 group-hover:scale-110 transition">
              <span className="material-symbols-outlined text-[10px]">eco</span>
            </span>
          )}
        </div>

        {/* Nickname Pill */}
        <span
          className={`mt-1.5 max-w-[112px] truncate rounded-full border px-2.5 py-0.5 font-headline-sm text-[12px] font-bold shadow-xs transition ${
            deceased
              ? "bg-[#f4eee3] border-[#3d342e]/50 text-[#26201c] group-hover:border-[#D4AF37]"
              : "bg-surface-container-lowest/95 border-branch-connector/70 text-primary group-hover:border-secondary group-hover:bg-secondary-fixed/40"
          }`}
        >
          {nickname}
        </span>

        {/* Lifespan or Birth Year */}
        <span
          className={`mt-0.5 text-[10px] font-semibold leading-none ${
            deceased
              ? "text-[#4a3b31] font-bold"
              : bYear
              ? "text-bark-muted"
              : "italic text-secondary/80"
          }`}
        >
          {deceased ? years.text : bYear ? `b. ${bYear}` : "year TBA"}
        </span>
      </button>
    );
  }

  return (
    <div className="space-y-4 w-full min-w-0 max-w-full">
      {/* Controls Bar */}
      <div
        ref={headerRef}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-surface-variant bg-surface-container-lowest p-3.5 sm:p-4 shadow-sm min-w-0"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setBranchHeadFilter("all")}
            className={`rounded-full px-3.5 py-1.5 font-label-md text-label-md transition ${
              branchHeadFilter === "all"
                ? "bg-primary text-on-primary shadow-xs"
                : "bg-parchment-canvas text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            Full Clan Tree
          </button>
          {dynamicBranches.map((dyn) => {
            const active = branchHeadFilter === dyn.id;
            const pal = BRANCH_PALETTES[dyn.paletteSlug];
            return (
              <button
                key={dyn.id}
                type="button"
                onClick={() => setBranchHeadFilter(active ? "all" : dyn.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-label-md text-label-md transition ${
                  active
                    ? "bg-secondary text-on-secondary shadow-xs"
                    : "bg-parchment-canvas text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active ? "#ffddae" : pal.accentHex,
                  }}
                />
                {dyn.displayName} ({dyn.romanLabel})
              </button>
            );
          })}
        </div>

        {/* Zoom & Quick Links */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-full border border-outline-variant bg-parchment-subtle px-1.5 py-0.5">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => {
                userAdjustedZoomRef.current = true;
                setZoom((z) => Math.max(0.16, Number((z - 0.08).toFixed(2))));
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-primary hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[16px]">
                remove
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                userAdjustedZoomRef.current = false;
                setZoom(computeAutoFitZoom());
              }}
              title="Tap to auto-fit tree to screen width"
              className="px-2 text-xs font-bold text-bark-muted hover:text-primary"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => {
                userAdjustedZoomRef.current = true;
                setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))));
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-primary hover:bg-surface-container"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              userAdjustedZoomRef.current = false;
              setBranchHeadFilter("all");
              setTimeout(() => setZoom(computeAutoFitZoom()), 0);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-secondary-fixed/80 border border-secondary-container px-3 py-1.5 font-label-md text-label-md text-on-secondary-fixed-variant font-bold hover:bg-secondary-fixed transition"
          >
            <span className="material-symbols-outlined text-[15px]">
              fit_screen
            </span>
            Full Tree · Fit Screen
          </button>

          <Link
            href="/gallery"
            className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1.5 font-label-md text-label-md text-primary hover:bg-surface-container transition"
          >
            <span className="material-symbols-outlined text-[16px] text-secondary">
              photo_library
            </span>
            Photo Gallery
          </Link>

          <button
            type="button"
            onClick={() => {
              setSmartModalPersonId(null);
              setSmartModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition"
          >
            <span className="material-symbols-outlined text-[15px]">
              person_add
            </span>
            + Add Relative
          </button>
        </div>
      </div>

      {/* Illustrated Living Tree Canvas */}
      <div
        ref={canvasWrapRef}
        className="relative w-full max-w-full overflow-x-auto rounded-3xl border-2 border-branch-connector/80 bg-gradient-to-b from-[#F4F7F2] via-[#FBF9F4] to-[#EFE7D8] shadow-inner"
      >
        {/* Subtle Canopy Watermark Header */}
        <div className="pointer-events-none sticky left-0 top-0 flex items-center justify-between px-5 pt-4 text-xs text-bark-muted">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/80 backdrop-blur-xs px-3 py-1 font-label-sm uppercase tracking-wider text-primary shadow-xs">
            <span className="material-symbols-outlined text-[14px] text-secondary">
              park
            </span>
            {normalizeClanSurname(surname)} Botanical Lineage · Avatars,
            Nicknames &amp; Years
          </span>
          <span className="hidden sm:inline-block rounded-full bg-white/80 px-3 py-1 text-[11px]">
            Tap any medallion to open full profile &amp; edit pencil
          </span>
        </div>

        {layout ? (
          <div className="mx-auto flex justify-start sm:justify-center py-4 px-3">
            <div
              style={{
                width: `${Math.round(layout.canvasWidth * zoom)}px`,
                height: `${Math.round(layout.canvasHeight * zoom)}px`,
              }}
              className="relative transition-all"
            >
              <div
                style={{
                  width: `${layout.canvasWidth}px`,
                  height: `${layout.canvasHeight}px`,
                  transform: `scale(${zoom})`,
                  transformOrigin: "top left",
                }}
                className="relative"
              >
                {/* SVG Organic Trunk, Roots & Curved Boughs */}
                <svg
                  width={layout.canvasWidth}
                  height={layout.canvasHeight}
                  viewBox={`0 0 ${layout.canvasWidth} ${layout.canvasHeight}`}
                  className="pointer-events-none absolute inset-0"
                >
                  <defs>
                    <linearGradient
                      id="trunkGrad"
                      x1="0%"
                      y1="0%"
                      x2="0%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#5C4028" />
                      <stop offset="100%" stopColor="#8B6B4D" />
                    </linearGradient>
                    <radialGradient id="canopyGlow" cx="50%" cy="40%" r="55%">
                      <stop
                        offset="0%"
                        stopColor="#C5EBDC"
                        stopOpacity="0.48"
                      />
                      <stop
                        offset="65%"
                        stopColor="#F4EFE6"
                        stopOpacity="0.18"
                      />
                      <stop offset="100%" stopColor="#FCF9F5" stopOpacity="0" />
                    </radialGradient>
                  </defs>

                  {/* Soft Botanical Canopy Aura */}
                  <ellipse
                    cx={layout.canvasWidth / 2}
                    cy={layout.canvasHeight * 0.54}
                    rx={layout.canvasWidth * 0.46}
                    ry={layout.canvasHeight * 0.42}
                    fill="url(#canopyGlow)"
                  />

                  {/* Decorative Ancestral Trunk & Roots Anchoring the Progenitors at Top */}
                  <path
                    d={`M ${layout.rootNode.x - 36} 16 Q ${
                      layout.rootNode.x - 12
                    } 38 ${layout.rootNode.x - 8} ${layout.rootNode.y - 30} L ${
                      layout.rootNode.x + 8
                    } ${layout.rootNode.y - 30} Q ${
                      layout.rootNode.x + 12
                    } 38 ${layout.rootNode.x + 36} 16 Z`}
                    fill="url(#trunkGrad)"
                    opacity={0.32}
                  />
                  {/* Decorative Root Tendrils at Top Crest */}
                  <path
                    d={`M ${layout.rootNode.x} ${layout.rootNode.y - 34} C ${
                      layout.rootNode.x - 28
                    } 24, ${layout.rootNode.x - 56} 18, ${
                      layout.rootNode.x - 78
                    } 10`}
                    fill="none"
                    stroke="#7A5B3E"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity={0.45}
                  />
                  <path
                    d={`M ${layout.rootNode.x} ${layout.rootNode.y - 34} C ${
                      layout.rootNode.x + 28
                    } 24, ${layout.rootNode.x + 56} 18, ${
                      layout.rootNode.x + 78
                    } 10`}
                    fill="none"
                    stroke="#7A5B3E"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    opacity={0.45}
                  />

                  {/* Organic Curved Tree Branches Connecting Every Generation */}
                  {layout.edges.map((edge) => {
                    const midY = (edge.y1 + edge.y2) / 2;
                    const strokeW = Math.max(2, 6.5 - edge.depth * 1.4);
                    const leafX = (edge.x1 + edge.x2) / 2;
                    const leafY = midY;

                    return (
                      <g key={edge.id}>
                        <path
                          d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
                          fill="none"
                          stroke={edge.color}
                          strokeWidth={strokeW}
                          strokeLinecap="round"
                          opacity={0.78}
                        />
                        {/* Subtle botanical bud/leaf along bough */}
                        <ellipse
                          cx={leafX}
                          cy={leafY}
                          rx={5}
                          ry={2.6}
                          transform={`rotate(${
                            edge.x2 >= edge.x1 ? 24 : -24
                          } ${leafX} ${leafY})`}
                          fill="#2B5B44"
                          opacity={0.45}
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Positioned Avatar + Nickname + Birth/Marriage Year Medallions */}
                {layout.allNodes.map((node) => {
                  const isRoot = node.depth === 0;
                  const marriedYear = node.union?.marriedYear?.trim() || "";

                  return (
                    <div
                      key={node.id}
                      style={{
                        left: `${node.x}px`,
                        top: `${node.y}px`,
                        transform: "translate(-50%, -42%)",
                      }}
                      className="absolute flex flex-col items-center"
                    >
                      {isRoot && (
                        <span className="mb-1 rounded-full bg-secondary text-on-secondary px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-widest shadow-xs">
                          Root · Progenitors
                        </span>
                      )}

                      <div className="flex items-center gap-1.5">
                        {renderCompactMemberMedallion(node.personA, isRoot)}

                        {node.personB && (
                          <>
                            {marriedYear ? (
                              <Link
                                href={`/edit/tree?union=${encodeURIComponent(
                                  node.union!.id
                                )}`}
                                title={`Married ${marriedYear} — click to edit union`}
                                className="-mt-5 rounded-full border border-secondary-container bg-secondary-fixed px-2 py-0.5 text-[10px] font-bold text-on-secondary-fixed-variant shadow-xs hover:bg-secondary-container transition"
                              >
                                m. {marriedYear}
                              </Link>
                            ) : (
                              <Link
                                href={`/edit/tree?union=${encodeURIComponent(
                                  node.union!.id
                                )}`}
                                title="Partners — click to edit union"
                                className="-mt-5 rounded-full border border-dashed border-branch-connector bg-white/90 px-1.5 py-0.5 font-serif italic text-[10px] text-bark-muted hover:border-secondary transition"
                              >
                                ♥
                              </Link>
                            )}

                            {renderCompactMemberMedallion(node.personB, isRoot)}
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-sm text-bark-muted">
            No Progenitor root union configured yet.
          </div>
        )}
      </div>

      {/* Unlinked Relatives Tray (Awaiting Connection) */}
      <UnlinkedRelativesTray
        unlinkedPeople={unlinkedPeople}
        onInspectPerson={(id) => setSelectedPersonId(id)}
        onLinkPerson={(id) => {
          setSmartModalPersonId(id);
          setSmartModalOpen(true);
        }}
        onAddNewPerson={() => {
          setSmartModalPersonId(null);
          setSmartModalOpen(true);
        }}
      />

      {/* Member Profile Modal (with Gallery Avatar Picker + Edit Pencil + Link Family) */}
      <PersonProfileModal
        personId={selectedPersonId}
        tree={liveTree}
        branches={branches}
        gallery={gallery}
        onClose={() => setSelectedPersonId(null)}
        onSelectPerson={(id) => setSelectedPersonId(id)}
        onTreeUpdated={(nextTree) => syncTree(nextTree)}
        onEditConnections={(id) => {
          setSelectedPersonId(null);
          setSmartModalPersonId(id);
          setSmartModalOpen(true);
        }}
      />

      {/* Smart Add / Link Relative Modal */}
      <SmartRelativeModal
        open={smartModalOpen}
        onClose={() => setSmartModalOpen(false)}
        tree={liveTree}
        gallery={gallery}
        initialPersonId={smartModalPersonId}
        onSaved={(nextTree) => syncTree(nextTree)}
      />
    </div>
  );
}
