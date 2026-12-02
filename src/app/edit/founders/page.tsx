import React from "react";
import Link from "next/link";
import { getSiteConfig, clanHrefForRequest } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { EditFoundersForm } from "@/components/editors/EditFoundersForm";

export const dynamic = "force-dynamic";

export default async function EditFoundersPage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="mb-6">
          <Link
            href={await clanHrefForRequest("/edit")}
            className="text-xs font-semibold uppercase tracking-widest text-gold-700 hover:underline"
          >
            ← All editors
          </Link>
          <h1 className="mt-1.5 font-serif text-3xl font-bold text-ink-900">
            Root / Progenitors — Patriarch &amp; Matriarch
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            Independent profiles for both Progenitors at the Root of the tree
            (their children form the 1st Generation).
          </p>
        </div>

        <EditFoundersForm
          initial={config.founders}
          marriageYear={config.family.foundersMarriageYear}
        />
      </div>
    </SiteChrome>
  );
}
