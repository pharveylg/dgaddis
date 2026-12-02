import React from "react";
import { clanHrefForRequest, getSiteConfig } from "@/lib/db";
import Link from "next/link";
import { clanHref } from "@/lib/clan-routing";
import { SiteChrome } from "@/components/SiteChrome";
import { TreePageInteractiveClient } from "@/components/TreePageInteractiveClient";

export const dynamic = "force-dynamic";

export default async function FullBotanicalTreePage() {
  const config = await getSiteConfig();
  const clanMapHref = await clanHrefForRequest("/clan-map");

  // people who appear in another clan's tree too (same person, not a surname hint)
  const sharedBySlug = new Map<string, { slug: string; name: string; ids: Set<string> }>();
  for (const m of config.crossClanMatches ?? []) {
    if (m.matchType !== "exact_member") continue;
    const g = sharedBySlug.get(m.remoteClanSlug) ?? {
      slug: m.remoteClanSlug,
      name: m.remoteClanName.replace(/^the\s+/i, "").replace(/\s+clan$/i, "").trim() || m.remoteClanName,
      ids: new Set<string>(),
    };
    g.ids.add(m.localPersonId);
    sharedBySlug.set(m.remoteClanSlug, g);
  }
  const sharedGroups = [...sharedBySlug.values()].map((g) => ({
    slug: g.slug,
    name: g.name,
    count: g.ids.size,
  }));

  return (
    <SiteChrome config={config}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-margin lg:px-margin-desktop pt-6 pb-8 space-y-6">
        {/* Shared members: each one also carries a badge on the chart itself, so this
            is just a summary with a way into the other clan's tree. */}
        {sharedGroups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-secondary-container bg-secondary-fixed/25 px-3.5 py-2.5 text-xs">
            <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
              diversity_2
            </span>
            <span className="font-bold text-primary">Shared with other clans:</span>
            {sharedGroups.map((g) => (
              <a
                key={g.slug}
                href={clanHref(g.slug, "/tree")}
                className="rounded-full border border-secondary-container bg-white px-2.5 py-1 font-bold text-primary transition hover:border-primary"
              >
                {g.name} · {g.count} {g.count === 1 ? "member" : "members"}
              </a>
            ))}
            <Link
              href={clanMapHref}
              className="ml-auto font-semibold text-secondary underline-offset-2 hover:underline"
            >
              See them on the Clan Map →
            </Link>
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
