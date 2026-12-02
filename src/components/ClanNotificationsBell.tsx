"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useClanHref } from "@/lib/use-clan-href";

/**
 * ── the bell ────────────────────────────────────────────────────────────────
 *
 * A clan learns it has a connection request the moment one exists, rather than
 * having to go looking on a settings page. Two things it deliberately is NOT:
 *
 *   · it is not a message stream. There is one kind of event — "another clan
 *     has proposed a connection and it is waiting on your answer" — so the
 *     badge is that count and nothing else;
 *   · it is not a leak. The endpoint returns counts, never names, so a clan
 *     that has not published cannot be discovered through it.
 */

interface Counts {
  pending: number;
  sent: number;
  confirmed: number;
}

export function ClanNotificationsBell({ className = "" }: { className?: string }) {
  const href = useClanHref();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/clan-map/notifications", { cache: "no-store" });
      const data = await res.json();
      if (data?.ok) {
        setCounts({
          pending: Number(data.pending) || 0,
          sent: Number(data.sent) || 0,
          confirmed: Number(data.confirmed) || 0,
        });
      }
    } catch {
      /* a bell that cannot reach the server simply does not ring */
    }
  }, []);

  useEffect(() => {
    load();
    // a slow poll: this is a family site, not a chat app
    const id = window.setInterval(load, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  // leaving a page (e.g. back from the settings screen) refreshes the badge
  useEffect(() => {
    load();
  }, [pathname, load]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pending = counts?.pending ?? 0;
  const hasNews = pending > 0;

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={
          hasNews
            ? `${pending} connection ${pending === 1 ? "request" : "requests"} waiting`
            : "Clan notifications"
        }
        aria-expanded={open}
        title={
          hasNews
            ? `${pending} connection ${pending === 1 ? "request" : "requests"} waiting`
            : "Clan notifications"
        }
        className={`relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-all active:scale-95 ${
          hasNews
            ? "text-primary bg-primary-fixed/70 hover:bg-primary-fixed"
            : "text-on-surface-variant hover:text-primary hover:bg-surface-container"
        }`}
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[19px] sm:text-[20px]">
          {hasNews ? "notifications_active" : "notifications"}
        </span>
        {hasNews && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-on-primary text-[9px] font-bold flex items-center justify-center ring-2 ring-surface-container-lowest">
            {pending > 9 ? "9+" : pending}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-[290px] rounded-xl border border-outline-variant bg-surface-container-lowest shadow-lg overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-outline-variant">
            <p className="text-[11px] font-bold uppercase tracking-wider text-bark-muted">
              Clan notifications
            </p>
          </div>

          {counts === null ? (
            <p className="px-3.5 py-4 text-[12px] text-bark-muted">Checking…</p>
          ) : hasNews ? (
            <div className="px-3.5 py-3">
              <p className="text-[13px] font-semibold text-primary">
                {pending} connection {pending === 1 ? "request" : "requests"} waiting for you
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-bark-muted">
                {pending === 1 ? "Another clan has" : "Other clans have"} spotted a possible link
                with your family. Nothing appears on the Clan Map until you confirm it.
              </p>
              <Link
                href={href("/edit/clan-map")}
                onClick={() => setOpen(false)}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-[11.5px] font-bold text-on-primary"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[14px]">handshake</span>
                Review {pending === 1 ? "it" : "them"}
              </Link>
            </div>
          ) : (
            <div className="px-3.5 py-3">
              <p className="text-[12.5px] font-semibold text-primary">Nothing waiting on you</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-bark-muted">
                You will be told here as soon as another clan proposes a connection.
              </p>
            </div>
          )}

          {((counts?.sent ?? 0) > 0 || (counts?.confirmed ?? 0) > 0) && (
            <div className="px-3.5 py-2.5 border-t border-outline-variant space-y-1">
              {(counts?.sent ?? 0) > 0 && (
                <p className="text-[11.5px] text-bark-muted">
                  <strong className="text-primary">{counts?.sent}</strong>{" "}
                  {(counts?.sent ?? 0) === 1 ? "request" : "requests"} you sent, waiting on the
                  other clan.
                </p>
              )}
              {(counts?.confirmed ?? 0) > 0 && (
                <p className="text-[11.5px] text-bark-muted">
                  <strong className="text-primary">{counts?.confirmed}</strong>{" "}
                  {(counts?.confirmed ?? 0) === 1 ? "connection" : "connections"} confirmed and on
                  the map.
                </p>
              )}
            </div>
          )}

          <div className="border-t border-outline-variant bg-surface-container-low">
            {/* exploring vs deciding: its own row, because three links in a
                290px panel wrapped "See the connections" onto two lines */}
            <Link
              href={href("/clan-map/connections")}
              onClick={() => setOpen(false)}
              className="flex items-center justify-between px-3.5 py-2.5 text-[11.5px] font-bold text-primary hover:bg-surface-container transition"
            >
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  diversity_2
                </span>
                See the connections
              </span>
              <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-bark-muted">
                chevron_right
              </span>
            </Link>
            <div className="flex items-center justify-between border-t border-outline-variant/70 px-3.5 py-2">
              <Link
                href={href("/clan-map")}
                onClick={() => setOpen(false)}
                className="text-[11px] font-semibold text-secondary hover:underline"
              >
                Open the Clan Map
              </Link>
              <Link
                href={href("/edit/clan-map")}
                onClick={() => setOpen(false)}
                className="text-[11px] font-semibold text-bark-muted hover:text-primary"
              >
                Settings
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
