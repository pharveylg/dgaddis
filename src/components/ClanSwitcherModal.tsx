"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClanMetaInfo,
  CrossClanBridgeMatch,
  formatClanName,
  normalizeClanSlug,
} from "@/lib/family";
import { useFamilyPasscode } from "./PasscodeProvider";
import { useClanHref } from "@/lib/use-clan-href";
import { clanHref } from "@/lib/clan-routing";
import { startRouteTransition } from "@/lib/ui-events";

export type ClanModalTab = "switch" | "bridges" | "create" | "settings";

interface ClanSwitcherModalProps {
  open: boolean;
  initialTab?: ClanModalTab;
  onClose: () => void;
  activeClan?: ClanMetaInfo;
  crossClanMatches?: CrossClanBridgeMatch[];
  surname: string;
}

interface RecentClanItem {
  slug: string;
  name: string;
  siteTitle?: string;
}

/** A clan that chose to appear on the public Clan Map. */
interface PublishedClanItem {
  slug: string;
  name: string;
  place: string;
  memberCount: number;
}

const RECENT_CLANS_STORAGE_KEY = "clanroots_recent_clans_v1";
const EMPTY_CLAN_MATCHES: CrossClanBridgeMatch[] = [];

export function ClanSwitcherModal({
  open,
  initialTab = "switch",
  onClose,
  activeClan,
  crossClanMatches = EMPTY_CLAN_MATCHES,
  surname,
}: ClanSwitcherModalProps) {
  const href = useClanHref();
  const router = useRouter();
  const { refreshPasscodeStatus } = useFamilyPasscode();
  const backdropPressedRef = useRef(false);

  const [tab, setTab] = useState<ClanModalTab>(initialTab);
  const [recentClans, setRecentClans] = useState<RecentClanItem[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [publishedClans, setPublishedClans] = useState<PublishedClanItem[]>([]);
  const [publishedLoading, setPublishedLoading] = useState(false);

  // Switch / Lookup tab state
  const [lookupInput, setLookupInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResults, setLookupResults] = useState<ClanMetaInfo[]>([]);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [switchingSlug, setSwitchingSlug] = useState<string | null>(null);

  // Create Clan tab state
  const [newSurname, setNewSurname] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const [newOrigin, setNewOrigin] = useState("");
  const [newOwnerEmail, setNewOwnerEmail] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [patriarchFirst, setPatriarchFirst] = useState("");
  const [patriarchMiddle, setPatriarchMiddle] = useState("");
  const [patriarchLast, setPatriarchLast] = useState("");
  const [patriarchBorn, setPatriarchBorn] = useState("");
  const [matriarchFirst, setMatriarchFirst] = useState("");
  const [matriarchMiddle, setMatriarchMiddle] = useState("");
  const [matriarchLast, setMatriarchLast] = useState("");
  const [matriarchBorn, setMatriarchBorn] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Passcode Settings tab state
  const [settingsEmail, setSettingsEmail] = useState("");
  const [currentPasscode, setCurrentPasscode] = useState("");
  const [updatedPasscode, setUpdatedPasscode] = useState("");
  const [updatingPasscode, setUpdatingPasscode] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const currentSlug = activeClan?.slug || "default";
  const currentName = activeClan?.name || surname || "Primary";

  // Group the member-to-member links by the clan on the other side, so the
  // Bridges tab can show WHO connects the two clans, not just that they touch.
  const uniqueBridgeClans = useMemo(() => {
    const map = new Map<
      string,
      {
        slug: string;
        name: string;
        reasons: string[];
        bridges: CrossClanBridgeMatch[];
      }
    >();
    for (const m of crossClanMatches) {
      const label = `${m.localFullName} ↔ ${m.remoteFullName} (${m.confidenceLabel})`;
      const existing = map.get(m.remoteClanSlug);
      if (existing) {
        if (!existing.reasons.includes(label)) {
          existing.reasons.push(label);
          existing.bridges.push(m);
        }
      } else {
        map.set(m.remoteClanSlug, {
          slug: m.remoteClanSlug,
          name: m.remoteClanName,
          reasons: [label],
          bridges: [m],
        });
      }
    }
    return Array.from(map.values());
  }, [crossClanMatches]);

  // A clan is remembered the moment you are on it. This used to happen only while
  // this dialog was open, so a clan reached by typing its address (or from a
  // link) never appeared in "your clans" at all.
  useEffect(() => {
    if (!currentSlug || currentSlug === "default") return;
    try {
      const raw = localStorage.getItem(RECENT_CLANS_STORAGE_KEY);
      const parsed: RecentClanItem[] = raw ? JSON.parse(raw) : [];
      const next = [
        { slug: currentSlug, name: currentName },
        ...parsed.filter((item) => item.slug && item.slug !== "default" && item.slug !== currentSlug),
      ].slice(0, 8);
      localStorage.setItem(RECENT_CLANS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, [currentSlug, currentName]);

  // The clans anyone can already see on the Clan Map, so opening one never
  // depends on knowing its code or having visited it on this device.
  useEffect(() => {
    if (!open || tab !== "switch") return;
    let cancelled = false;
    setPublishedLoading(true);
    fetch("/api/clans?published=1", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled || !data?.ok || !Array.isArray(data.published)) return;
        setPublishedClans(data.published as PublishedClanItem[]);
      })
      .catch(() => {
        // the list is a convenience; lookup by email or code still works
      })
      .finally(() => {
        if (!cancelled) setPublishedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, tab]);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setLookupError(null);
    setCreateError(null);
    setSettingsFeedback(null);

    try {
      const raw = localStorage.getItem(RECENT_CLANS_STORAGE_KEY);
      const parsed: RecentClanItem[] = raw ? JSON.parse(raw) : [];
      const nextList = [
        ...(currentSlug && currentSlug !== "default"
          ? [{ slug: currentSlug, name: currentName }]
          : []),
        ...parsed.filter(
          (item) =>
            item.slug &&
            item.slug !== "default" &&
            item.slug !== currentSlug
        ),
      ].slice(0, 8);
      setRecentClans(nextList);
      localStorage.setItem(RECENT_CLANS_STORAGE_KEY, JSON.stringify(nextList));
    } catch {
      // ignore storage errors
    }
  }, [open, initialTab, currentSlug, currentName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        (e.target as HTMLElement).blur();
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const sharePath =
    currentSlug === "default" ? "/" : `/c/${encodeURIComponent(currentSlug)}`;

  function saveRecentClan(slug: string, name: string) {
    try {
      const raw = localStorage.getItem(RECENT_CLANS_STORAGE_KEY);
      const parsed: RecentClanItem[] = raw ? JSON.parse(raw) : [];
      const next = [
        ...(slug && slug !== "default" ? [{ slug, name }] : []),
        ...parsed.filter(
          (item) => item.slug && item.slug !== "default" && item.slug !== slug
        ),
      ].slice(0, 8);
      setRecentClans(next);
      localStorage.setItem(RECENT_CLANS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  async function handleCopyShareLink() {
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      await navigator.clipboard.writeText(`${origin}${sharePath}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  }

  async function handleSwitchClan(slug: string, displayName?: string) {
    setSwitchingSlug(slug);
    setLookupError(null);
    try {
      const res = await fetch("/api/clans", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLookupError(data.error || "Could not switch to that clan.");
        return;
      }
      const targetSlug = normalizeClanSlug(data.activeClan || slug) || "default";
      saveRecentClan(targetSlug, displayName || slug);
      onClose();
      // Already here: nothing to switch.
      if (targetSlug === normalizeClanSlug(currentSlug)) return;
      // The clan lives in the URL, so switching IS navigating. This used to call
      // router.refresh(), which re-rendered the SAME address and never left the
      // current clan. Unlock state is re-checked by the provider on arrival.
      startRouteTransition({
        label: `Opening ${displayName || formatClanName(targetSlug)}…`,
      });
      router.push(clanHref(targetSlug, "/"));
    } catch {
      setLookupError("Network error while switching clan.");
    } finally {
      setSwitchingSlug(null);
    }
  }

  async function handleLookupClans(e: React.FormEvent) {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) return;
    setLookupLoading(true);
    setLookupError(null);
    setLookupResults([]);

    try {
      const isEmail = q.includes("@");
      const qs = isEmail
        ? `email=${encodeURIComponent(q)}`
        : `slug=${encodeURIComponent(normalizeClanSlug(q))}`;
      const res = await fetch(`/api/clans?${qs}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLookupError(data.error || "Lookup failed.");
        return;
      }
      const found: ClanMetaInfo[] = Array.isArray(data.clans) ? data.clans : [];
      if (found.length === 0) {
        setLookupError(
          isEmail
            ? "No clans found registered to that exact owner email."
            : "No clan found with that exact clan code / slug."
        );
      } else {
        setLookupResults(found);
      }
    } catch {
      setLookupError("Network error looking up clan.");
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleCreateClan(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError(null);

    try {
      const res = await fetch("/api/clans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          surname: newSurname,
          slug: newSlug || undefined,
          origin: newOrigin,
          ownerEmail: newOwnerEmail,
          passcode: newPasscode,
          patriarchFirstName: patriarchFirst,
          patriarchMiddleName: patriarchMiddle,
          patriarchLastName: patriarchLast || newSurname,
          patriarchBorn,
          matriarchFirstName: matriarchFirst,
          matriarchMiddleName: matriarchMiddle,
          matriarchLastName: matriarchLast || newSurname,
          matriarchBorn,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setCreateError(data.error || "Failed to create clan.");
        return;
      }
      if (data.clan?.slug) {
        saveRecentClan(data.clan.slug, data.clan.name || newSurname);
      }
      onClose();
      // Go to the NEW clan's own address. "/" is the home space, which is read-only
      // sample data — the one place a brand-new clan's owner must not land.
      startRouteTransition({ label: "Setting up your clan…" });
      router.push(clanHref(data.clan?.slug || "default", "/"));
    } catch {
      setCreateError("Network error while creating clan.");
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdatePasscode(e: React.FormEvent) {
    e.preventDefault();
    setUpdatingPasscode(true);
    setSettingsFeedback(null);

    try {
      const res = await fetch("/api/clans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: currentSlug,
          ownerEmail: settingsEmail,
          currentPasscode,
          newPasscode: updatedPasscode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSettingsFeedback({
          type: "error",
          text: data.error || "Could not update passcode.",
        });
        return;
      }
      setCurrentPasscode("");
      setUpdatedPasscode("");
      await refreshPasscodeStatus();
      setSettingsFeedback({
        type: "success",
        text: "Clan passcode updated! Your browser session is unlocked with the new passcode.",
      });
    } catch {
      setSettingsFeedback({
        type: "error",
        text: "Network error updating passcode.",
      });
    } finally {
      setUpdatingPasscode(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      onPointerDown={(e) => {
        backdropPressedRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (creating || updatingPasscode || switchingSlug) {
          backdropPressedRef.current = false;
          return;
        }
        if (backdropPressedRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropPressedRef.current = false;
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Clan Switcher & Multi-Clan Management"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-secondary-container bg-background shadow-2xl"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 border-b border-surface-variant/80 bg-surface/95 backdrop-blur-md px-5 py-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                {currentSlug === "default" ? "ClanRoots" : "Active Space · Unlisted Shareable Clan"}
              </span>
              <h2 className="font-headline-sm text-headline-sm text-primary">
                {currentSlug === "default"
                  ? "Choose a clan"
                  : formatClanName(currentName, { article: true })}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {currentSlug !== "default" && (
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-primary hover:bg-secondary-fixed/50 transition"
                title={`Copy direct shareable clan link (${sharePath})`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  {copiedLink ? "check" : "share"}
                </span>
                {copiedLink ? "Link Copied!" : `Share ${sharePath}`}
              </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Clan Modal"
                className="rounded-full p-1.5 text-on-surface-variant hover:bg-surface-container hover:text-primary transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 rounded-2xl bg-surface-container-low p-1 border border-surface-variant/70">
            <button
              type="button"
              onClick={() => setTab("switch")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                tab === "switch"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                swap_horiz
              </span>
              Switch Clan
            </button>
            <button
              type="button"
              onClick={() => setTab("bridges")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                tab === "bridges"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                diversity_2
              </span>
              Clan Bridges
              {uniqueBridgeClans.length > 0 && (
                <span
                  className={`rounded-full px-1.5 text-[9px] ${
                    tab === "bridges"
                      ? "bg-on-primary/20 text-on-primary"
                      : "bg-primary text-on-primary"
                  }`}
                >
                  {uniqueBridgeClans.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTab("create")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                tab === "create"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                add_circle
              </span>
              + Create Clan
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                tab === "settings"
                  ? "bg-primary text-on-primary shadow-xs"
                  : "text-on-surface-variant hover:text-primary"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                key
              </span>
              Clan Passcode
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* TAB 1: SWITCH CLAN & LOOKUP */}
          {tab === "switch" && (
            <div className="space-y-5">
              {/* Unlisted Clan Lookup by Owner Email or Exact Clan Slug */}
              <form
                onSubmit={handleLookupClans}
                className="rounded-2xl border border-surface-variant bg-parchment-surface/60 p-4 space-y-3"
              >
                <div>
                  <h3 className="text-sm font-bold text-primary">
                    Open a Clan by Owner Email or Clan Code
                  </h3>
                  <p className="text-xs text-bark-muted mt-0.5">
                    Clans are private/unlisted by default. Enter your owner
                    email address to find all clans you created, or enter an
                    exact clan code (e.g. <code>reyes</code>).
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    aria-label="Owner email or clan code"
                    placeholder="Owner email (you@example.com) or clan slug (e.g. reyes)"
                    className="flex-1 rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:bg-primary-container transition"
                  >
                    {lookupLoading ? "Searching…" : "Find Clan"}
                  </button>
                </div>

                {lookupError && (
                  <p role="alert" className="rounded-xl bg-error-container/70 px-3 py-2 text-xs font-semibold text-on-error-container">
                    {lookupError}
                  </p>
                )}

                {lookupResults.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {lookupResults.map((clan) => (
                      <div
                        key={clan.slug}
                        className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant bg-white p-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-primary">
                            {clan.name}
                          </p>
                          <p className="text-[11px] text-bark-muted">
                            Share link: <code>/c/{clan.slug}</code>
                            {clan.ownerEmail ? ` · ${clan.ownerEmail}` : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={switchingSlug === clan.slug}
                          onClick={() => handleSwitchClan(clan.slug, clan.name)}
                          className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary hover:bg-primary-container transition"
                        >
                          {switchingSlug === clan.slug
                            ? "Switching…"
                            : clan.slug === currentSlug
                            ? "Active"
                            : "Open Clan"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* Recent Clans Visited on This Device */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted">
                    Your Visited Clans on This Device
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {recentClans.map((rc) => {
                    const isActive = rc.slug === currentSlug;
                    return (
                      <button
                        key={rc.slug}
                        type="button"
                        disabled={isActive || switchingSlug === rc.slug}
                        onClick={() => handleSwitchClan(rc.slug, rc.name)}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                          isActive
                            ? "border-primary bg-primary/8 cursor-default"
                            : "border-surface-variant bg-surface-container-lowest hover:border-secondary"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-primary">
                            {formatClanName(rc.name, { article: true })}
                          </p>
                          <p className="text-[11px] text-bark-muted">
                            /c/{rc.slug}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                            isActive
                              ? "bg-primary text-on-primary"
                              : "bg-secondary-fixed text-on-secondary-fixed-variant"
                          }`}
                        >
                          {isActive ? "Active" : "Switch"}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {recentClans.length === 0 ? (
                  <p className="text-xs text-bark-muted">
                    Clans you open appear here, so you can come back to them.
                  </p>
                ) : null}
              </div>

              {/* Clans that published themselves to the Clan Map (the ones you have not
                  already visited, which are listed above) */}
              {(() => {
                const unvisited = publishedClans.filter(
                  (pc) => !recentClans.some((rc) => rc.slug === pc.slug)
                );
                if (!publishedLoading && unvisited.length === 0) {
                  return publishedClans.length === 0 ? (
                    <p className="text-xs text-bark-muted">
                      No clan has published itself to the Clan Map yet.
                    </p>
                  ) : null;
                }
                return (
              <div className="space-y-2">
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted">
                  Clans on the Clan Map
                </span>
                {publishedLoading && unvisited.length === 0 ? (
                  <p className="text-xs text-bark-muted">Loading clans…</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {unvisited.map((pc) => {
                      const isActive = pc.slug === currentSlug;
                      return (
                        <button
                          key={pc.slug}
                          type="button"
                          disabled={isActive || switchingSlug === pc.slug}
                          onClick={() => handleSwitchClan(pc.slug, pc.name)}
                          className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition ${
                            isActive
                              ? "border-primary bg-primary/8 cursor-default"
                              : "border-surface-variant bg-surface-container-lowest hover:border-secondary"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-primary">
                              {formatClanName(pc.name, { article: true })}
                            </p>
                            <p className="truncate text-[11px] text-bark-muted">
                              {[pc.place, pc.memberCount ? `${pc.memberCount} members` : ""]
                                .filter(Boolean)
                                .join(" · ") || `/c/${pc.slug}`}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                              isActive
                                ? "bg-primary text-on-primary"
                                : "bg-secondary-fixed text-on-secondary-fixed-variant"
                            }`}
                          >
                            {switchingSlug === pc.slug ? "Opening…" : isActive ? "Active" : "Open"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
                );
              })()}
            </div>
          )}

          {/* TAB 2: CLAN BRIDGES — who connects this clan to another one */}
          {tab === "bridges" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-secondary-container/70 bg-parchment-surface/70 p-4">
                <div className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="material-symbols-outlined text-[17px] text-secondary">
                    diversity_2
                  </span>
                  <h3 className="text-sm font-bold text-primary">
                    Connected Clans ({uniqueBridgeClans.length})
                  </h3>
                </div>
                <p className="mt-1 text-xs text-bark-muted leading-relaxed">
                  Clans linked through a family member: the same person recorded
                  in both trees, or a middle/maiden name that matches another
                  clan&apos;s surname. These are leads. The Connected Clans view
                  shows the same links as confirmed cards, with each clan&apos;s
                  tree beside them.
                </p>
                <Link
                  href={href("/clan-map/connections")}
                  onClick={() => onClose()}
                  className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-on-primary hover:bg-primary-container transition"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                    diversity_2
                  </span>
                  Open Connected Clans
                </Link>
              </div>

              {uniqueBridgeClans.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-branch-connector bg-parchment-canvas px-4 py-8 text-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-[26px] text-bark-muted">
                    diversity_2
                  </span>
                  <p className="mt-2 text-sm font-bold text-primary">
                    No connected clans yet
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-bark-muted">
                    A bridge appears here once someone in this tree shares a
                    name with a person in another clan — for example a wife
                    whose maiden name is another clan&apos;s surname.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("switch")}
                    className="mt-3 inline-flex items-center gap-1 rounded-full border border-outline-variant bg-white px-3 py-1.5 text-xs font-bold text-primary hover:border-primary transition"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                      search
                    </span>
                    Find or open another clan
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {uniqueBridgeClans.map((bc) => (
                    <div
                      key={bc.slug}
                      className="rounded-2xl border border-secondary-container bg-white p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-primary">
                            {formatClanName(bc.name, { article: true })}
                            <span className="ml-1 text-xs font-normal text-bark-muted">
                              /c/{bc.slug}
                            </span>
                          </p>
                          <p className="mt-0.5 text-[11px] text-bark-muted">
                            {bc.bridges.length}{" "}
                            {bc.bridges.length === 1 ? "link" : "links"} found
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={switchingSlug === bc.slug}
                          onClick={() => handleSwitchClan(bc.slug, bc.name)}
                          className="rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary hover:bg-primary-container transition"
                        >
                          {switchingSlug === bc.slug
                            ? "Opening…"
                            : "Open Clan"}
                        </button>
                      </div>

                      {/* Who, exactly, joins the two clans */}
                      <ul className="space-y-1.5 border-t border-surface-variant/70 pt-2.5">
                        {bc.bridges.slice(0, 4).map((m) => (
                          <li
                            key={`${m.localPersonId}-${m.remotePersonId}`}
                            className="flex flex-wrap items-baseline gap-x-1.5 text-[11px]"
                          >
                            <span className="font-bold text-on-surface">
                              {m.localFullName}
                            </span>
                            <span className="text-bark-muted">↔</span>
                            <span className="font-bold text-on-surface">
                              {m.remoteFullName}
                            </span>
                            <span className="rounded-full bg-secondary-fixed/70 px-1.5 py-0.2 text-[9px] font-bold uppercase tracking-wide text-on-secondary-fixed-variant">
                              {m.confidenceLabel}
                            </span>
                          </li>
                        ))}
                        {bc.bridges.length > 4 && (
                          <li className="text-[11px] italic text-bark-muted">
                            +{bc.bridges.length - 4} more
                          </li>
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CREATE A NEW CLAN */}
          {tab === "create" && (
            <form onSubmit={handleCreateClan} className="space-y-4">
              <div className="rounded-2xl border border-secondary-container/70 bg-parchment-surface/70 p-4 space-y-1">
                <h3 className="text-sm font-bold text-primary">
                  Start a Dedicated Family Clan Space
                </h3>
                <p className="text-xs text-bark-muted leading-relaxed">
                  Your new clan gets its own private shareable link (
                  <code>/c/your-clan</code>), custom passcode, and family tree —
                  and automatically detects cross-clan connections via members’
                  middle/maiden surnames!{" "}
                  <a href="/how-it-works" className="font-semibold text-primary underline">
                    How it works
                  </a>
                </p>
              </div>

              {createError && (
                <p className="rounded-xl bg-error-container/70 px-3.5 py-2.5 text-xs font-semibold text-on-error-container">
                  {createError}
                </p>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Clan / Family Surname *
                  </label>
                  <input
                    type="text"
                    required
                    value={newSurname}
                    onChange={(e) => {
                      setNewSurname(e.target.value);
                      if (!newSlug) {
                        // preview slug helper
                      }
                    }}
                    placeholder="e.g. Reyes, Santos, Mendoza"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Custom Share Link Slug (optional)
                  </label>
                  <div className="flex items-center rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm">
                    <span className="text-xs text-bark-muted select-none mr-1">
                      /c/
                    </span>
                    <input
                      type="text"
                      value={newSlug}
                      onChange={(e) => setNewSlug(e.target.value)}
                      placeholder={
                        newSurname
                          ? normalizeClanSlug(newSurname)
                          : "reyes-clan"
                      }
                      className="w-full bg-transparent text-sm focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Owner Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newOwnerEmail}
                    onChange={(e) => setNewOwnerEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Clan Edit Passcode * (min 4 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={newPasscode}
                    onChange={(e) => setNewPasscode(e.target.value)}
                    placeholder="Choose your clan passcode"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                    Ancestral Hometown / Origin (optional)
                  </label>
                  <input
                    type="text"
                    value={newOrigin}
                    onChange={(e) => setNewOrigin(e.target.value)}
                    placeholder="e.g. Vigan, Ilocos Sur"
                    className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-sm focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Founding Couple with Separate First / Middle / Last Names */}
              <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-4 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-secondary">
                  Founding Ancestors (Optional — can be edited anytime)
                </p>

                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={patriarchFirst}
                    onChange={(e) => setPatriarchFirst(e.target.value)}
                    aria-label="Patriarch first name"
                    placeholder="Patriarch First"
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={patriarchMiddle}
                    onChange={(e) => setPatriarchMiddle(e.target.value)}
                    aria-label="Patriarch middle name"
                    placeholder="Middle / Maternal"
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={patriarchLast}
                    onChange={(e) => setPatriarchLast(e.target.value)}
                    aria-label="Patriarch last name"
                    placeholder={newSurname || "Last Name"}
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={patriarchBorn}
                    onChange={(e) => setPatriarchBorn(e.target.value)}
                    aria-label="Patriarch birth year"
                    placeholder="Born (e.g. 1930)"
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-4">
                  <input
                    type="text"
                    value={matriarchFirst}
                    onChange={(e) => setMatriarchFirst(e.target.value)}
                    aria-label="Matriarch first name"
                    placeholder="Matriarch First"
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={matriarchMiddle}
                    onChange={(e) => setMatriarchMiddle(e.target.value)}
                    aria-label="Matriarch maiden surname"
                    placeholder="Maiden Surname"
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={matriarchLast}
                    onChange={(e) => setMatriarchLast(e.target.value)}
                    aria-label="Matriarch married last name"
                    placeholder={newSurname || "Married Last"}
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={matriarchBorn}
                    onChange={(e) => setMatriarchBorn(e.target.value)}
                    aria-label="Matriarch birth year"
                    placeholder="Born (e.g. 1934)"
                    className="rounded-xl border border-outline-variant bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-outline-variant px-4 py-2 text-xs font-bold text-on-surface-variant hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-full bg-primary px-5 py-2 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container transition"
                >
                  {creating ? "Creating Clan…" : "Create & Switch to Clan"}
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: SELF-SERVICE CLAN PASSCODE MANAGEMENT */}
          {tab === "settings" && (
            <div className="space-y-4">
              {currentSlug === "default" ? (
                <div className="rounded-2xl border border-surface-variant bg-parchment-surface/70 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-primary">
                      Primary Clan Passcode (Environment Managed)
                    </h3>
                    <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-bark-muted">
                      ••••••••
                    </span>
                  </div>
                  <p className="text-xs text-bark-muted leading-relaxed">
                    For security, the Primary Clan passcode is hidden and can
                    only be updated through the server’s{" "}
                    <code>FAMILY_PASSCODE</code> environment variable. Any
                    additional clan created with <strong>+ Create Clan</strong>{" "}
                    has its own self-service owner passcode that can be changed
                    here.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleUpdatePasscode} className="space-y-4">
                  <div className="rounded-2xl border border-secondary-container/70 bg-parchment-surface/70 p-4 space-y-1">
                    <h3 className="text-sm font-bold text-primary">
                      Change Passcode for{" "}
                      {formatClanName(currentName, { article: true })}
                    </h3>
                    <p className="text-xs text-bark-muted leading-relaxed">
                      Verify your clan owner email address and current passcode
                      to set a new edit passcode for{" "}
                      <code>/c/{currentSlug}</code>.
                    </p>
                  </div>

                  {settingsFeedback && (
                    <p
                      className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                        settingsFeedback.type === "success"
                          ? "bg-primary-fixed/70 text-on-primary-fixed"
                          : "bg-error-container/70 text-on-error-container"
                      }`}
                    >
                      {settingsFeedback.text}
                    </p>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                        Clan Owner Email *
                      </label>
                      <input
                        type="email"
                        required
                        value={settingsEmail}
                        onChange={(e) => setSettingsEmail(e.target.value)}
                        placeholder="Enter the owner email used when creating this clan"
                        className="w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                          Current Clan Passcode *
                        </label>
                        <input
                          type="password"
                          required
                          value={currentPasscode}
                          onChange={(e) => setCurrentPasscode(e.target.value)}
                          placeholder="Current passcode"
                          className="w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                          New Clan Passcode * (min 4 chars)
                        </label>
                        <input
                          type="password"
                          required
                          minLength={4}
                          value={updatedPasscode}
                          onChange={(e) => setUpdatedPasscode(e.target.value)}
                          placeholder="New passcode"
                          className="w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2 text-sm focus:border-primary focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={updatingPasscode}
                      className="rounded-full bg-primary px-5 py-2 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container transition"
                    >
                      {updatingPasscode
                        ? "Updating Passcode…"
                        : "Save New Clan Passcode"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
