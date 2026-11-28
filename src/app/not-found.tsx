import React from "react";
import Link from "next/link";
import { getSiteConfig } from "@/lib/db";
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
          We couldn&apos;t find that branch or page
        </h1>
        <p className="mt-3 text-sm text-ink-600">
          Branch editor slugs are <code>daniel</code>, <code>miriam</code>,{" "}
          <code>caleb</code> and <code>grace</code>. Return to the family tree
          or open the Option A editor index below.
        </p>
        <div className="mt-7 flex items-center justify-center gap-3">
          <Link
            href="/"
            className="rounded-full bg-forest-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-forest-800 transition"
          >
            Back to Home &amp; Tree
          </Link>
          <Link
            href="/edit"
            className="rounded-full border border-parchment-300 bg-white px-5 py-2.5 text-xs font-semibold text-ink-800 hover:bg-parchment-100 transition"
          >
            Edit site details
          </Link>
        </div>
      </div>
    </SiteChrome>
  );
}
