import React from "react";
import { getSiteConfig, getActiveClanSlugFromCookies } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { ClanConnectionsClient } from "@/components/ClanConnectionsClient";
import { isSessionUnlocked } from "@/lib/passcode";

export const dynamic = "force-dynamic";

export const metadata = { title: "Connected Clans" };

/**
 * /clan-map/connections — who links this family to which clan.
 *
 * The page renders the client either way: locked, it shows the passcode ask
 * and fetches nothing; unlocked, the client calls the gated API itself so the
 * data is never baked into the HTML sent to an anonymous visitor.
 */
export default async function ConnectionsPage() {
  const [config, slug] = await Promise.all([
    getSiteConfig(),
    getActiveClanSlugFromCookies(),
  ]);
  const unlocked = await isSessionUnlocked(slug);

  return (
    <SiteChrome config={config}>
      <ClanConnectionsClient initial={null} passcodeRequired={unlocked} />
    </SiteChrome>
  );
}
