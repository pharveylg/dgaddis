import React from "react";
import { getSiteConfig, listRelatives } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { DirectoryClient } from "@/components/DirectoryClient";

export const dynamic = "force-dynamic";

export default async function FamilyDirectoryPage() {
  const [config, relatives] = await Promise.all([
    getSiteConfig(),
    listRelatives(),
  ]);

  return (
    <SiteChrome config={config}>
      <div className="mx-auto max-w-7xl w-full px-margin lg:px-margin-desktop py-space-lg lg:py-space-xl">
        <div className="max-w-3xl mb-6">
          <div className="flex items-center gap-1.5 mb-1">
            <span className="material-symbols-outlined text-[18px] text-secondary">
              menu_book
            </span>
            <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
              ClanRoots Household Register · {relatives.length} Households
            </span>
          </div>
          <h1 className="font-headline-lg text-headline-lg sm:text-display-hero text-primary tracking-tight">
            The {config.family.surname} Directory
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
