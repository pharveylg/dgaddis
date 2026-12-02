import React from "react";
import Link from "next/link";
import { getSiteConfig, clanHrefForRequest } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { EditTreeForm } from "@/components/editors/EditTreeForm";

export const dynamic = "force-dynamic";

export default async function EditTreePage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string; union?: string }>;
}) {
  const [config, params] = await Promise.all([getSiteConfig(), searchParams]);

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="mb-6">
          <Link
            href={await clanHrefForRequest("/edit")}
            className="text-xs font-semibold uppercase tracking-widest text-gold-700 hover:underline"
          >
            ← All editors
          </Link>
          <h1 className="mt-1.5 font-serif text-3xl font-bold text-ink-900">
            The Full Family Tree — People, Years, Photos &amp; Couples
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            Add or edit family members, upload square portraits, manage married
            couples, partners, and anyone with no second parent recorded, and
            choose the root
            household.
          </p>
        </div>

        <EditTreeForm
          initial={config.tree}
          branches={config.branches}
          gallery={config.gallery}
          surname={config.family.surname}
          focusPersonId={params.person}
          focusUnionId={params.union}
        />
      </div>
    </SiteChrome>
  );
}
