import crypto from "crypto";
import { Pool } from "pg";
import {
  ClanLink,
  ClanLinkEvidence,
  ClanLinkKind,
  ClanLinkStatus,
  ClanMapPayload,
  ClanStub,
  PublicClanLink,
} from "./family";
import { matchChildSignatures, matchSignatures, nameSignature } from "./person-match";
import {
  getClanFoundersForMap,
  getClanOwnershipProfile,
  getDbPool,
  type ClanOwnershipProfile,
} from "./db";

/**
 * ── the Clan Map's server side ──────────────────────────────────────────────
 *
 * Two rules govern this file, and both exist to stop a leak rather than to
 * shape a feature:
 *
 *   1. THE PUBLIC READ CANNOT SEE A PRIVATE CLAN. Everything that answers a
 *      public request is built from `clan_publication`. It never enumerates
 *      `clan_spaces`, so an unpublished clan cannot be inferred from a list,
 *      a count, or a join.
 *
 *   2. A LINK IS NOT A LINK UNTIL BOTH ENDS SAY SO. The bridge detector is
 *      allowed to PROPOSE (that is what stores evidence on a pending record),
 *      but only `confirmed` rows ever reach a payload.
 */

export interface PublicationRecord {
  clanSlug: string;
  published: boolean;
  displayName: string;
  place: string;
  publishedAt: string;
}

const ACCENTS = ["#e09b28", "#7c5cd6", "#3fa165", "#d4568f", "#2a9d8f"];
/** stable per-clan accent, so a clan keeps its colour between visits */
const accentFor = (slug: string) => {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return ACCENTS[h % ACCENTS.length];
};

const initialOf = (name: string) =>
  (name.replace(/^the\s+/i, "").trim()[0] || "?").toUpperCase();

// ── tables ──────────────────────────────────────────────────────────────────

async function ensureClanMapPg(pool: Pool) {
  const g = globalThis as unknown as { clanMapSchemaDone?: boolean };
  if (g.clanMapSchemaDone) return;
  const client = await pool.connect();
  try {
    await client.query("SELECT pg_advisory_lock(728192802)");
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS clan_publication (
          clan_slug    TEXT PRIMARY KEY,
          published    BOOLEAN NOT NULL DEFAULT FALSE,
          display_name TEXT NOT NULL DEFAULT '',
          place        TEXT NOT NULL DEFAULT '',
          published_at TIMESTAMPTZ
        );
      `);
    } catch (err) {
      if (!/already exists|duplicate/i.test(String(err))) throw err;
    }
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS clan_link (
          id           TEXT PRIMARY KEY,
          clan_a       TEXT NOT NULL,
          clan_b       TEXT NOT NULL,
          kind         TEXT NOT NULL,
          evidence     JSONB NOT NULL DEFAULT '[]'::jsonb,
          status       TEXT NOT NULL DEFAULT 'pending',
          proposed_by  TEXT NOT NULL,
          created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          confirmed_at TIMESTAMPTZ,
          UNIQUE (clan_a, clan_b, kind)
        );
      `);
      await client.query(
        `CREATE INDEX IF NOT EXISTS idx_clan_link_b ON clan_link (clan_b);`
      );
    } catch (err) {
      if (!/already exists|duplicate/i.test(String(err))) throw err;
    }
    g.clanMapSchemaDone = true;
  } finally {
    await client.query("SELECT pg_advisory_unlock(728192802)").catch(() => {});
    client.release();
  }
}

function isPgPool(pool: unknown): pool is Pool {
  return Boolean(pool) && typeof (pool as Pool).query === "function";
}

export { isPgPool };

// ── publication ─────────────────────────────────────────────────────────────

/** the owner-facing row, including drafts. Never served to the public. */
export async function getPublication(
  clanSlug: string
): Promise<PublicationRecord | null> {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    await ensureClanMapPg(pool);
    const res = await pool.query(
      `SELECT clan_slug, published, display_name, place, published_at
         FROM clan_publication WHERE clan_slug = $1 LIMIT 1`,
      [clanSlug]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      clanSlug: String(row.clan_slug),
      published: Boolean(row.published),
      displayName: String(row.display_name || ""),
      place: String(row.place || ""),
      publishedAt: row.published_at ? new Date(row.published_at).toISOString() : "",
    };
  }
  const store = await readMapStore();
  const row = store.publications[clanSlug];
  return row ? { ...row } : null;
}

export async function setPublication(input: {
  clanSlug: string;
  published: boolean;
  displayName: string;
  place: string;
}): Promise<PublicationRecord> {
  const clean: PublicationRecord = {
    clanSlug: input.clanSlug,
    published: Boolean(input.published),
    displayName: input.displayName.trim(),
    place: input.place.trim(),
    publishedAt: input.published ? new Date().toISOString() : "",
  };
  const pool = getDbPool();
  if (isPgPool(pool)) {
    await ensureClanMapPg(pool);
    await pool.query(
      `INSERT INTO clan_publication (clan_slug, published, display_name, place, published_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (clan_slug) DO UPDATE
         SET published = $2, display_name = $3, place = $4,
             published_at = CASE WHEN $2 THEN COALESCE(clan_publication.published_at, NOW())
                                 ELSE NULL END`,
      [
        clean.clanSlug,
        clean.published,
        clean.displayName,
        clean.place,
        clean.published ? new Date().toISOString() : null,
      ]
    );
    const again = await getPublication(clean.clanSlug);
    return again ?? clean;
  }
  const store = await readMapStore();
  store.publications[clean.clanSlug] = clean;
  await writeMapStore(store);
  return clean;
}

/**
 * The clan's own public stub.
 *
 * Built from the PUBLICATION row plus a count — never from `config`. If a clan
 * has not published, this returns null and the caller 404s.
 */
/**
 * Build the public stub for ONE published clan.
 *
 * The early return below is the privacy boundary in miniature: no publication
 * row, no stub — and therefore no founders, because the founders are read on
 * the far side of that check.
 */
async function stubFor(clanSlug: string): Promise<ClanStub | null> {
  const pub = await getPublication(clanSlug);
  if (!pub || !pub.published || !pub.displayName) return null;
  const profile = await getClanOwnershipProfile(clanSlug);
  if (!profile) return null;

  // Founders are read only after publication is established. If this were
  // above the guard, the map would be assembling faces for clans nobody has
  // agreed to show.
  //
  // `fullName` is deliberately not copied into the stub. It exists so the
  // passcode-gated connections view can match a founder to their tree entry;
  // the public map publishes first names, and this is where that stays true.
  const founders = (await getClanFoundersForMap(clanSlug)).map((f) => ({
    name: f.name,
    photoUrl: f.photoUrl,
    initial: f.initial,
  }));

  return {
    slug: clanSlug,
    displayName: pub.displayName,
    surname: profile.surname,
    place: pub.place,
    establishedYear: profile.establishedYear,
    memberCount: profile.memberCount,
    accent: accentFor(clanSlug),
    emblem: "seal",
    initial: initialOf(pub.displayName || profile.surname || clanSlug),
    publishedAt: pub.publishedAt,
    progenitors: founders,
  };
}

/**
 * ── THE PUBLIC READ ────────────────────────────────────────────────────────
 *
 * Everything the Clan Map shows. Note the shape of the query: it starts at
 * `clan_publication`, not at the clan table. A clan that never opted in is not
 * filtered out of this result — it was never a candidate for it.
 */
export async function getClanMapPayload(opts?: {
  /** the caller's own clan: only used to mark "you are here", never to widen */
  viewerSlug?: string;
}): Promise<ClanMapPayload> {
  // Every look at the Clan Map re-checks for connections, so a clan that
  // published BEFORE its counterpart existed still gets its request filed when
  // that counterpart arrives. Throttled inside refreshLinkProposals (the sweep
  // is owned by lib/clan-map-proposals to keep the privacy boundary in one
  // place), and it can only ever add PENDING rows — it cannot draw a line.
  //
  // The sweep compares every clan with every other, so it must not hold up the
  // page: it runs after the response is sent (or in the background outside a
  // request). The map shows the proposals from the previous sweep, which are
  // only ever pending and never draw a line.
  const sweep = async () => {
    const { refreshLinkProposals } = await import("./clan-map-proposals");
    await refreshLinkProposals().catch(() => {});
  };
  try {
    const { after } = await import("next/server");
    after(sweep);
  } catch {
    void sweep();
  }

  const publishedSlugs = await listPublishedSlugs();
  if (!publishedSlugs.length) return { clans: [], links: [] };

  const clans = (await Promise.all(publishedSlugs.map((slug) => stubFor(slug)))).filter(
    (s): s is ClanStub => s !== null
  );
  const live = new Set(clans.map((c) => c.slug));

  const confirmed = (await listLinks()).filter(
    (l) =>
      l.status === "confirmed" && live.has(l.clanA) && live.has(l.clanB)
  );

  // Names stop here. A confirmed link is public; the people in it are not.
  const links: PublicClanLink[] = confirmed.map((l) => ({
    id: l.id,
    clanA: l.clanA,
    clanB: l.clanB,
    kind: l.kind,
    status: l.status,
    evidenceCount: l.evidence.length,
    createdAt: l.confirmedAt || l.createdAt,
    confirmedAt: l.confirmedAt,
  }));

  void opts;
  return { clans, links };
}

/**
 * Slugs + display names of clans that have opted in.
 *
 * Deliberately NOT derived from `getClanMapPayload`: that function triggers the
 * bridge sweep, and the sweep asks for this index. Routing one through the
 * other would work only for as long as the throttle happened to swallow the
 * recursion — a coincidence, not a design.
 */
export async function getPublishedClanIndexFromStore(): Promise<
  Array<{ slug: string; displayName: string }>
> {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    await ensureClanMapPg(pool);
    const res = await pool.query(
      `SELECT clan_slug, display_name FROM clan_publication
        WHERE published = TRUE AND display_name <> ''
        ORDER BY clan_slug`
    );
    return res.rows.map((r) => ({
      slug: String(r.clan_slug),
      displayName: String(r.display_name),
    }));
  }
  const store = await readMapStore();
  return Object.values(store.publications)
    .filter((p) => p.published && p.displayName)
    .sort((a, b) => a.clanSlug.localeCompare(b.clanSlug))
    .map((p) => ({ slug: p.clanSlug, displayName: p.displayName }));
}

async function listPublishedSlugs(): Promise<string[]> {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    await ensureClanMapPg(pool);
    const res = await pool.query(
      `SELECT clan_slug FROM clan_publication
        WHERE published = TRUE AND display_name <> ''
        ORDER BY clan_slug`
    );
    return res.rows.map((r) => String(r.clan_slug));
  }
  const store = await readMapStore();
  return Object.values(store.publications)
    .filter((p) => p.published && p.displayName)
    .map((p) => p.clanSlug)
    .sort();
}

// ── links ───────────────────────────────────────────────────────────────────

const pairKey = (a: string, b: string, kind: ClanLinkKind) =>
  [a, b].sort().join("::") + "::" + kind;

export async function listLinks(filter?: {
  clanSlug?: string;
}): Promise<ClanLink[]> {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    await ensureClanMapPg(pool);
    const res = filter?.clanSlug
      ? await pool.query(
          `SELECT * FROM clan_link WHERE clan_a = $1 OR clan_b = $1 ORDER BY created_at DESC`,
          [filter.clanSlug]
        )
      : await pool.query(`SELECT * FROM clan_link ORDER BY created_at DESC`);
    return res.rows.map(pgRowToLink);
  }
  const store = await readMapStore();
  const all = Object.values(store.links);
  const out = filter?.clanSlug
    ? all.filter((l) => l.clanA === filter.clanSlug || l.clanB === filter.clanSlug)
    : all;
  return out.map((l) => ({ ...l, evidence: [...l.evidence] }));
}

function pgRowToLink(row: Record<string, unknown>): ClanLink {
  return {
    id: String(row.id),
    clanA: String(row.clan_a),
    clanB: String(row.clan_b),
    kind: String(row.kind) as ClanLinkKind,
    status: String(row.status) as ClanLinkStatus,
    evidence: (row.evidence as ClanLinkEvidence[]) ?? [],
    proposedBy: String(row.proposed_by),
    createdAt: row.created_at ? new Date(row.created_at as string).toISOString() : "",
    confirmedAt: row.confirmed_at
      ? new Date(row.confirmed_at as string).toISOString()
      : "",
  };
}

/**
 * Record a PROPOSAL. This is the only thing inference is allowed to do.
 *
 * Idempotent by (pair, kind): re-running the detector on a later edit refreshes
 * the evidence but never resurrects a declined link and never overwrites a
 * confirmation.
 */
export async function upsertProposedLink(input: {
  a: string;
  b: string;
  kind: ClanLinkKind;
  evidence: ClanLinkEvidence[];
  proposedBy: string;
}): Promise<ClanLink | null> {
  const [clanA, clanB] = [input.a, input.b].sort();
  if (clanA === clanB) return null;

  // The pair is stored in alphabetical order, so the evidence has to follow it.
  // Without this, `evidence.a` is whichever clan happened to propose, which is
  // only the same as `clanA` half the time — and every reader that trusts the
  // convention then highlights the wrong person.
  const evidence = input.a === clanA ? input.evidence : input.evidence.map((e) => ({
    aPersonId: e.bPersonId,
    aFullName: e.bFullName,
    aBorn: e.bBorn,
    bPersonId: e.aPersonId,
    bFullName: e.aFullName,
    bBorn: e.aBorn,
  }));

  const key = pairKey(clanA, clanB, input.kind);
  const existing = (await listLinks()).find(
    (l) => pairKey(l.clanA, l.clanB, l.kind) === key
  );
  if (existing) {
    // never touch a decision; only keep the evidence fresh while it is pending
    if (existing.status !== "pending") return existing;
    existing.evidence = evidence;
    await persistLink(existing);
    return existing;
  }
  const fresh: ClanLink = {
    id: `lk_${crypto.randomBytes(6).toString("hex")}`,
    clanA,
    clanB,
    kind: input.kind,
    status: "pending",
    evidence,
    proposedBy: input.proposedBy,
    createdAt: new Date().toISOString(),
    confirmedAt: "",
  };
  await persistLink(fresh);
  return fresh;
}

async function persistLink(link: ClanLink) {
  const pool = getDbPool();
  if (isPgPool(pool)) {
    await ensureClanMapPg(pool);
    await pool.query(
      `INSERT INTO clan_link (id, clan_a, clan_b, kind, evidence, status, proposed_by, created_at, confirmed_at)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9)
       ON CONFLICT (clan_a, clan_b, kind) DO UPDATE
         SET evidence = $5::jsonb, status = $6, confirmed_at = $9`,
      [
        link.id,
        link.clanA,
        link.clanB,
        link.kind,
        JSON.stringify(link.evidence),
        link.status,
        link.proposedBy,
        link.createdAt || new Date().toISOString(),
        link.confirmedAt || null,
      ]
    );
    return;
  }
  const store = await readMapStore();
  const idx = Object.values(store.links).findIndex(
    (l) => pairKey(l.clanA, l.clanB, l.kind) === pairKey(link.clanA, link.clanB, link.kind)
  );
  if (idx >= 0) {
    const old = Object.values(store.links)[idx];
    store.links[old.id] = { ...link, id: old.id };
  } else {
    store.links[link.id] = link;
  }
  await writeMapStore(store);
}

/**
 * Answer a proposal.
 *
 * `confirmed` is set only when the answering clan is the one that did NOT
 * propose it. A clan cannot walk its own guess onto the public map.
 */
export async function answerLink(input: {
  id: string;
  clanSlug: string;
  accept: boolean;
}): Promise<ClanLink | null> {
  const links = await listLinks();
  const link = links.find((l) => l.id === input.id);
  if (!link) return null;
  if (link.clanA !== input.clanSlug && link.clanB !== input.clanSlug) return null;
  if (link.proposedBy === input.clanSlug) {
    throw new Error("A link must be answered by the other clan.");
  }
  link.status = input.accept ? "confirmed" : "declined";
  link.confirmedAt = input.accept ? new Date().toISOString() : "";
  await persistLink(link);
  return link;
}

// ── storage off Postgres ────────────────────────────────────────────────────
//
// The project already mirrors every table into data/local-db.json so the app
// runs with no DATABASE_URL. This keeps that promise rather than introducing a
// second storage convention.

interface MapStoreShape {
  publications: Record<string, PublicationRecord>;
  links: Record<string, ClanLink>;
}

const MAP_STORE_FILE = () => {
  // resolved lazily so tests can point it elsewhere
  return process.env.CLAN_MAP_STORE_FILE || "";
};

const globalForMap = globalThis as unknown as { clanMapStore?: MapStoreShape };

function mapStoreFromEnv(): MapStoreShape | null {
  const file = MAP_STORE_FILE();
  if (!file) return null;
  return globalForMap.clanMapStore ?? { publications: {}, links: {} };
}

async function readMapStore(): Promise<MapStoreShape> {
  const inMemory = mapStoreFromEnv();
  if (inMemory) return inMemory;

  // fall back to the same local-db.json the rest of the app uses
  const fs = await import("fs/promises");
  const path = await import("path");
  const file = path.join(process.cwd(), "data", "clan-map.json");
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw) as MapStoreShape;
    return {
      publications: parsed.publications ?? {},
      links: parsed.links ?? {},
    };
  } catch {
    return { publications: {}, links: {} };
  }
}

async function writeMapStore(store: MapStoreShape): Promise<void> {
  const inMemory = mapStoreFromEnv();
  if (inMemory) {
    globalForMap.clanMapStore = store;
    return;
  }
  const fs = await import("fs/promises");
  const path = await import("path");
  const dir = path.join(process.cwd(), "data");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, "clan-map.json"),
    JSON.stringify(store, null, 2),
    "utf8"
  );
}

export type { ClanOwnershipProfile };

export interface PublishedMemberNode {
  id: string;
  clanSlug: string;
  clanName: string;
  label: string;
  isFounder: boolean;
  /** true when this one node stands for the same person in two or more clans */
  isBridge?: boolean;
  /** every clan this person appears in (more than one for a merged node) */
  clans: Array<{ slug: string; name: string }>;
  /** "confirmed": both families accepted the link. "possible": matched on full name + birth year only. */
  matchState: "confirmed" | "possible";
  photoUrl: string;
  initial: string;
  accent: string;
}

export interface PublishedMemberEdge {
  source: string;
  target: string;
  kind: "blood" | "marriage" | "bridge";
}

export interface PublishedMemberGraphPayload {
  nodes: PublishedMemberNode[];
  edges: PublishedMemberEdge[];
}

/**
 * Builds the Obsidian-style member network for all PUBLISHED clans only.
 * Unpublished clans are never touched. Only founders carry photos; all other
 * members show initials + short display label.
 */
export async function getPublishedClanMemberGraphs(
  payload: ClanMapPayload
): Promise<PublishedMemberGraphPayload> {
  const { getSiteConfig } = await import("./db");
  const nodes: PublishedMemberNode[] = [];
  const edges: PublishedMemberEdge[] = [];
  const nodeIds = new Set<string>();
  // listLinks() reads Postgres in production. This used to read the local JSON
  // file directly, which does not exist on Vercel — so no confirmed link was ever
  // seen there and nothing merged.
  const allLinks = await listLinks();
  const publishedSet = new Set(payload.clans.map((c) => c.slug));

  // ── merging one person who appears in several clans into ONE node ──────────
  //
  // Union-find over `clan::personId`. A merged node is how the map shows that
  // two clans share a member, i.e. how they may be connected.
  //
  // Basis for "same person" is the FULL NAME plus BIRTH YEAR (see person-match.ts);
  // nicknames and first names alone are never used. Two guards keep a merge from
  // inventing a person: two records from the SAME clan are never merged, and
  // weak matches (a birth year missing) only merge once the clans are linked.
  const parent = new Map<string, string>();
  const clansOfRoot = new Map<string, Set<string>>();
  const clanOf = (raw: string) => raw.split("::")[0];
  const find = (x: string): string => {
    const p = parent.get(x);
    if (!p || p === x) return x;
    const root = find(p);
    parent.set(x, root);
    return root;
  };
  const clansOf = (root: string) =>
    clansOfRoot.get(root) ?? new Set([clanOf(root)]);
  const union = (a: string, b: string): boolean => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    const ca = clansOf(ra);
    const cb = clansOf(rb);
    for (const c of cb) if (ca.has(c)) return false; // would merge two people of one clan
    parent.set(rb, ra);
    clansOfRoot.set(ra, new Set([...ca, ...cb]));
    return true;
  };

  // load every published clan's tree once
  const clanConfigs = new Map<string, Awaited<ReturnType<typeof getSiteConfig>>>();
  const loaded = await Promise.all(
    payload.clans.map(async (clan) => ({
      slug: clan.slug,
      cfg: await getSiteConfig(clan.slug).catch(() => null),
    }))
  );
  for (const { slug, cfg } of loaded) {
    if (cfg?.tree?.people?.length) clanConfigs.set(slug, cfg);
  }

  const pairOf = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  // 1. confirmed links: the evidence people the two families agreed on
  const confirmedClanPairs = new Set<string>();
  const confirmedIds = new Set<string>(); // raw ids both families confirmed
  for (const link of allLinks) {
    if (
      link.status !== "confirmed" ||
      !publishedSet.has(link.clanA) ||
      !publishedSet.has(link.clanB)
    ) {
      continue;
    }
    confirmedClanPairs.add(pairOf(link.clanA, link.clanB));
    // Only a SHARED MEMBER link says "these two records are one person". An
    // intermarriage link's evidence pairs two different people (e.g. a surname
    // match), and merging them would fuse two individuals into one.
    if (link.kind !== "shared_member") continue;
    for (const ev of link.evidence || []) {
      const a = `${link.clanA}::${ev.aPersonId}`;
      const b = `${link.clanB}::${ev.bPersonId}`;
      confirmedIds.add(a);
      confirmedIds.add(b);
      union(a, b);
    }
  }

  // 2. full name + birth year across every pair of published clans
  type Entry = { clan: string; raw: string; sig: NonNullable<ReturnType<typeof nameSignature>> };
  const byFirstName = new Map<string, Entry[]>();
  for (const [slug, cfg] of clanConfigs) {
    for (const p of cfg.tree.people) {
      const sig = nameSignature(p);
      if (!sig) continue;
      const list = byFirstName.get(sig.first) ?? [];
      list.push({ clan: slug, raw: `${slug}::${p.id}`, sig });
      byFirstName.set(sig.first, list);
    }
  }
  const strongPairs = new Set<string>(); // clan pairs with at least one strong shared member
  const weakCandidates: Array<[Entry, Entry]> = [];
  for (const list of byFirstName.values()) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (a.clan === b.clan) continue;
        const m = matchSignatures(a.sig, b.sig);
        if (m === "strong") {
          if (union(a.raw, b.raw)) strongPairs.add(pairOf(a.clan, b.clan));
        } else if (m === "weak") {
          weakCandidates.push([a, b]);
        }
      }
    }
  }
  for (const [a, b] of weakCandidates) {
    // no birth year to confirm it: only when the families are already linked
    if (confirmedClanPairs.has(pairOf(a.clan, b.clan))) union(a.raw, b.raw);
  }

  // 3. propagate to the children of merged parents: if two clans share a couple,
  //    their children with the same full name (a year may be missing, since the
  //    shared parents already vouch for them) are the same children.
  const trustedPairs = new Set([...confirmedClanPairs, ...strongPairs]);
  if (trustedPairs.size > 0) {
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      const kids = new Map<string, Array<Entry>>();
      for (const [slug, cfg] of clanConfigs) {
        const peopleById = new Map(cfg.tree.people.map((p) => [p.id, p]));
        for (const u of cfg.tree.unions || []) {
          for (const parentId of [u.personAId, u.personBId]) {
            if (!parentId) continue;
            const pRoot = find(`${slug}::${parentId}`);
            if (clansOf(pRoot).size < 2) continue; // parent not shared
            for (const cid of u.childrenIds || []) {
              const child = peopleById.get(cid);
              const sig = child ? nameSignature(child) : null;
              if (!sig) continue;
              const key = pRoot;
              const arr = kids.get(key) ?? [];
              arr.push({ clan: slug, raw: `${slug}::${cid}`, sig });
              kids.set(key, arr);
            }
          }
        }
      }
      for (const arr of kids.values()) {
        for (let i = 0; i < arr.length; i++) {
          for (let j = i + 1; j < arr.length; j++) {
            const a = arr[i];
            const b = arr[j];
            if (a.clan === b.clan || !trustedPairs.has(pairOf(a.clan, b.clan))) continue;
            if (matchChildSignatures(a.sig, b.sig) && union(a.raw, b.raw)) changed = true;
          }
        }
      }
      if (!changed) break;
    }
  }
  // end merging

  const nodeById = new Map<string, PublishedMemberNode>();
  const edgeKeys = new Set<string>();
  const pushEdge = (source: string, target: string, kind: "blood" | "marriage") => {
    const s = find(source);
    const t = find(target);
    if (!s || !t || s === t) return;
    const key = `${kind}:${s < t ? `${s}|${t}` : `${t}|${s}`}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ source: s, target: t, kind });
  };

  for (const clan of payload.clans) {
    const cfg = clanConfigs.get(clan.slug);
    if (!cfg?.tree?.people?.length) continue;

    const founders = await getClanFoundersForMap(clan.slug);
    const founderByFull = new Map(
      founders.map((f) => [f.fullName.trim().toLowerCase(), f])
    );

    const nid = (pid: string) => `${clan.slug}::${pid}`;

    for (const p of cfg.tree.people) {
      const rawId = nid(p.id);
      const id = find(rawId);

      const fullKey = (p.fullName || "").trim().toLowerCase();
      const founderHit = founderByFull.get(fullKey);
      const label =
        (p.nickname || "").trim() ||
        (p.fullName || "").trim().split(/\s+/)[0] ||
        "?";

      // a node that stands for people in 2+ clans is how the map shows a shared member
      const isBridge = clansOf(id).size > 1;
      const photoUrl =
        founderHit?.photoUrl || (isBridge ? (p.photoUrl || "").trim() : "");

      const existing = nodeById.get(id);
      if (existing) {
        if (founderHit) existing.isFounder = true;
        if (isBridge) existing.isBridge = true;
        if (!existing.photoUrl && photoUrl) existing.photoUrl = photoUrl;
        if (!existing.clanName.includes(clan.displayName)) {
          existing.clanName = `${existing.clanName} · ${clan.displayName}`;
        }
        if (!existing.clans.some((c) => c.slug === clan.slug)) {
          existing.clans.push({ slug: clan.slug, name: clan.displayName });
        }
      } else {
        const node: PublishedMemberNode = {
          id,
          clanSlug: clan.slug,
          clanName: clan.displayName,
          label,
          isFounder: Boolean(founderHit),
          isBridge,
          photoUrl,
          initial: label.slice(0, 1).toUpperCase(),
          accent: clan.accent,
          clans: [{ slug: clan.slug, name: clan.displayName }],
          matchState: "possible",
        };
        nodeById.set(id, node);
        nodeIds.add(id);
        nodes.push(node);
      }
    }

    for (const u of cfg.tree.unions || []) {
      const a = u.personAId ? nid(u.personAId) : "";
      const b = u.personBId ? nid(u.personBId) : "";
      if (a && b && nodeIds.has(find(a)) && nodeIds.has(find(b))) {
        pushEdge(a, b, "marriage");
      }
      for (const cid of u.childrenIds || []) {
        const c = nid(cid);
        if (!nodeIds.has(find(c))) continue;
        if (a && nodeIds.has(find(a))) pushEdge(a, c, "blood");
        if (b && nodeIds.has(find(b))) pushEdge(b, c, "blood");
      }
    }
  }

  // Full names and birth years decide who is the same person, but they stay on the
  // server: this payload is public, and the public map shows first names only.
  // A shared member is "confirmed" when both families agreed to the link between
  // their clans, otherwise it is a "possible" match found from name + birth year.
  for (const n of nodes) {
    if (n.clans.length < 2) continue;
    let allConfirmed = true;
    for (let i = 0; i < n.clans.length && allConfirmed; i++) {
      for (let j = i + 1; j < n.clans.length; j++) {
        if (!confirmedClanPairs.has(pairOf(n.clans[i].slug, n.clans[j].slug))) {
          allConfirmed = false;
          break;
        }
      }
    }
    n.matchState = allConfirmed ? "confirmed" : "possible";
  }

  return { nodes, edges };
}
