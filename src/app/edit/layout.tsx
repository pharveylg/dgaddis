import React from "react";
import { getActiveClanSlugFromCookies } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";
import { DemoReadOnlyNotice } from "@/components/DemoReadOnlyNotice";
import { DEMO_CLAN_SLUG } from "@/lib/demo-clan";

export const dynamic = "force-dynamic";

/**
 * ── /edit/* ─────────────────────────────────────────────────────────────────
 *
 * The demo clan is read-only, and this is where that rule is enforced for the
 * whole edit surface. A layout runs BEFORE its page, so for the demo none of
 * the seven edit screens read the tree, the gallery, or the restore points —
 * the prompt replaces them. Hiding edit controls would have been enough
 * cosmetically and wrong in fact: the data would still be assembled and sent.
 *
 * Real clans pass straight through; each of their pages keeps whatever gate it
 * had (e.g. /edit/clan-map requires the passcode).
 */
export default async function EditLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const slug = await getActiveClanSlugFromCookies();

  if (slug === DEMO_CLAN_SLUG || slug === "default") {
    const { getSiteConfig } = await import("@/lib/db");
    const config = await getSiteConfig();
    return (
      <SiteChrome config={config}>
        <DemoReadOnlyNotice />
      </SiteChrome>
    );
  }

  return <>{children}</>;
}
