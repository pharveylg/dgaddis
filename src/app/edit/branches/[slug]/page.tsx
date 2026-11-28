import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSiteConfig } from "@/lib/db";
import { BRANCH_SLUGS, isBranchSlug } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { EditBranchForm } from "@/components/editors/EditBranchForm";

export const dynamic = "force-dynamic";

export default async function EditBranchPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!isBranchSlug(slug)) {
    notFound();
  }

  const config = await getSiteConfig();
  const branch = config.branches[slug];

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <Link
              href="/edit"
              className="text-xs font-semibold uppercase tracking-widest text-gold-700 hover:underline"
            >
              ← All Option A Editors
            </Link>
            <h1 className="mt-1.5 font-serif text-3xl font-bold text-ink-900">
              1st Generation Branch — {branch.name}
            </h1>
            <p className="mt-1 text-sm text-ink-600">
              Updates the home page branch card, directory grouping, registration
              options and elder contact instructions.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {BRANCH_SLUGS.map((s) => (
              <Link
                key={s}
                href={`/edit/branches/${s}`}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  s === slug
                    ? "bg-ink-900 text-white"
                    : "border border-parchment-300 bg-white text-ink-700 hover:bg-parchment-100"
                }`}
              >
                {s}
              </Link>
            ))}
          </div>
        </div>

        <EditBranchForm key={slug} initial={branch} />
      </div>
    </SiteChrome>
  );
}
