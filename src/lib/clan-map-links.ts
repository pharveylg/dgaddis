import { detectCrossClanBridges } from "./family";
import { getSiteConfig } from "./db";
import { upsertProposedLink } from "./clan-map";

/**
 * ── turning name matches into requests ──────────────────────────────────────
 *
 * `detectCrossClanBridges` compares one clan's names against others and returns
 * matches. Left alone that produces *claims*. Here each claim becomes a PENDING
 * request carrying the evidence it was based on, so the family on the other end
 * can look at the two names and decide.
 *
 * The gate that matters: `publishedIndex` is the list of clans that have opted
 * in. Nothing outside it is loaded, compared against, or named — so a clan that
 * has not published cannot be discovered through a proposal either.
 */

export interface PublishedIndexEntry {
  slug: string;
  displayName: string;
}

export async function getPublishedClanIndex(): Promise<PublishedIndexEntry[]> {
  const { getClanMapPayload } = await import("./clan-map");
  const payload = await getClanMapPayload();
  return payload.clans.map((c) => ({ slug: c.slug, displayName: c.displayName }));
}

export async function proposeLinksFromBridges(input: {
  publishedIndex: PublishedIndexEntry[];
  onlyClanSlug?: string;
}): Promise<{ proposed: number; skipped: number }> {
  const published = input.publishedIndex;
  if (published.length < 2) return { proposed: 0, skipped: 0 };

  const targets = input.onlyClanSlug
    ? published.filter((c) => c.slug === input.onlyClanSlug)
    : published;
  if (!targets.length) return { proposed: 0, skipped: 0 };

  let proposed = 0;
  let skipped = 0;

  for (const mine of targets) {
    // only published clans are ever loaded: an unpublished clan's config never
    // enters this loop, so it can never show up in a proposal
    const myCfg = await getSiteConfig(mine.slug).catch(() => null);
    if (!myCfg) continue;

    const others: Array<{
      slug: string;
      name: string;
      config: { family: typeof myCfg.family; tree: typeof myCfg.tree };
    }> = [];
    for (const other of published) {
      if (other.slug === mine.slug) continue;
      const cfg = await getSiteConfig(other.slug).catch(() => null);
      if (!cfg) continue;
      others.push({
        slug: other.slug,
        name: other.displayName,
        config: { family: cfg.family, tree: cfg.tree },
      });
    }
    if (!others.length) continue;

    const matches = detectCrossClanBridges(
      mine.slug,
      { family: myCfg.family, tree: myCfg.tree },
      others
    );

    // collapse the per-person hits into one request per (other clan, kind),
    // carrying up to three pieces of evidence
    const grouped = new Map<
      string,
      Array<{ aPersonId: string; aFullName: string; aBorn: string; bPersonId: string; bFullName: string; bBorn: string }>
    >();
    const kinds = new Map<string, "shared_member" | "intermarriage">();
    for (const m of matches) {
      const kind = m.matchType === "exact_member" ? "shared_member" : "intermarriage";
      const key = `${m.remoteClanSlug}::${kind}`;
      kinds.set(key, kind);
      const list = grouped.get(key) ?? [];
      if (list.length < 3) {
        list.push({
          aPersonId: m.localPersonId,
          aFullName: m.localFullName,
          aBorn: m.localBorn,
          bPersonId: m.remotePersonId,
          bFullName: m.remoteFullName,
          bBorn: m.remoteBorn,
        });
      }
      grouped.set(key, list);
    }

    for (const [key, evidence] of grouped) {
      const otherSlug = key.split("::")[0];
      const kind = kinds.get(key)!;
      const res = await upsertProposedLink({
        a: mine.slug,
        b: otherSlug,
        kind,
        evidence,
        proposedBy: mine.slug,
      });
      if (res) proposed++;
      else skipped++;
    }
  }

  return { proposed, skipped };
}
