import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  TreePine,
  Users,
  CalendarHeart,
  Crown,
  Sparkles,
  Camera,
} from "lucide-react";
import { getSiteConfig, listRelatives, listRestorePoints, clanHrefForRequest } from "@/lib/db";
import {
  BRANCH_PALETTES,
  computeDynamicBranches,
  isSampleImageUrl,
} from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { DemoDataManager } from "@/components/DemoDataManager";
import { DataVaultAndExport } from "@/components/DataVaultAndExport";

export const dynamic = "force-dynamic";

export default async function EditIndexPage() {
  const [config, relatives, restorePoints] = await Promise.all([
    getSiteConfig(),
    listRelatives(),
    listRestorePoints(),
  ]);
  const hasSampleData =
    isSampleImageUrl(config.family.heroPortrait) ||
    config.gallery.some((g) => isSampleImageUrl(g.imageUrl));
  const dynamicBranches = computeDynamicBranches(config.tree, config.branches);

  const sections = [
    {
      href: "/edit/family",
      title: "Family Identity & Hero Portrait",
      icon: Sparkles,
      summary:
        "Site title, surname, origin, established year, marriage year, generation & grandchild counts, motto, and the arched hero portrait.",
      badge: "/edit/family",
    },
    {
      href: "/edit/founders",
      title: "Root / Progenitors — Patriarch & Matriarch",
      icon: Crown,
      summary:
        "Full names, short names, birth years, birthplaces, short biographies, and individual round photos for both Progenitors at the Root of the tree.",
      badge: "/edit/founders",
    },
    {
      href: "/edit/tree",
      title: "Expanded Family Tree (People, Nicknames & Unions)",
      icon: TreePine,
      summary:
        "Add, edit or remove family members, nicknames, birth–death years, social handles, notes, square avatars, married couples, unmarried partners, and Root / Progenitors.",
      badge: "/edit/tree",
    },
    {
      href: "/edit/clan-map",
      title: "Clan Map — Publish This Clan",
      icon: Users,
      summary:
        "Choose whether this clan appears on the Clan Map, set the name and place other families will see, and confirm or decline the connections they have proposed.",
      badge: "/edit/clan-map",
    },
    {
      href: "/gallery",
      title: "Family Photo Gallery & Avatar Library",
      icon: Camera,
      summary:
        "Upload family gatherings, heirlooms, homestead snapshots, and portraits — and pull any photo directly onto a relative's profile avatar.",
      badge: "/gallery",
    },
    {
      href: "/edit/reunion",
      title: "Reunion Announcement & Coordinator",
      icon: CalendarHeart,
      summary:
        "Switch between TBA and Confirmed, edit the 4 headline cards (When / Where / Programme / Cost), planned weekend activities, venue and coordinator.",
      badge: "/edit/reunion",
    },
  ];

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="max-w-3xl">
          <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
            Option A · Click-to-Edit Index
          </span>
          <h1 className="mt-1.5 font-serif text-3xl sm:text-4xl font-bold text-ink-900">
            Edit Site Details
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-ink-600">
            You can click any underlined name, portrait, marriage pill or branch
            pencil directly on the site — or jump straight to any section below.
            Saving in one editor never overwrites changes made in another.
          </p>
        </div>

        {/* Primary Editors */}
        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {sections.map((sec) => {
            const Icon = sec.icon;
            return (
              <Link
                key={sec.href}
                href={sec.href}
                className="group flex flex-col justify-between rounded-3xl border border-parchment-200 bg-white p-6 shadow-sm hover:border-gold-500 hover:shadow-md transition"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-parchment-100 text-forest-700">
                      <Icon className="h-5 w-5" />
                    </span>
                    <code className="rounded bg-parchment-100 px-2 py-0.5 text-[11px] text-ink-600">
                      {sec.badge}
                    </code>
                  </div>
                  <h2 className="mt-4 font-serif text-xl font-bold text-ink-900 group-hover:text-forest-700 transition">
                    {sec.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-ink-600">
                    {sec.summary}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-forest-700">
                  Open editor
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </div>
              </Link>
            );
          })}
        </div>

        {/* 1st Generation Branch Lineages (Automatic from Tree) */}
        <div className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-gold-600" />
              <h2 className="font-serif text-2xl font-bold text-ink-900">
                1st Generation Lineages ({dynamicBranches.length} Auto-Derived)
              </h2>
            </div>
            <span className="text-xs text-ink-500">
              Automatically created from each child of the Root / Progenitors
            </span>
          </div>

          {dynamicBranches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-parchment-300 bg-white/80 p-6 text-xs text-ink-700">
              <strong>0 branches right now:</strong> 1st Generation lineages are set automatically as soon as children are linked to the Progenitors on the Family Tree — no manual branch setup needed.{" "}
              <Link
                href={await clanHrefForRequest("/tree")}
                className="font-semibold text-forest-700 underline"
              >
                Open Family Tree to add the first 1st Gen child →
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {dynamicBranches.map((db) => {
                const pal = BRANCH_PALETTES[db.paletteSlug];
                return (
                  <Link
                    key={db.id}
                    href={`/edit/tree?person=${encodeURIComponent(db.headPerson.id)}`}
                    className={`flex flex-col justify-between rounded-2xl border p-5 transition hover:shadow-md bg-white ${pal.border}`}
                  >
                    <div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pal.badgeBg} ${pal.badgeText}`}
                      >
                        1st Gen · {db.romanLabel}
                      </span>
                      <h3 className="mt-3 font-serif text-lg font-bold text-ink-900">
                        {db.displayName}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-ink-700">
                        {db.headCouple}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-500">
                        {db.descendantPeople.length} connected{" "}
                        {db.descendantPeople.length === 1 ? "relative" : "relatives"}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-forest-700">
                      Edit founder on tree <ArrowRight className="h-3 w-3" />
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Self-service photo reminder */}
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-parchment-200 bg-parchment-100/70 p-5">
          <div className="flex items-center gap-3">
            <Camera className="h-5 w-5 text-gold-600 shrink-0" />
            <p className="text-xs sm:text-sm text-ink-700">
              <strong>Relatives updating their own household photo:</strong> no
              organiser access needed — use{" "}
              <em>Add / update your photo</em> directly in the Family Directory.
            </p>
          </div>
          <Link
            href={await clanHrefForRequest("/family")}
            className="rounded-full bg-white border border-parchment-300 px-4 py-1.5 text-xs font-semibold text-ink-800 hover:bg-parchment-50"
          >
            Go to Directory →
          </Link>
        </div>

        {/* Extract Data (CSV / JSON) + Restore Points Vault */}
        <DataVaultAndExport
          initialRestorePoints={restorePoints}
          peopleCount={config.tree.people.length}
          unionsCount={config.tree.unions.length}
          householdsCount={relatives.length}
        />

        {/* Wipe Demo Data / Restore Demo Data */}
        <DemoDataManager hasSampleData={hasSampleData} />
      </div>
    </SiteChrome>
  );
}
