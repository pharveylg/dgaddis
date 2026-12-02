import React from "react";
import Link from "next/link";
import { getSiteConfig, clanHrefForRequest } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { EditReunionForm } from "@/components/editors/EditReunionForm";

export const dynamic = "force-dynamic";

export default async function EditReunionPage() {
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
            Reunion Announcement &amp; Plans
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            Keep the status as <strong>Details to be announced (TBA)</strong>{" "}
            while comparing dates and venues, then switch to{" "}
            <strong>Details confirmed</strong> when ready.
          </p>
        </div>

        <EditReunionForm initial={config.reunion} />
      </div>
    </SiteChrome>
  );
}
