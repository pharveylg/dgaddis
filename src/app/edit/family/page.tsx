import React from "react";
import Link from "next/link";
import { getSiteConfig, clanHrefForRequest } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { EditFamilyForm } from "@/components/editors/EditFamilyForm";

export const dynamic = "force-dynamic";

export default async function EditFamilyPage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="mb-6">
          <Link
            href={await clanHrefForRequest("/edit")}
            className="text-xs font-semibold uppercase tracking-widest text-gold-700 hover:underline"
          >
            ← All editors
          </Link>
          <h1 className="mt-1.5 font-serif text-3xl font-bold text-ink-900">
            Family Identity — Title, Motto &amp; Hero Portrait
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            Changes saved here flow immediately across the home page, header,
            footer, tree headings and registration screen.
          </p>
        </div>

        <EditFamilyForm initial={config.family} />
      </div>
    </SiteChrome>
  );
}
