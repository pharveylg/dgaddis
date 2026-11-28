import React from "react";
import Link from "next/link";
import { getSiteConfig } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { BotanicalTreeView } from "@/components/BotanicalTreeView";

export const dynamic = "force-dynamic";

export default async function FullBotanicalTreePage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <section className="mx-auto w-full max-w-7xl px-margin lg:px-margin-desktop pt-6 pb-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="font-label-sm text-label-sm uppercase tracking-widest text-secondary">
              Living Botanical Lineage
            </span>
            <h1 className="font-display-md text-2xl sm:text-3xl text-primary mt-0.5">
              The {config.family.surname} Family Tree
            </h1>
            <p className="text-sm text-bark-muted mt-1 max-w-2xl">
              Avatars, nicknames, and birth &amp; marriage years arranged along
              living ancestral boughs — from Root Progenitors down through 1st,
              2nd, and 3rd Gen. Tap any relative to inspect or edit their
              profile.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/#canvas"
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 text-xs font-semibold text-on-surface-variant hover:text-primary hover:bg-surface-container transition"
            >
              <span className="material-symbols-outlined text-[16px]">
                view_agenda
              </span>
              Detailed Cards View
            </Link>
          </div>
        </div>

        {/* Cross-Clan Bridges Banner (when members link to other clans via shared members or middle/maiden surnames) */}
        {config.crossClanMatches && config.crossClanMatches.length > 0 && (
          <div className="rounded-2xl border border-secondary/60 bg-secondary-fixed/35 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[20px] text-secondary">
                  diversity_2
                </span>
                <h2 className="font-headline-sm text-base text-primary">
                  Connected Clans Linked via Family Members
                </h2>
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                {config.crossClanMatches.length} Cross-Clan Bridge
                {config.crossClanMatches.length > 1 ? "s" : ""}
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {config.crossClanMatches.slice(0, 6).map((bridge, idx) => (
                <a
                  key={`${bridge.remoteClanSlug}:${bridge.localPersonId}:${idx}`}
                  href={`/c/${encodeURIComponent(bridge.remoteClanSlug)}/tree`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-secondary-container bg-white p-3 shadow-xs hover:border-primary hover:bg-parchment-subtle transition"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-primary">
                      The {bridge.remoteClanName} Clan
                    </p>
                    <p className="text-[11px] text-bark-muted leading-snug mt-0.5 line-clamp-2">
                      {bridge.localFullName} ↔ {bridge.remoteFullName} ({bridge.confidenceLabel})
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-on-primary">
                    Visit
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}

        <BotanicalTreeView
          initialTree={config.tree}
          branches={config.branches}
          gallery={config.gallery}
          surname={config.family.surname}
        />
      </section>
    </SiteChrome>
  );
}
