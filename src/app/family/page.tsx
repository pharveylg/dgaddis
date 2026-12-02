import React from "react";
import { getSiteConfig, listRelatives, clanHrefForRequest } from "@/lib/db";
import { normalizeClanSurname } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { DirectoryClient } from "@/components/DirectoryClient";
import { isSessionUnlocked } from "@/lib/passcode";

export const dynamic = "force-dynamic";

export default async function FamilyDirectoryPage() {
  const [config, allRelatives, unlocked] = await Promise.all([
    getSiteConfig(),
    listRelatives(),
    isSessionUnlocked(),
  ]);

  // The directory is browsable by anyone, but contact details are for the family:
  // strip them from the data sent to the browser unless the visitor is unlocked.
  const relatives = unlocked
    ? allRelatives
    : allRelatives.map((r) => ({
        ...r,
        email: "",
        phone: "",
        dietaryNotes: "",
        lodgingPreference: "",
      }));

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-7xl w-full px-margin lg:px-margin-desktop py-space-lg lg:py-space-xl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div className="max-w-3xl">
            <div className="flex items-center gap-1.5 mb-1">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px] text-secondary">
                menu_book
              </span>
              <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                ClanRoots Household Register · {relatives.length} Households
              </span>
            </div>
            <h1 className="font-headline-lg text-headline-lg sm:text-display-hero text-primary tracking-tight">
              The {normalizeClanSurname(config.family.surname)} Directory
            </h1>
            <p className="mt-1.5 font-body-md text-body-md text-bark-muted leading-relaxed">
              Every registered household across our 1st Generation branches.
              Already on the register? Tap{" "}
              <strong className="font-semibold text-primary">
                Add / update your photo
              </strong>{" "}
              and enter your registered email to upload or replace your household
              portrait.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/api/export?dataset=households&format=csv"
              download
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 font-label-md text-xs font-bold text-primary shadow-xs hover:bg-surface-container transition"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
                download
              </span>
              Export Directory CSV
            </a>
            <a
              href="/api/export?dataset=members&format=csv"
              download
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 font-label-md text-xs font-bold text-primary shadow-xs hover:bg-surface-container transition"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-secondary">
                table_view
              </span>
              Export Tree Members CSV
            </a>
          </div>
        </div>

        <DirectoryClient
          relatives={relatives}
          branches={config.branches}
          tree={config.tree}
          surname={config.family.surname}
        />
      </div>
    </SiteChrome>
  );
}
