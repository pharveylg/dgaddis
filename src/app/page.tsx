import React from "react";
import { getSiteConfig, listRelatives } from "@/lib/db";
import { BranchSlug } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";
import { HomeLineageExperience } from "@/components/HomeLineageExperience";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [config, relatives] = await Promise.all([
    getSiteConfig(),
    listRelatives(),
  ]);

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
