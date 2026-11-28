"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function PwaProvider() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [dismissedInstall, setDismissedInstall] = useState(false);
  const [navLoading, setNavLoading] = useState(false);

  // Clear route navigation indicator whenever pathname updates
  useEffect(() => {
    setNavLoading(false);
  }, [pathname]);

  // Show subtle "Loading…" pill immediately when tapping internal app links on slower connections
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onDocClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href") || "";
      if (
        !href ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:") ||
        anchor.target === "_blank"
      ) {
        return;
      }
      try {
        const dest = new URL(href, window.location.origin);
        if (dest.origin !== window.location.origin) return;
        if (dest.pathname === window.location.pathname && dest.search === window.location.search) {
          return;
        }
        setNavLoading(true);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => setNavLoading(false), 4000);
      } catch {
        // ignore invalid href
      }
    };
    document.addEventListener("click", onDocClick);
    return () => {
      document.removeEventListener("click", onDocClick);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    // Track online/offline state
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Check standalone display mode
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsInstalled(standalone);

    // Register service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore in restricted iframe contexts
      });
    }

    // Listen for PWA install prompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  async function handleInstallClick() {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  }

  return (
    <>
      {/* Instant Tap-to-Navigate Loading Pill */}
      {navLoading && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-[4.5rem] left-1/2 -translate-x-1/2 z-[75] inline-flex items-center gap-2 rounded-full bg-primary text-on-primary px-4 py-1.5 text-xs font-bold shadow-lg border border-secondary-container/60 pointer-events-none"
        >
          <span className="h-2 w-2 rounded-full bg-bronze-burnished animate-ping" />
          Loading…
        </div>
      )}

      {/* Offline Banner */}
      {isOffline && (
        <div className="fixed top-16 inset-x-0 z-50 bg-secondary text-on-secondary px-4 py-1.5 text-center text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5">
          <span className="material-symbols-outlined text-[15px]">
            cloud_off
          </span>
          Viewing cached ClanRoots lineage offline — reconnect to save edits or
          register households.
        </div>
      )}

      {/* Subtle Install App Floating Banner (when browser offers PWA install) */}
      {deferredPrompt && !isInstalled && !dismissedInstall && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-40 max-w-xs rounded-2xl border border-secondary-container bg-surface-container-lowest p-3.5 shadow-xl flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png?v=3"
            alt="ClanRoots"
            className="w-10 h-10 rounded-xl shadow-xs shrink-0 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="font-title-md text-xs font-bold text-primary">
              Install ClanRoots App
            </p>
            <p className="text-[11px] text-bark-muted leading-tight">
              Connected by roots, united by history.
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleInstallClick}
              className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-on-primary hover:bg-primary-container transition"
            >
              Install
            </button>
            <button
              type="button"
              aria-label="Dismiss install prompt"
              onClick={() => setDismissedInstall(true)}
              className="p-1 text-bark-muted hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[16px]">
                close
              </span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
