"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ClanSwitcherModal } from "./ClanSwitcherModal";

export function RootLandingClient() {
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  return (
    <main className="mx-auto flex min-h-[calc(100vh-140px)] w-full max-w-4xl flex-col justify-center px-4 py-12">
      <div className="space-y-4 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1 text-xs font-semibold text-primary">
          <span className="material-symbols-outlined text-[15px]">eco</span>
          ClanRoots
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-primary">
          What would you like to do?
        </h1>
        <p className="mx-auto max-w-xl text-sm leading-relaxed text-bark-muted">
          A private, family-owned space for your lineage, branches, and shared
          connections across clans.
        </p>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setSwitcherOpen(true)}
          className="group flex flex-col justify-between rounded-2xl border-2 border-primary bg-primary/5 p-6 text-left shadow-xs transition hover:bg-primary/10 hover:shadow-md"
        >
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
              <span className="material-symbols-outlined text-[22px]">swap_horiz</span>
            </span>
            <h2 className="mt-4 text-lg font-bold text-primary">
              1. View my clan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-bark-muted">
              Open a clan you&apos;ve visited on this device, or look up your
              clan by owner email or clan code.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:underline">
            Open Clan Switcher →
          </span>
        </button>

        <Link
          href="/clan-map"
          className="group flex flex-col justify-between rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-left shadow-xs transition hover:border-primary hover:shadow-md"
        >
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <span className="material-symbols-outlined text-[22px]">public</span>
            </span>
            <h2 className="mt-4 text-lg font-bold text-primary">
              2. Explore the public Clan Map
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-bark-muted">
              See clans that chose to publish and the confirmed connections
              connecting them.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:underline">
            Open Clan Map →
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setShowHowItWorks((v) => !v)}
          className="group flex flex-col justify-between rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-left shadow-xs transition hover:border-primary hover:shadow-md"
        >
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <span className="material-symbols-outlined text-[22px]">help</span>
            </span>
            <h2 className="mt-4 text-lg font-bold text-primary">
              3. How ClanRoots works
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-bark-muted">
              Learn how privacy, family passcodes, and two-sided clan bridges
              work.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:underline">
            {showHowItWorks ? "Hide details" : "Read overview →"}
          </span>
        </button>

        <Link
          href="/register"
          className="group flex flex-col justify-between rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 text-left shadow-xs transition hover:border-primary hover:shadow-md"
        >
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <span className="material-symbols-outlined text-[22px]">add_circle</span>
            </span>
            <h2 className="mt-4 text-lg font-bold text-primary">
              4. Start a new clan
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-bark-muted">
              Create your own private family space with its own passcode,
              founders, and shareable link.
            </p>
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-primary group-hover:underline">
            Create clan →
          </span>
        </Link>
      </div>

      {showHowItWorks && (
        <div className="mt-6 rounded-2xl border border-outline-variant bg-surface-container-lowest p-5 text-xs leading-relaxed text-bark-muted space-y-2">
          <p className="font-bold text-primary">Privacy &amp; Ownership</p>
          <p>
            Every clan is private and unlisted by default. Only people with your
            clan&apos;s link can view it, and only your family passcode can edit
            members, photos, or settings.
          </p>
          <p>
            Publishing to the Clan Map is opt-in, and cross-clan connections
            only appear once <strong>both</strong> clans confirm them.
          </p>
        </div>
      )}

      <ClanSwitcherModal
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        surname="ClanRoots"
        initialTab="switch"
      />
    </main>
  );
}
