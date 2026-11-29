import { getPublishedClanIndex, proposeLinksFromBridges } from "@/lib/clan-map-links";

/**
 * ── proposals, not facts ────────────────────────────────────────────────────
 *
 * The bridge detector is good at noticing that two clans MIGHT be connected.
 * It is not evidence, and it is certainly not consent. This module takes its
 * output and files it as a *pending proposal* — a request one clan can send and
 * only the other can accept.
 *
 * Two invariants:
 *   · it only ever reads PUBLISHED clans, so it can never use a hidden clan as
 *     a source of evidence;
 *   · it never writes to a link that has already been answered.
 */
export async function refreshLinkProposals(options?: {
  /** the clan whose data just changed; defaults to every published clan */
  forClanSlug?: string;
}): Promise<{ proposed: number; skipped: number }> {
  return proposeLinksFromBridges({
    onlyClanSlug: options?.forClanSlug,
    publishedIndex: await getPublishedClanIndex(),
  });
}
