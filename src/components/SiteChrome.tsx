"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CREATE_CLAN_EVENT } from "@/lib/ui-events";
import { formatClanName, getMonogram, SiteConfig } from "@/lib/family";
import { useFamilyPasscode } from "@/components/PasscodeProvider";
import { SmartRelativeModal } from "@/components/SmartRelativeModal";
import {
  ClanModalTab,
  ClanSwitcherModal,
} from "@/components/ClanSwitcherModal";
import { ClanNotificationsBell } from "@/components/ClanNotificationsBell";

interface SiteChromeProps {
  config: SiteConfig;
  children: React.ReactNode;
  hideBottomDock?: boolean;
}

export function SiteChrome({
  config,
  children,
  hideBottomDock = false,
}: SiteChromeProps) {
  const rawPathname = usePathname();
  // The address bar is the source of truth, not a cookie: /c/<slug>/tree is
  // a clan and /tree is the ClanRoots home space. Every link below is built from
  // this, so navigation stays inside whichever clan you are reading.
  // The home space is sample data. Offering "Add / Update Member" on it is not a
  // courtesy — it is a button that can only ever fail, and it makes a
  // read-only site look editable right up until the moment it refuses you.
  const readOnly = Boolean(config.clan?.isDefault);

  const clanMatch = /^\/c\/([^/]+)/.exec(rawPathname || "");
  const clanPrefix = clanMatch ? `/c/${clanMatch[1]}` : "";
  const pathname = clanMatch
    ? (rawPathname || "").slice(clanPrefix.length) || "/"
    : rawPathname;
  const href = (path: string) => `${clanPrefix}${path}`;
  const [addRelativeOpen, setAddRelativeOpen] = useState(false);
  const [clanModalOpen, setClanModalOpen] = useState(false);
  const [clanModalTab, setClanModalTab] = useState<ClanModalTab>("switch");

  // Full page loads and new tabs arrive as /?action=create-clan.
  //
  // NOTE: the param must NOT be called "clan" — middleware.ts claims every
  // `?clan=` as a clan slug, 307-redirects to strip it, and would even
  // normalize "create" into a clan named "create". Hence ?action=.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("action") !== "create-clan") return;
    setClanModalTab("create");
    setClanModalOpen(true);
    // Drop the param so a refresh does not re-open the dialog. History API
    // directly: a router.replace here raced the initial render.
    params.delete("action");
    const qs = params.toString();
    window.history.replaceState(
      null,
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
    );
  }, []);

  // In-app clicks stay on the page and just open the dialog.
  useEffect(() => {
    const onRequest = () => {
      setClanModalTab("create");
      setClanModalOpen(true);
    };
    window.addEventListener(CREATE_CLAN_EVENT, onRequest);
    return () => window.removeEventListener(CREATE_CLAN_EVENT, onRequest);
  }, []);

  const [isStandaloneApp, setIsStandaloneApp] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const update = () => {
      const standalone =
        mq.matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone ===
          true;
      setIsStandaloneApp(standalone);
    };
    update();
    mq.addEventListener?.("change", update);
    const onInstalled = () => setIsStandaloneApp(true);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      mq.removeEventListener?.("change", update);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  const { enabled: passcodeEnabled, unlocked, openModal, lockSession } =
    useFamilyPasscode();
  const { family, founders, reunion, clan: activeClan, crossClanMatches } = config;
  const connectedClanCount = useMemo(() => {
    const s = new Set((crossClanMatches || []).map((m) => m.remoteClanSlug));
    return s.size;
  }, [crossClanMatches]);
  const monogram = getMonogram(
    founders.patriarch.shortName,
    founders.matriarch.shortName
  );

  const isEditRoute = pathname?.startsWith("/edit");

  const isDefaultSpace = !activeClan?.slug || activeClan.slug === "default";

  type NavItem = {
    label: string;
    desktopLabel: string;
    href: string;
    icon: string;
    active: boolean;
    badge?: string;
    badgeConfirmed?: boolean;
    /** opens the Create Clan dialog instead of navigating */
    createClan?: boolean;
  };

  const openCreateClan = (e: React.MouseEvent) => {
    e.preventDefault();
    setClanModalTab("create");
    setClanModalOpen(true);
  };

  // The root space belongs to no family, so it offers only product-level places.
  const rootNavItems: NavItem[] = [
    { label: "Home", desktopLabel: "Home", href: "/", icon: "home", active: pathname === "/" },
    { label: "Clans", desktopLabel: "Clan Map", href: "/clan-map", icon: "public", active: pathname === "/clan-map" },
    { label: "Guide", desktopLabel: "How it works", href: "/how-it-works", icon: "help", active: pathname === "/how-it-works" },
    { label: "Start", desktopLabel: "Start a clan", href: "/?action=create-clan", icon: "add_circle", active: false, createClan: true },
  ];

  const familyNavItems: NavItem[] = [
    {
      label: "Branches",
      desktopLabel: "Branches",
      href: "/",
      icon: "diversity_2",
      active: pathname === "/",
    },
    {
      label: "Tree",
      desktopLabel: "Family Tree",
      href: "/tree",
      icon: "park",
      active: pathname === "/tree",
    },
    {
      // clans live on the Clan Map; people live in the Chart at /tree
      label: "Clans",
      desktopLabel: "Clan Map",
      href: "/clan-map",
      icon: "public",
      active: pathname === "/clan-map",
    },
    {
      label: "Gallery",
      desktopLabel: "Gallery",
      href: "/gallery",
      icon: "photo_library",
      active: pathname === "/gallery",
    },
    {
      label: "Reunion",
      desktopLabel: "Reunion",
      href: "/reunion",
      icon: "event",
      active: pathname === "/reunion",
      badge: reunion.status === "confirmed" ? "Confirmed" : "TBA",
      badgeConfirmed: reunion.status === "confirmed",
    },
    {
      label: "Records",
      desktopLabel: "Directory",
      href: "/family",
      icon: "menu_book",
      active: pathname === "/family" || pathname === "/register",
    },
  ];

  const navItems = isDefaultSpace ? rootNavItems : familyNavItems;

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-clip flex flex-col bg-background text-on-surface">
      {/* ClanRoots Top Fixed App Bar — Responsive Mobile App Header -> Wide Desktop Navigation Bar */}
      <header className="fixed top-0 inset-x-0 z-50 w-full max-w-[100vw] bg-surface/90 backdrop-blur-xl shadow-[0_1px_8px_rgba(42,29,21,0.06)] pt-safe border-b border-surface-variant/70">
        <div className="mx-auto max-w-7xl h-16 lg:h-auto px-3 sm:px-margin lg:px-4 xl:px-margin-desktop flex flex-wrap lg:flex-wrap items-center justify-between gap-2 sm:gap-3 py-0 lg:py-2">
          {/* Left: Monogram Badge + Site Title & Founders Subtitle */}
          <div className="flex items-center gap-2 sm:gap-space-sm min-w-0 flex-1 lg:flex-none">
            <Link
              href={href("/")}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden bg-primary-container flex items-center justify-center flex-shrink-0 shadow-[0_2px_6px_rgba(24,59,49,0.18)] hover:opacity-95 transition"
              title="Back to ClanRoots Home — Connected by roots, united by history."
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/logo-128.png?v=3"
                alt={monogram}
                className="w-full h-full object-cover"
              />
            </Link>

            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
                <Link
                  href={href("/")}
                  className="font-headline-sm text-base sm:text-headline-sm text-primary truncate leading-tight hover:underline decoration-bronze-burnished/60 underline-offset-2"
                >
                  {family.siteTitle}
                </Link>
                {!isDefaultSpace && (
                  <Link
                    href={href("/edit/family")}
                    title="Edit family title, motto & hero portrait"
                    className="hidden sm:inline-flex items-center justify-center rounded-full p-0.5 text-secondary hover:bg-secondary-fixed/50 transition shrink-0"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                      edit
                    </span>
                  </Link>
                )}
              </div>
              {isDefaultSpace ? (
                <span className="font-label-sm text-label-sm text-bark-muted uppercase tracking-wider truncate">
                  Connected by roots, united by history.
                </span>
              ) : (
                <Link
                  href={href("/edit/founders")}
                  title="Click to edit Patriarch & Matriarch"
                  className="font-label-sm text-label-sm text-bark-muted uppercase tracking-wider truncate hover:text-primary transition"
                >
                  {founders.patriarch.shortName} &amp;{" "}
                  {founders.matriarch.shortName} • {family.establishedYear}
                </Link>
              )}
            </div>
          </div>

          {/* Center Desktop Navigation Rail (Visible on lg+ screens where bottom mobile tab bar hides) */}
          <nav
            aria-label="Desktop Primary Navigation"
            className="hidden lg:flex lg:order-3 lg:basis-full w-full justify-center"
          >
            {/* the pill hugs its items: a full-bleed bar read as a second page
                section rather than as navigation */}
            <div className="flex items-center gap-1 bg-surface-container-low p-1 rounded-full border border-surface-variant/70">
            {navItems.map((item) => (
              <Link
                key={item.label}
                href={href(item.href)}
                aria-label={item.desktopLabel}
                aria-current={item.active ? "page" : undefined}
                onClick={item.createClan ? openCreateClan : undefined}
                title={item.desktopLabel}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-label-md text-label-md transition-all ${
                  item.active
                    ? "bg-primary text-on-primary shadow-xs"
                    : "text-on-surface-variant hover:text-primary hover:bg-surface-container-lowest"
                }`}
              >
                <span aria-hidden="true"
                  className={`material-symbols-outlined text-[17px] ${
                    item.active ? "material-symbols-filled" : ""
                  }`}
                >
                  {item.icon}
                </span>
                <span className="hidden xl:inline">{item.desktopLabel}</span>
                {item.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[9px] uppercase font-bold ${
                      item.badgeConfirmed
                        ? "bg-primary-fixed text-on-primary-fixed"
                        : item.active
                        ? "bg-secondary-fixed text-on-secondary-fixed"
                        : "bg-secondary-fixed/80 text-on-secondary-fixed-variant"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
            </div>
          </nav>

          {/* Right Action Controls (Mobile Icon Targets + Desktop Quick CTA Buttons) */}
          <div className="flex items-center gap-1 sm:gap-1.5 xl:gap-2 flex-shrink-0">
            {!isStandaloneApp && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent("cr-open-install"))
                }
                aria-label="Install ClanRoots App"
                title="Install ClanRoots App to Home Screen"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-primary bg-primary-fixed/60 hover:bg-primary-fixed active:scale-95 transition-all"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px] sm:text-[19px]">
                  download
                </span>
              </button>
            )}

            {/* Switching clans is a primary action, so it sits with the primary
                actions and says what it does. Buried beside the site title it
                read as a decoration on the name. */}
            <button
              type="button"
              onClick={() => {
                setClanModalTab("switch");
                setClanModalOpen(true);
              }}
              aria-label="Switch clan"
              title="Switch clan, join another clan, or start a new one"
              className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-2.5 py-2 font-label-md text-label-md text-primary shadow-xs hover:bg-surface-container transition shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
                swap_horiz
              </span>
              <span className="max-w-[7.5rem] lg:max-w-[5.5rem] xl:max-w-[8rem] truncate">
                {activeClan?.slug && activeClan.slug !== "default"
                  ? activeClan.name
                  : "Select clan"}
              </span>
              {connectedClanCount > 0 && (
                <span
                  title={`${connectedClanCount} connected clan(s)`}
                  className="rounded-full bg-secondary-fixed px-1.5 text-[10px] font-bold text-on-secondary-fixed-variant"
                >
                  {connectedClanCount}
                </span>
              )}
            </button>

            {/* phones: the switcher sits with the other actions rather than
                beside the title, where a pill plus the new bell squeezed the
                family name down to a single letter */}
            <button
              type="button"
              onClick={() => {
                setClanModalTab("switch");
                setClanModalOpen(true);
              }}
              aria-label="Switch clan"
              title="Switch clan, join another clan, or start a new one"
              className="md:hidden w-8 h-8 rounded-full flex items-center justify-center text-primary bg-secondary-fixed/60 active:scale-95 transition shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-secondary">
                swap_horiz
              </span>
            </button>

            <ClanNotificationsBell />

            <Link
              href={href("/#search")}
              aria-label="Search Lineage"
              title="Search Lineage"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container active:scale-95 transition-all"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[19px] sm:text-[21px]">
                search
              </span>
            </Link>

            {/* Desktop Primary CTAs (replaces mobile floating bottom dock on lg+)
                Hidden on the home space: it is read-only, so these could only 403. */}
            {!readOnly && (
            <Link
              href={href("/register")}
              aria-label="Register Household"
              title="Register Household"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-2.5 xl:px-3.5 py-2 font-label-md text-label-md text-primary shadow-xs hover:bg-surface-container transition shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
                how_to_reg
              </span>
              <span className="hidden xl:inline">Register Household</span>
            </Link>
            )}

            {!readOnly && (
            <button
              type="button"
              onClick={() => setAddRelativeOpen(true)}
              title="Add or link a relative on the family tree"
              aria-label="Add or update member"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 lg:px-2 xl:px-3.5 py-2 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition shrink-0"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                person_add
              </span>
              <span className="hidden xl:inline">Add / Update Member</span>
            </button>
            )}

            {/* Mobile Add Relative Icon */}
            {!readOnly && (
            <button
              type="button"
              onClick={() => setAddRelativeOpen(true)}
              aria-label="Add or link relative"
              title="Add or link relative"
              className="sm:hidden w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container active:scale-95 transition-all"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[19px]">
                person_add
              </span>
            </button>
            )}

            {!readOnly && (
            <Link
              href={href("/edit")}
              aria-label="Edit site details"
              title="Option A — All Click-to-Edit Screens"
              className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center shadow-sm transition ${
                isEditRoute
                  ? "bg-secondary text-on-secondary ring-2 ring-secondary-fixed"
                  : "bg-primary-container text-bronze-burnished hover:bg-primary"
              }`}
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px] sm:text-[18px]">
                tune
              </span>
            </Link>
            )}

            {passcodeEnabled && (
              <button
                type="button"
                onClick={() => {
                  if (unlocked) {
                    lockSession();
                  } else {
                    openModal();
                  }
                }}
                title={
                  unlocked
                    ? "Edits unlocked on this device — click to lock"
                    : "Enter Family Passcode to unlock edits & uploads"
                }
                aria-label={
                  unlocked ? "Edits unlocked (click to lock)" : "Unlock edits"
                }
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center border transition ${
                  unlocked
                    ? "border-primary/30 bg-primary-fixed/60 text-primary hover:bg-primary-fixed"
                    : "border-outline-variant bg-surface-container-lowest text-bark-muted hover:text-primary hover:border-secondary"
                }`}
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px] sm:text-[17px]">
                  {unlocked ? "lock_open" : "lock"}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container — Bottom padding adapts cleanly between mobile tab bar & desktop */}
      <main
        className={`flex-1 flex flex-col relative w-full min-w-0 max-w-full pt-16 lg:pt-[6.5rem] bg-background ${
          isEditRoute
            ? "pb-28"
            : hideBottomDock
            ? "pb-12"
            : "pb-24 lg:pb-12"
        }`}
      >
        <div className="flex-1 flex flex-col w-full min-w-0 max-w-full">{children}</div>

        {/* Heritage Footer */}
        <footer className="mt-12 border-t border-surface-variant bg-parchment-surface/70 px-margin lg:px-margin-desktop py-8">
          <div className="mx-auto max-w-7xl flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            {isDefaultSpace ? (
              <div className="max-w-lg">
                <p className="font-headline-sm text-headline-sm text-primary">ClanRoots</p>
                <p className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted mt-0.5">
                  Connected by roots, united by history.
                </p>
                <p className="mt-2 font-body-sm text-body-sm italic text-bark-muted">
                  A private space for each family&apos;s lineage, with connections between clans only where both agree.
                </p>
              </div>
            ) : (
            <div className="max-w-lg">
              <Link
                href={href("/edit/family")}
                title="Click to edit family identity"
                className="inline-flex items-center gap-1.5 font-headline-sm text-headline-sm text-primary hover:underline decoration-bronze-burnished underline-offset-4"
              >
                {family.siteTitle} ·{" "}
                {formatClanName(family.surname, { article: true })}
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  edit
                </span>
              </Link>
              <p className="font-label-sm text-label-sm uppercase tracking-wider text-bark-muted mt-0.5">
                Connected by roots, united by history. · Est.{" "}
                {family.establishedYear} • {family.origin}
              </p>
              <Link
                href={href("/edit/family")}
                title="Click to edit family motto"
                className="mt-2 block font-body-sm text-body-sm italic text-bark-muted hover:text-primary transition"
              >
                “{family.motto}”{" "}
                <span className="not-italic font-semibold text-secondary text-[11px] underline">
                  Edit motto
                </span>
              </Link>
            </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {/* plain absolute links: these leave the clan and go to the ClanRoots home */}
              {!isDefaultSpace && (
                <a
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 font-label-md text-label-md text-primary shadow-sm hover:bg-surface-container transition"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                    arrow_back
                  </span>
                  ClanRoots home
                </a>
              )}
              <a
                href="/how-it-works"
                className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 font-label-md text-label-md text-primary shadow-sm hover:bg-surface-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  help
                </span>
                How it works
              </a>
              <button
                type="button"
                onClick={() => {
                  setClanModalTab("create");
                  setClanModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 font-label-md text-label-md text-on-primary shadow-sm hover:bg-primary-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
                  add_circle
                </span>
                + Create Clan
              </button>
              {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setClanModalTab("settings");
                  setClanModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 font-label-md text-label-md text-primary shadow-sm hover:bg-surface-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  key
                </span>
                Clan Passcode
              </button>
              )}
              {!readOnly && (
              <Link
                href={href("/edit")}
                className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 font-label-md text-label-md text-primary shadow-sm hover:bg-surface-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[15px] text-secondary">
                  edit_note
                </span>
                Edit site details
              </Link>
              )}
              {!isDefaultSpace && (
                <Link
                  href={href("/edit/reunion")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 font-label-md text-label-md text-bark-muted hover:text-primary transition"
                >
                  Coordinator: {reunion.coordinatorName}
                </Link>
              )}
            </div>
          </div>
        </footer>
      </main>

      {/* Mobile & Tablet PWA Bottom Tab Navigation (`lg:hidden` so desktop uses the top rail without wasted bottom chrome) */}
      {!isEditRoute && !hideBottomDock && (
        <nav
          aria-label="Mobile Bottom Tab Navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 pb-safe bg-surface/95 backdrop-blur-xl shadow-[0_-2px_12px_rgba(42,29,21,0.06)] border-t border-surface-variant/80"
        >
          <div
            className="mx-auto max-w-md grid items-center h-16 px-1"
            // one column per tab, so a sixth tab (Directory) never wraps below the bar
            style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}
          >
            {navItems.map((tab) => (
              <Link
                key={tab.label}
                href={href(tab.href)}
                aria-current={tab.active ? "page" : undefined}
                onClick={tab.createClan ? openCreateClan : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-12 rounded-xl transition-colors active:scale-95 ${
                  tab.active
                    ? "text-primary font-bold"
                    : "text-on-surface-variant hover:text-primary"
                }`}
              >
                <span aria-hidden="true"
                  className={`material-symbols-outlined text-[23px] ${
                    tab.active ? "material-symbols-filled" : ""
                  }`}
                >
                  {tab.icon}
                </span>
                <span className="font-label-sm text-label-sm leading-none">
                  {tab.label}
                </span>
                {tab.badge && (
                  <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-bronze-burnished" />
                )}
              </Link>
            ))}
          </div>
        </nav>
      )}

      {/* Global Smart Add / Link Relative Modal */}
      <SmartRelativeModal
        open={addRelativeOpen}
        onClose={() => setAddRelativeOpen(false)}
        tree={config.tree}
        gallery={config.gallery}
      />

      {/* Multi-Clan Switcher, Creator & Passcode Settings Modal */}
      <ClanSwitcherModal
        open={clanModalOpen}
        initialTab={clanModalTab}
        onClose={() => setClanModalOpen(false)}
        activeClan={activeClan}
        crossClanMatches={crossClanMatches}
        surname={family.surname}
      />
    </div>
  );
}
