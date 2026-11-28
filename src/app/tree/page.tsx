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
