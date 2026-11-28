"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BranchConfig,
  BranchSlug,
  FamilyTreeConfig,
  GalleryPhoto,
  normalizeClanSurname,
} from "@/lib/family";
import { BotanicalTreeView } from "./BotanicalTreeView";
import { RadialTreeChart } from "./RadialTreeChart";

interface FullscreenTreeClientProps {
  initialTree: FamilyTreeConfig;
  branches: Record<BranchSlug, BranchConfig>;
  gallery?: GalleryPhoto[];
  surname: string;
}

const EMPTY_GALLERY: GalleryPhoto[] = [];

/**
 * Edge-only wrapper for the Screen Orientation API, which TypeScript's lib.dom
 * types only partially describe (`lock` is missing on some targets).
 */
function getOrientation(): ScreenOrientation | undefined {
  if (typeof window === "undefined") return undefined;
  return (screen as unknown as { orientation?: ScreenOrientation }).orientation;
}

function canLockOrientation(): boolean {
  const o = getOrientation() as
    | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
    | undefined;
  return typeof o?.lock === "function";
}

/**
 * Full-screen, landscape-forced view of the entire family tree.
 *
 * Landscape is enforced two ways, because the reliable one is not universal:
 *  1. Native fullscreen + `screen.orientation.lock("landscape")` — real rotation,
 *     supported on Android Chrome / installed PWAs.
 *  2. CSS fallback: when the lock is unavailable or refused (iOS Safari, desktop)
 *     and the device is physically portrait, the whole shell is rotated 90deg via
 *     `.fs-tree-shell--rotated` so the tree is still presented in landscape.
 */
export function FullscreenTreeClient({
  initialTree,
  branches,
  gallery = EMPTY_GALLERY,
  surname,
}: FullscreenTreeClientProps) {
  const router = useRouter();
  const shellRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  const [liveTree, setLiveTree] = useState<FamilyTreeConfig>(initialTree);
  // Available height for the tree, measured from the height-constrained <main>.
  // Must not be read from the canvas wrapper, whose height tracks the zoom.
  const [availHeightPx, setAvailHeightPx] = useState(0);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [orientationLocked, setOrientationLocked] = useState(false);
  const [statusNote, setStatusNote] = useState<string>("");
  const [fitKey, setFitKey] = useState(1);
  // Which presentation fills the full-screen area. The radial ring view suits a
  // wide, short landscape area far better than the top-down tree, which had to
  // shrink to ~15% to fit vertically. Both stay available.
  const [viewMode, setViewMode] = useState<"radial" | "tree">("radial");
  // Which 1st-Gen branch is isolated in the ring view (null = whole clan).
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);

  useEffect(() => {
    setLiveTree(initialTree);
  }, [initialTree]);

  // Track the physical device orientation so the CSS fallback only kicks in when needed.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(orientation: portrait)");
    const sync = () => setIsPortrait(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Track native fullscreen so we can mirror the browser's own exit (Esc / system gesture).
  useEffect(() => {
    const sync = () => {
      const active = Boolean(
        document.fullscreenElement ||
          (document as unknown as { webkitFullscreenElement?: Element })
            .webkitFullscreenElement
      );
      setIsNativeFullscreen(active);
      if (!active) setOrientationLocked(false);
    };
    sync();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  /**
   * Enter real fullscreen and ask the OS to rotate to landscape.
   * Must be called from a user gesture on most browsers.
   */
  const enterFullscreen = useCallback(async () => {
    const el = shellRef.current;
    setStatusNote("");

    // 1. Native fullscreen (hides browser chrome, gives us the whole display)
    if (el && !document.fullscreenElement) {
      try {
        const request =
          el.requestFullscreen ||
          (el as unknown as { webkitRequestFullscreen?: () => Promise<void> })
            .webkitRequestFullscreen;
        if (request) await request.call(el);
      } catch {
        setStatusNote(
          "Full screen was blocked by the browser — showing landscape view instead."
        );
      }
    }

    // 2. Ask for a landscape lock now that we are (hopefully) fullscreen.
    //    NOTE: a resolved lock() promise is NOT proof of rotation — outside a real
    //    user-gesture fullscreen, Chromium resolves the promise yet leaves the
    //    viewport in portrait. So confirm against the reported orientation type
    //    instead of trusting the promise.
    const orientation = getOrientation() as
      | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
      | undefined;
    let lockThrew = false;
    if (orientation?.lock) {
      try {
        await orientation.lock("landscape");
      } catch {
        lockThrew = true;
      }
    }

    // Give the browser a frame to actually rotate, then read the real result.
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    const nowLandscape = /^landscape/.test(getOrientation()?.type || "");
    setOrientationLocked(nowLandscape);

    if (!nowLandscape) {
      setStatusNote(
        lockThrew || !canLockOrientation()
          ? "This browser can't lock rotation — the tree is shown sideways. Turn your device to read it."
          : "Rotation isn't locked yet — the tree is shown sideways. Turn your device to read it."
      );
    } else {
      setStatusNote("");
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    try {
      (getOrientation() as ScreenOrientation & { unlock?: () => void })?.unlock?.();
    } catch {
      /* ignore */
    }
    setOrientationLocked(false);
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* ignore */
      }
    }
    router.push("/tree");
  }, [router]);

  // Measure the constrained <main> so the tree can be scaled to fit both axes.
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;
    const measure = () => setAvailHeightPx(el.clientHeight);
    measure();
    // The rotated shell swaps dimensions after layout, so re-measure on the next frame too.
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [isPortrait, isNativeFullscreen, orientationLocked]);

  // Re-fit the tree whenever the viewport shape changes (rotation, fullscreen toggle).
  useEffect(() => {
    setFitKey((k) => k + 1);
  }, [isPortrait, isNativeFullscreen, orientationLocked, availHeightPx]);

  // Attempt the native lock on mount; it usually needs a gesture, so failures are expected
  // and simply leave the CSS fallback in place.
  useEffect(() => {
    void enterFullscreen();
  }, [enterFullscreen]);

  // Drive this purely off the observed viewport. If a native lock truly rotated the
  // device, `isPortrait` flips to false on its own via the matchMedia listener, so no
  // extra term is needed here — and adding one is what let a no-op lock() suppress
  // the fallback and leave the tree stuck in portrait.
  const useCssRotation = isPortrait;

  return (
    <div
      ref={shellRef}
      className={`fs-tree-shell${useCssRotation ? " fs-tree-shell--rotated" : ""}`}
    >
      {/* Compact landscape toolbar */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-branch-connector/70 bg-[#00251c] px-3 py-2 text-white">
        <div className="min-w-0">
          <p className="truncate font-serif text-sm font-bold text-[#ffddae]">
            {normalizeClanSurname(surname) || "Family"} · Full Clan Tree
          </p>
          <p className="truncate text-[10px] text-[#a9cfc0]">
            Landscape view · pinch or use the zoom controls to explore
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!isNativeFullscreen && (
            <button
              type="button"
              onClick={() => void enterFullscreen()}
              className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/20"
            >
              <span className="material-symbols-outlined text-[15px]">
                fullscreen
              </span>
              Go Full Screen
            </button>
          )}
          <div className="inline-flex items-center rounded-full border border-white/25 bg-white/10 p-0.5">
            {(["radial", "tree"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                  viewMode === mode
                    ? "bg-[#ffddae] text-[#00251c]"
                    : "text-white/80 hover:text-white"
                }`}
              >
                <span className="material-symbols-outlined text-[14px]">
                  {mode === "radial" ? "donut_large" : "account_tree"}
                </span>
                {mode === "radial" ? "Rings" : "Tree"}
              </button>
            ))}
          </div>

          <Link
            href="/tree"
            onClick={() => {
              void exitFullscreen();
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#D4AF37] px-3 py-1.5 text-[11px] font-bold text-[#00251c] transition hover:bg-[#e3c463]"
          >
            <span className="material-symbols-outlined text-[15px]">close</span>
            Exit
          </Link>
        </div>
      </header>

      {statusNote ? (
        <p className="shrink-0 bg-[#D4AF37]/20 px-3 py-1 text-[10px] font-semibold text-[#ffddae]">
          {statusNote}
        </p>
      ) : null}

      {/* Fills every remaining pixel. The radial ring view is the default here
          because a wide-but-short landscape area suits concentric rings; the
          top-down tree remains one tap away. */}
      <main
        ref={mainRef}
        className={
          viewMode === "radial"
            ? "min-h-0 flex-1 overflow-hidden p-1"
            : "min-h-0 flex-1 overflow-auto"
        }
      >
        {viewMode === "radial" ? (
          <RadialTreeChart
            tree={liveTree}
            activeBranchId={activeBranchId}
            onSelectBranch={setActiveBranchId}
          />
        ) : (
          <BotanicalTreeView
            initialTree={liveTree}
            branches={branches}
            gallery={gallery}
            surname={surname}
            forceFitKey={fitKey}
            fitToHeightPx={availHeightPx || undefined}
            onTreeChanged={(nextTree) => setLiveTree(nextTree)}
          />
        )}
      </main>
    </div>
  );
}
