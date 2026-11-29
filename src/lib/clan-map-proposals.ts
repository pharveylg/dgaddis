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

/**
 * A sweep compares every published clan against every other one, so it is the
 * most expensive thing this feature does and the easiest to trigger by
 * accident — a page reload must not mean a re-scan. Throttled per process; the
 * work is idempotent, so the worst case of skipping one is a delay, not a miss.
 */
const SWEEP_COOLDOWN_MS = 60_000;
const globalForSweep = globalThis as unknown as { clanSweepAt?: number };

export async function refreshLinkProposals(options?: {
  /** the clan whose data just changed; defaults to every published clan */
  forClanSlug?: string;
  /** set to sweep even when the cooldown has not expired */
  force?: boolean;
}): Promise<{ proposed: number; skipped: number; ran: boolean }> {
  const now = Date.now();
  const last = globalForSweep.clanSweepAt ?? 0;
  if (!options?.force && now - last < SWEEP_COOLDOWN_MS) {
    return { proposed: 0, skipped: 0, ran: false };
  }
  globalForSweep.clanSweepAt = now;

  const index = await getPublishedClanIndex();
  // nothing to compare until at least two clans have opted in
  if (index.length < 2) return { proposed: 0, skipped: 0, ran: true };

  const res = await proposeLinksFromBridges({
    onlyClanSlug: options?.forClanSlug,
    publishedIndex: index,
  });
  return { ...res, ran: true };
}
