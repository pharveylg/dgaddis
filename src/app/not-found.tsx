import React from "react";
import Link from "next/link";
import { getSiteConfig, clanHrefForRequest } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";

export default async function NotFoundPage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-2xl px-4 py-24 text-center sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-gold-700">
          404 · Page Not Found
        </p>
        <h1 className="mt-2 font-serif text-3xl font-bold text-ink-900">
          We couldn&apos;t find that page
        </h1>
        <p className="mt-3 text-sm text-ink-600">
          The link may be mistyped or the page may have moved. Go back home, or
          open the Clan Map to find a clan.
        </p>
        <div className="mt-7 flex items-center justify-center gap-3">
          <Link
            href={await clanHrefForRequest("/")}
            className="rounded-full bg-forest-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-forest-800 transition"
          >
            Back to home
          </Link>
          <Link
            href="/clan-map"
            className="rounded-full border border-parchment-300 bg-white px-5 py-2.5 text-xs font-semibold text-ink-800 hover:bg-parchment-100 transition"
          >
            Open the Clan Map
          </Link>
        </div>
      </div>
    </SiteChrome>
  );
}
