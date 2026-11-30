"use client";

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ROUTE_TRANSITION_EVENT, type RouteTransitionDetail } from "@/lib/ui-events";
import { RouteLoading } from "./RouteLoading";

/**
 * Full-screen loading screen for heavy navigations.
 *
 * Next shows a route's `loading.tsx` only while that segment suspends, and every
 * clan's pages are the SAME route rewritten from /c/<slug>/..., so switching
 * clans, or opening the tree from another clan, often shows nothing at all
 * until the new page is ready — it just looks frozen. This overlay covers that.
 *
 * Two triggers:
 *   · a click on an internal link to a heavy page, or to a different clan
 *   · `startRouteTransition()`, for navigations started from code
 *
 * It waits a beat before appearing so quick navigations don't flash, and it
 * clears when the URL actually changes (with a failsafe so it can never stick).
 */

const SHOW_AFTER_MS = 180;
const FAILSAFE_MS = 20_000;

/** Pages that read a whole clan (or several) before they can render. */
const HEAVY_PAGES: Record<string, string> = {
  "/clan-map": "Opening the Clan Map…",
  "/clan-map/connections": "Finding connected clans…",
  "/tree": "Opening the family tree…",
  "/tree/fullscreen": "Opening the full chart…",
  "/gallery": "Opening the gallery…",
  "/family": "Opening the directory…",
};

const SUBTITLE = "Gathering lineage, branches and connections";

function splitClanPath(pathname: string): { clan: string; rest: string } {
  const m = pathname.match(/^\/c\/([^/]+)(\/.*)?$/);
  if (!m) return { clan: "demo", rest: pathname || "/" };
  return { clan: m[1].toLowerCase(), rest: m[2] || "/" };
}

const trimSlash = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);

export function RouteTransitionOverlay() {
  const pathname = usePathname();
  const [label, setLabel] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const failsafe = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (showTimer.current) clearTimeout(showTimer.current);
    if (failsafe.current) clearTimeout(failsafe.current);
    showTimer.current = null;
    failsafe.current = null;
    setLabel(null);
    setVisible(false);
  };

  // the route changed: whatever we were waiting for has arrived
  useEffect(() => {
    clear();
  }, [pathname]);

  useEffect(() => {
    const begin = (text: string) => {
      setLabel(text);
      if (showTimer.current) clearTimeout(showTimer.current);
      if (failsafe.current) clearTimeout(failsafe.current);
      showTimer.current = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
      failsafe.current = setTimeout(clear, FAILSAFE_MS);
    };

    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href") || "";
      if (!href || href.startsWith("#") || /^(mailto:|tel:)/.test(href)) return;

      let dest: URL;
      try {
        dest = new URL(href, window.location.origin);
      } catch {
        return;
      }
      if (dest.origin !== window.location.origin) return;
      if (dest.pathname.startsWith("/api/")) return; // downloads, not pages
      if (dest.pathname === window.location.pathname) return;

      const here = splitClanPath(window.location.pathname);
      const there = splitClanPath(dest.pathname);

      if (there.clan !== here.clan) {
        begin("Switching clan…");
        return;
      }
      const heavy = HEAVY_PAGES[trimSlash(there.rest)];
      if (heavy) begin(heavy);
    };

    const onRequest = (e: Event) => {
      const detail = (e as CustomEvent<RouteTransitionDetail>).detail;
      begin(detail?.label || "Loading…");
    };

    document.addEventListener("click", onClick);
    window.addEventListener(ROUTE_TRANSITION_EVENT, onRequest);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener(ROUTE_TRANSITION_EVENT, onRequest);
      if (showTimer.current) clearTimeout(showTimer.current);
      if (failsafe.current) clearTimeout(failsafe.current);
    };
  }, []);

  if (!visible || !label) return null;
  return <RouteLoading fullScreen title={label} subtitle={SUBTITLE} />;
}
