import React from "react";
import { getSiteConfig } from "@/lib/db";
import { formatClanName } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { TreePageInteractiveClient } from "@/components/TreePageInteractiveClient";

export const dynamic = "force-dynamic";

export default async function FullBotanicalTreePage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-margin lg:px-margin-desktop pt-6 pb-8 space-y-6">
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
                      {formatClanName(bridge.remoteClanName, { article: true })}
                    </p>
                    <p className="text-[11px] text-bark-muted leading-snug mt-0.5 line-clamp-2">
                      {bridge.localFullName} ↔ {bridge.remoteFullName} (
                      {bridge.confidenceLabel})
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

        <TreePageInteractiveClient
          initialTree={config.tree}
          branches={config.branches}
          gallery={config.gallery}
          crossClanMatches={config.crossClanMatches}
          surname={config.family.surname}
          readOnly={Boolean(config.clan?.isDefault)}
        />
      </section>
    </SiteChrome>
  );
}
