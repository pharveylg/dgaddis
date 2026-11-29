import React from "react";
import Link from "next/link";
import { getSiteConfig, getActiveClanSlugFromCookies, getClanOwnershipProfile } from "@/lib/db";
import { getPublication, listLinks, getClanMapPayload } from "@/lib/clan-map";
import { SiteChrome } from "@/components/SiteChrome";
import { ClanMapPublishPanel } from "@/components/ClanMapPublishPanel";
import { ClanLockedNotice } from "@/components/ClanLockedNotice";
import { isSessionUnlocked } from "@/lib/passcode";

export const dynamic = "force-dynamic";

export const metadata = { title: "Clan Map settings" };

const ACCENTS = ["#e09b28", "#7c5cd6", "#3fa165", "#d4568f", "#2a9d8f"];
const accentFor = (slug: string) => {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return ACCENTS[h % ACCENTS.length];
};

/**
 * /edit/clan-map — the owner's side of publication.
 *
 * Owner-facing only. It reads the clan's own draft row as well as the links
 * involving it, so a clan can see its requests before it publishes anything.
 *
 * GATED AT THE DOOR. `isSessionUnlocked` is checked before a single link is
 * read, so a request without the passcode never causes another family's names
 * to be loaded, let alone rendered. Previously this page answered 200 to
 * anonymous visitors with the whole pending list in the body — the mutating
 * endpoints were gated but the page that displays their data was not.
 */
export default async function EditClanMapPage() {
  const [config, slug] = await Promise.all([
    getSiteConfig(),
    getActiveClanSlugFromCookies(),
  ]);

  if (!(await isSessionUnlocked(slug))) {
    return (
      <SiteChrome config={config}>
        <ClanLockedNotice
          title="Clan Map settings are locked"
          reason="Deciding whether this clan appears on the map, and answering other families' connection requests, needs the family passcode."
        />
      </SiteChrome>
    );
  }

  const [pub, myLinks, publicPayload, profile] = await Promise.all([
    getPublication(slug),
    listLinks({ clanSlug: slug }),
    getClanMapPayload(),
    getClanOwnershipProfile(slug),
  ]);

  // names of the clans on the other end — published ones only, because an
  // unpublished clan has no name we are allowed to hand out
  const otherClanNames: Record<string, string> = {};
  for (const c of publicPayload.clans) otherClanNames[c.slug] = c.displayName;

  const pending = myLinks
    .filter((l) => l.status === "pending" && l.proposedBy !== slug)
    .map((link) => ({ link, otherName: "" }));
  const confirmed = myLinks
    .filter((l) => l.status === "confirmed")
    .map((link) => ({ link, otherName: "" }));

  const surname = profile?.surname || config.family.surname || "";

  return (
    <SiteChrome config={config}>
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-primary">
              Clan Map
            </h1>
            <p className="mt-1 text-sm text-bark-muted">
              Choose whether this clan appears on the Clan Map, and answer the
              connections other families have proposed.
            </p>
          </div>
          <Link
            href="/clan-map"
            className="shrink-0 rounded-full border border-outline-variant px-3.5 py-2 text-xs font-bold text-primary hover:bg-surface-container"
          >
            View the map
          </Link>
        </div>

        <ClanMapPublishPanel
          clanSlug={slug}
          initialPublished={Boolean(pub?.published)}
          initialDisplayName={pub?.displayName || (surname ? `The ${surname} Clan` : "")}
          initialPlace={pub?.place || config.family.origin || ""}
          surname={surname}
          memberCount={profile?.memberCount ?? config.tree.people.length}
          establishedYear={profile?.establishedYear ?? config.family.establishedYear}
          accent={accentFor(slug)}
          initial={(surname || slug)[0]?.toUpperCase() || "?"}
          pendingLinks={pending}
          confirmedLinks={confirmed}
          otherClanNames={otherClanNames}
        />
      </main>
    </SiteChrome>
  );
}
