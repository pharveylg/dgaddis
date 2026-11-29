import React from "react";
import { headers } from "next/headers";
import { CLAN_HEADER, isDemoSlug, toStorageSlug } from "@/lib/demo-clan";
import { SiteChrome } from "@/components/SiteChrome";
import { DemoReadOnlyNotice } from "@/components/DemoReadOnlyNotice";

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
  // The middleware resolved the address (/c/<slug>/edit) into a header. Reading
  // it here — rather than a cookie — means the edit gate and the pages it guards
  // always agree on which clan this is.
  const slug = toStorageSlug((await headers()).get(CLAN_HEADER));

  if (isDemoSlug(slug)) {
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
