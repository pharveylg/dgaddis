"use client";

import React, { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

declare global {
  interface Window {
    __crDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

export function PwaProvider() {
  const pathname = usePathname();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(true); // optimistic true until checked on client
  const [clientReady, setClientReady] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [dismissedInstall, setDismissedInstall] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [platformHint, setPlatformHint] = useState<"ios" | "android" | "desktop">("android");
  const [navLoading, setNavLoading] = useState(false);

  // Clear route navigation indicator whenever pathname updates
  useEffect(() => {
    setNavLoading(false);
  }, [pathname]);

  // Show subtle "Loading…" pill immediately when tapping internal app links on slower connections
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onDocClick = (e: MouseEvent) => {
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
        if (
          dest.pathname === window.location.pathname &&
          dest.search === window.location.search
        ) {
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
    setIsOffline(!navigator.onLine);
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Detect platform for manual install fallback (after uninstall cooldown or iOS Safari)
    const ua = navigator.userAgent || "";
    if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
      setPlatformHint("ios");
    } else if (/Android/i.test(ua)) {
      setPlatformHint("android");
    } else {
      setPlatformHint("desktop");
    }

    // Check standalone display mode
    const standaloneMq = window.matchMedia("(display-mode: standalone)");
    const checkStandalone = () => {
      const standalone =
        standaloneMq.matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
          true;
      setIsInstalled(standalone);
    };
    checkStandalone();
    standaloneMq.addEventListener?.("change", checkStandalone);

    // Pick up any early beforeinstallprompt captured in <head> before React hydration
    if (window.__crDeferredInstallPrompt) {
      setDeferredPrompt(window.__crDeferredInstallPrompt);
    }

    try {
      if (sessionStorage.getItem("cr_install_banner_dismissed") === "1") {
        setDismissedInstall(true);
      }
    } catch {
      // ignore storage errors
    }

    setClientReady(true);

    // Register service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore in restricted iframe contexts
      });
    }

    const syncEarlyPrompt = () => {
      if (window.__crDeferredInstallPrompt) {
        setDeferredPrompt(window.__crDeferredInstallPrompt);
      }
    };

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const evt = e as BeforeInstallPromptEvent;
      window.__crDeferredInstallPrompt = evt;
      setDeferredPrompt(evt);
      setIsInstalled(false);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      window.__crDeferredInstallPrompt = null;
      setShowGuideModal(false);
    };

    window.addEventListener("cr-install-prompt-ready", syncEarlyPrompt);
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      standaloneMq.removeEventListener?.("change", checkStandalone);
      window.removeEventListener("cr-install-prompt-ready", syncEarlyPrompt);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const triggerInstallFlow = useCallback(async () => {
    const promptEvt = deferredPrompt || window.__crDeferredInstallPrompt;
    if (promptEvt) {
      try {
        await promptEvt.prompt();
        const choice = await promptEvt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
          window.__crDeferredInstallPrompt = null;
        }
        return;
      } catch {
        // If prompt() was already consumed, fall through to guide modal
      }
    }
    setShowGuideModal(true);
  }, [deferredPrompt]);

  // Allow any button in the header/app to trigger the install flow via custom event
  useEffect(() => {
    const onOpenInstall = () => {
      setDismissedInstall(false);
      void triggerInstallFlow();
    };
    window.addEventListener("cr-open-install", onOpenInstall);
    return () => window.removeEventListener("cr-open-install", onOpenInstall);
  }, [triggerInstallFlow]);

  function dismissBanner() {
    setDismissedInstall(true);
    try {
      sessionStorage.setItem("cr_install_banner_dismissed", "1");
    } catch {
      // ignore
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

      {/* Always-reliable Install App Floating Banner whenever NOT installed (works even after uninstall cooldown or on iOS) */}
      {clientReady && !isInstalled && !dismissedInstall && (
        <div className="fixed bottom-20 lg:bottom-6 right-3 sm:right-4 left-3 sm:left-auto z-40 sm:max-w-xs rounded-2xl border border-secondary-container bg-surface-container-lowest p-3.5 shadow-xl flex items-center gap-3">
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
              onClick={() => void triggerInstallFlow()}
              className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-on-primary hover:bg-primary-container transition"
            >
              Install
            </button>
            <button
              type="button"
              aria-label="Dismiss install prompt"
              onClick={dismissBanner}
              className="p-1 text-bark-muted hover:text-on-surface"
            >
              <span className="material-symbols-outlined text-[16px]">
                close
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Fallback Manual Install Sheet when browser suppresses automatic prompt (e.g. right after uninstall or iOS Safari) */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-secondary-container bg-surface-container-lowest p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/icon-192.png?v=3"
                alt="ClanRoots"
                className="w-14 h-14 rounded-2xl shadow-md shrink-0 object-cover"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-headline-md text-lg font-bold text-primary">
                  Install ClanRoots
                </h3>
                <p className="text-xs italic text-bark-muted">
                  Connected by roots, united by history.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowGuideModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-bark-muted hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            {platformHint === "ios" ? (
              <div className="rounded-2xl bg-parchment-canvas border border-outline-variant/60 p-4 space-y-2.5 text-xs text-on-surface leading-relaxed">
                <p className="font-bold text-primary">
                  Add ClanRoots to your iPhone / iPad Home Screen:
                </p>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    Tap the <strong>Share</strong> icon{" "}
                    <span className="inline-block rounded bg-white px-1.5 py-0.5 font-semibold border border-outline-variant/60">
                      ↑
                    </span>{" "}
                    at the bottom or top of Safari.
                  </li>
                  <li>
                    Scroll down and tap{" "}
                    <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> in the top-right corner.
                  </li>
                </ol>
              </div>
            ) : platformHint === "android" ? (
              <div className="rounded-2xl bg-parchment-canvas border border-outline-variant/60 p-4 space-y-2.5 text-xs text-on-surface leading-relaxed">
                <p className="font-bold text-primary">
                  Re-install ClanRoots on your Home Screen:
                </p>
                <p className="text-[11px] text-bark-muted">
                  After uninstalling an app, Android browsers pause the automatic
                  1-tap popup for a short cooldown — but you can install it
                  immediately anytime from the browser menu:
                </p>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    Tap the browser menu{" "}
                    <span className="inline-block rounded bg-white px-1.5 py-0.5 font-bold border border-outline-variant/60">
                      ⋮
                    </span>{" "}
                    in the top-right corner of Chrome / Edge / Samsung Internet.
                  </li>
                  <li>
                    Tap <strong>Install app</strong> or{" "}
                    <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    Confirm <strong>Install</strong> to place the ClanRoots tree
                    icon on your Home Screen.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="rounded-2xl bg-parchment-canvas border border-outline-variant/60 p-4 space-y-2.5 text-xs text-on-surface leading-relaxed">
                <p className="font-bold text-primary">
                  Install ClanRoots on your device:
                </p>
                <p className="text-[11px] text-bark-muted">
                  After uninstalling a PWA, browsers briefly suppress the
                  automatic popup — you can re-install right away from the
                  address bar:
                </p>
                <ol className="list-decimal pl-4 space-y-1.5">
                  <li>
                    Click the <strong>Install ClanRoots</strong> icon (monitor
                    with down-arrow) on the right side of your browser’s address
                    bar, or open the browser{" "}
                    <strong>⋮ Menu → Cast, save, and share → Install page as app</strong>.
                  </li>
                  <li>
                    Click <strong>Install</strong> to confirm.
                  </li>
                </ol>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-full bg-primary px-5 py-2 text-xs font-bold text-on-primary hover:bg-primary-container transition"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
