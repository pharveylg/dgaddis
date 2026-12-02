import React from "react";
import Link from "next/link";
import { getClanMapPayload, getPublishedClanMemberGraphs } from "@/lib/clan-map";
import { getSiteConfig , resolveActiveClanSlug, clanHrefForRequest } from "@/lib/db";
import { ClanMapTabsClient } from "@/components/ClanMapTabsClient";
import { SiteChrome } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Clan Map",
  description:
    "A map of the clans that have chosen to appear, and the relationships between them.",
};

/**
 * /clan-map
 *
 * Public by design. Everything it renders comes from the published projection —
 * there is no path from this page to an unpublished clan's data.
 */
export default async function ClanMapPage() {
  const [payload, config, viewerSlug] = await Promise.all([
    getClanMapPayload(),
    getSiteConfig(),
    resolveActiveClanSlug(),
  ]);
  const memberGraph = await getPublishedClanMemberGraphs(payload);

  const published = payload.clans.some((c) => c.slug === viewerSlug);

  return (
    <SiteChrome config={config}>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-10 space-y-5">
        <header className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-primary">
            Clan Map
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-bark-muted">
            One star for every clan that has chosen to appear, and one line for
            every relationship both families have confirmed. Clans that have not
            opted in are not here — not hidden, just never included.{" "}
            <a href="/how-it-works#privacy" className="font-semibold text-primary underline">
              What publishing shares
            </a>
            .
          </p>
        </header>

        <ClanMapTabsClient
          payload={payload}
          memberGraph={memberGraph}
          homeSlug={viewerSlug}
        />

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 font-semibold text-bark-muted">
            <span aria-hidden="true" className="material-symbols-outlined text-[15px]">public</span>
            {payload.clans.length} {payload.clans.length === 1 ? "clan" : "clans"} published
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1.5 font-semibold text-bark-muted">
            <span aria-hidden="true" className="material-symbols-outlined text-[15px]">handshake</span>
            {payload.links.length} confirmed {payload.links.length === 1 ? "link" : "links"}
          </span>
          {!published ? (
            <Link
              href={await clanHrefForRequest("/edit/clan-map")}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 font-bold text-on-primary"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[15px]">add_location_alt</span>
              Put your clan on the map
            </Link>
          ) : null}
        </div>

        <p className="max-w-3xl text-[11.5px] leading-relaxed text-bark-muted">
          A confirmed line only appears once <strong>both</strong> clans have
          accepted it. A relative who appears in two published clans with the same
          full name and birth year is drawn as <strong>one shared node</strong>{" "}
          joining them; a dashed ring means the families have not yet confirmed
          that match. Turning
          publication off removes a clan from this page immediately, along with
          every line attached to it.
        </p>
      </main>
    </SiteChrome>
  );
}
