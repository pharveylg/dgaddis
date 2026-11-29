import { NextRequest, NextResponse } from "next/server";
import {
  getAllClanConfigsForBridges,
  getActiveClanSlugFromCookies,
  getClanFoundersForMap,
  getClanOwnershipProfile,
  listPublishedClanSlugs,
} from "@/lib/db";
import { getPublication, listLinks } from "@/lib/clan-map";
import {
  computeGenerationDepthMap,
  formatClanName,
  normalizeClanSlug,
} from "@/lib/family";
import { isSessionUnlocked, verifySubmittedClanPasscode } from "@/lib/passcode";

export const dynamic = "force-dynamic";

/**
 * GET /api/clan-map/connections
 *
 * ── the private tier ────────────────────────────────────────────────────────
 *
 * Everything the Connections view needs, for the clan holding the passcode.
 * This is the only place the app hands out another family's names, and the
 * gate is the whole reason it is allowed to.
 *
 * What it will and will not say:
 *
 *   · published clans — name, place, headcount, and the family graph the
 *     exploded view draws. Publishing is the consent signal; there is no
 *     second "share my tree" switch, so this is the widest this can go.
 *   · unpublished clans — that one exists and that you are linked to it.
 *     No name, no place, no headcount, no tree. They cannot appear as a
 *     BRIDGE source either (detection never reads them), so the only way one
 *     reaches this list is if the two clans were already connected and the
 *     other side has since unpublished. Losing a name to a decision you
 *     already made is different from discovering one you never made.
 *
 * The public map remains seal-and-count only; see PublicClanLink.
 */

const MAX_GRAPH_PEOPLE = 150;

export interface ConnectionsPerson {
  id: string;
  fullName: string;
  initials: string;
  born: string;
  /** generation from the progenitor: 0 is the root generation */
  depth: number;
  /** joined the two clans — the person this whole view exists to point at */
  isConnector: boolean;
  photoUrl: string;
}

export interface ConnectionsCard {
  slug: string;
  published: boolean;
  /** published only — null for a clan that has not agreed to be named */
  displayName: string | null;
  place: string | null;
  memberCount: number | null;
  establishedYear: number | null;
  /** your own clan, before or after publishing */
  isYou: boolean;
  /** published only: the graph the exploded view draws, root first */
  root: ConnectionsPerson | null;
  people: ConnectionsPerson[];
  truncated: boolean;
  links: Array<{
    id: string;
    kind: "shared_member" | "intermarriage";
    status: "pending" | "confirmed" | "declined";
    proposedByYou: boolean;
    yourPerson: { id: string; fullName: string; born: string } | null;
    theirPerson: { id: string; fullName: string; born: string } | null;
  }>;
}

function initialsOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export async function GET(req: NextRequest) {
  const yourSlug = normalizeClanSlug(
    req.cookies.get("clanroots_active_clan")?.value ||
      (await getActiveClanSlugFromCookies())
  );

  // ── the gate ─────────────────────────────────────────────────────────────
  const headerCode = req.headers.get("x-family-passcode");
  const headerOk = headerCode
    ? (await verifySubmittedClanPasscode(yourSlug, headerCode)).ok
    : false;
  const unlocked = headerOk || (await isSessionUnlocked(yourSlug));

  if (!unlocked) {
    // a 403 with a reason, not an empty 200 that looks like "no connections"
    return NextResponse.json(
      {
        ok: false,
        code: "PASSCODE_REQUIRED",
        clanSlug: yourSlug,
        error: "Connections between clans are shown to the family, not to the public.",
      },
      { status: 403 }
    );
  }

  const [yourPub, allClans, publishedSlugs, links] = await Promise.all([
    getPublication(yourSlug),
    getAllClanConfigsForBridges(),
    listPublishedClanSlugs(),
    listLinks({ clanSlug: yourSlug }),
  ]);

  const published = new Set(publishedSlugs);
  const bySlug = new Map(allClans.map((c) => [c.slug, c]));

  // ── one card per clan, however many people connect you ───────────────────
  // The spec's first requirement: avoid duplicate cards when several family
  // members connect to the same clan. Grouping happens here so every consumer
  // (bell, switcher, connections view) inherits it.
  const grouped = new Map<string, ConnectionsCard>();

  const cardFor = async (otherSlug: string): Promise<ConnectionsCard | null> => {
    const existing = grouped.get(otherSlug);
    if (existing) return existing;

    const isYou = otherSlug === yourSlug;
    // Two different questions, and conflating them made an unpublished clan
    // report itself as published on its own card:
    //   · may I draw this clan's graph?  -> always yes for your own clan
    //   · is this clan on the public map? -> strictly the publication table
    const isPublished = published.has(otherSlug);
    const canExplode = isPublished || isYou;
    const cfg = bySlug.get(otherSlug);
    const profile = await getClanOwnershipProfile(otherSlug).catch(() => null);

    let displayName: string | null = null;
    let place: string | null = null;
    let memberCount: number | null = null;
    let establishedYear: number | null = null;
    let root: ConnectionsPerson | null = null;
    let people: ConnectionsPerson[] = [];
    let truncated = false;

    if (canExplode) {
      // your own clan is always explodable — it is your tree
      const pub = isYou ? null : await getPublication(otherSlug);
      // `cfg.name` is a bare surname ("Santos"); every other surface says
      // "The Santos Clan", so this one does too rather than showing the word
      // "Santos" in a slot labelled as a clan name.
      displayName =
        pub?.displayName ||
        formatClanName(cfg?.name || cfg?.config.family.surname) ||
        null;
      place = pub?.place || cfg?.config.family.origin || null;
      memberCount = profile?.memberCount ?? cfg?.config.tree.people.length ?? null;
      establishedYear =
        profile?.establishedYear ?? cfg?.config.family.establishedYear ?? null;

      if (cfg?.config.tree) {
        const tree = cfg.config.tree;
        const depths = computeGenerationDepthMap(tree);
        const rootUnion =
          tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];
        const rootId = rootUnion?.personAId || tree.people[0]?.id || "";

        const all = tree.people.slice(0, MAX_GRAPH_PEOPLE);
        truncated = tree.people.length > all.length;

        // ── whose face may this clan's graph draw? ───────────────────────────
        // Its FOUNDERS, and only for a clan that is on the public map. The
        // rule that makes the Clan Map safe is the same rule here: publishing
        // is the act that makes two faces public, and it does not make a
        // thirty-person family public along with them. Your own clan is exempt
        // because you are, definitionally, allowed to see your own people.
        const founders = !isYou && isPublished
          ? await getClanFoundersForMap(otherSlug).catch(() => [])
          : [];
        // Match on the FULL name, not the first name: two people in one tree
        // can share a first name, and giving the wrong person a founder's face
        // is worse than giving nobody a face.
        const founderNames = new Set(
          founders.map((f) => f.fullName.trim().toLowerCase()).filter(Boolean)
        );
        const faceFor = (p: (typeof tree.people)[number]) => {
          if (isYou) return p.photoUrl || "";
          const key = (p.fullName || "").trim().toLowerCase();
          if (!founderNames.has(key)) return "";
          return founders.find((f) => f.fullName.trim().toLowerCase() === key)?.photoUrl || "";
        };

        people = all.map((p) => ({
          id: p.id,
          fullName: p.fullName,
          initials: initialsOf(p.fullName),
          born: p.born || "",
          depth: depths.get(p.id) ?? 0,
          isConnector: false, // filled in below, once we know the evidence
          photoUrl: faceFor(p),
        }));

        const rootPerson = people.find((p) => p.id === rootId) || people[0] || null;
        root = rootPerson;
      }
    }

    const card: ConnectionsCard = {
      slug: otherSlug,
      published: isPublished,
      displayName,
      place,
      memberCount,
      establishedYear,
      isYou,
      root,
      people,
      truncated,
      links: [],
    };
    grouped.set(otherSlug, card);
    return card;
  };

  // your own clan always gets a card, even before anything connects it — the
  // view needs somewhere to draw your side of every bridge
  const yourCard = await cardFor(yourSlug);

  for (const link of links) {
    const otherSlug = link.clanA === yourSlug ? link.clanB : link.clanA;
    const card = await cardFor(otherSlug);
    if (!card) continue;

    // `a` should be clanA's person, but rows written before lib/clan-map's
    // side-normalisation existed kept proposal order instead. Resolve each id
    // against the two clans' actual member lists rather than trusting the
    // slot, so old rows and new ones both point at the right people.
    const aCfg = bySlug.get(link.clanA);
    const bCfg = bySlug.get(link.clanB);
    const inClanA = (id: string) =>
      Boolean(aCfg?.config.tree.people.some((p) => p.id === id));
    const inClanB = (id: string) =>
      Boolean(bCfg?.config.tree.people.some((p) => p.id === id));

    for (const e of link.evidence) {
      // decide which end is which by membership, falling back to the slot
      let aIsClanA = inClanA(e.aPersonId);
      if (!aIsClanA && !inClanB(e.aPersonId)) aIsClanA = true; // unknown: trust the slot
      const aEnd = { id: e.aPersonId, fullName: e.aFullName, born: e.aBorn };
      const bEnd = { id: e.bPersonId, fullName: e.bFullName, born: e.bBorn };
      const clanAEnd = aIsClanA ? aEnd : bEnd;
      const clanBEnd = aIsClanA ? bEnd : aEnd;

      const mine = link.clanA === yourSlug ? clanAEnd : clanBEnd;
      const theirs = link.clanA === yourSlug ? clanBEnd : clanAEnd;

      card.links.push({
        id: link.id,
        kind: link.kind,
        status: link.status,
        proposedByYou: link.proposedBy === yourSlug,
        yourPerson: mine.id ? mine : null,
        // never hand out a person from a clan that has not published
        theirPerson: card.published && theirs.id ? theirs : null,
      });

      // Highlight BOTH ends of the bridge, each on its own clan's graph:
      // `mine` is an id from your tree, `theirs` an id from the card's tree.
      // Flagging only "mine" (as the first version did) highlighted nothing,
      // because your person is never in the other clan's people list.
      const yourNode = yourCard?.people.find((p) => p.id === mine.id);
      if (yourNode) yourNode.isConnector = true;
      const theirNode = card.people.find((p) => p.id === theirs.id);
      if (theirNode) theirNode.isConnector = true;
    }
  }

  const cards = Array.from(grouped.values()).sort((a, b) => {
    if (a.published !== b.published) return a.published ? -1 : 1;
    return b.links.length - a.links.length;
  });

  // ── the system total, for the private tier only ──────────────────────────
  // NOT on the public map: total − published would let anyone count every
  // family that has not opted in, which is the number publication hides.
  const unpublishedCount = allClans.filter((c) => !published.has(c.slug)).length;

  return NextResponse.json({
    ok: true,
    yourClan: {
      slug: yourSlug,
      published: Boolean(yourPub?.published),
      displayName: yourPub?.displayName || null,
    },
    totals: {
      clans: allClans.length,
      published: publishedSlugs.length,
      unpublished: unpublishedCount,
    },
    cards,
  });
}
