import React from "react";
import { getSiteConfig, listRelatives, resolveActiveClanSlug } from "@/lib/db";
import { BranchSlug } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { HomeLineageExperience } from "@/components/HomeLineageExperience";
import { RootLandingClient } from "@/components/RootLandingClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [slug, config, relatives] = await Promise.all([
    resolveActiveClanSlug(),
    getSiteConfig(),
    listRelatives(),
  ]);

  if (slug === "default") {
    return (
      <SiteChrome config={config}>
        <RootLandingClient />
      </SiteChrome>
    );
  }

  const branchHouseholdCounts: Record<BranchSlug, number> = {
    daniel: 0,
    miriam: 0,
    caleb: 0,
    grace: 0,
  };
  for (const rel of relatives) {
    if (branchHouseholdCounts[rel.branch] !== undefined) {
      branchHouseholdCounts[rel.branch] += 1;
    }
  }

  return (
    <SiteChrome config={config}>
      <HomeLineageExperience
        config={config}
        householdCount={relatives.length}
        branchHouseholdCounts={branchHouseholdCounts}
      />
    </SiteChrome>
  );
}
