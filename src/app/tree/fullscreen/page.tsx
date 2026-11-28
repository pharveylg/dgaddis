import React from "react";
import { getSiteConfig } from "@/lib/db";
import { FullscreenTreeClient } from "@/components/FullscreenTreeClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Full Screen Clan Tree",
};

/**
 * Dedicated full-screen, landscape-forced view of the entire family tree.
 * Deliberately NOT wrapped in SiteChrome — no header, nav or footer, so the
 * canvas gets the whole display.
 */
export default async function FullscreenTreePage() {
  const config = await getSiteConfig();

  return (
    <FullscreenTreeClient
      initialTree={config.tree}
      branches={config.branches}
      gallery={config.gallery}
      surname={config.family.surname}
    />
  );
}
