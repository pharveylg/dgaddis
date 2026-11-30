import fs from "fs/promises";
import path from "path";
import { hashClanPasscode } from "./passcode-hash";
import { cookies, headers } from "next/headers";
import { Pool } from "pg";
import { CLAN_HEADER, DEMO_CLAN_SLUG, toStorageSlug } from "@/lib/demo-clan";
import { isReservedClanSlug } from "./demo-clan";
import {
  autoPropagateTreeBranches,
  BRANCH_SLUGS,
  BranchConfig,
  BranchSlug,
  ClanMetaInfo,
  composeFullName,
  createBlankWipedConfig,
  createRootSpaceConfig,
  DEFAULT_SITE_CONFIG,
  deriveBranchLineage,
  detectCrossClanBridges,
  FamilyIdentity,
  FamilyTreeConfig,
  formatClanName,
  formatFamilyName,
  FoundersConfig,
  GalleryCategory,
  GalleryPhoto,
  isBranchSlug,
  normalizeClanSlug,
  normalizeClanSurname,
  parseStructuredName,
  PersonBranch,
  ReunionConfig,
  SiteConfig,
  TreePerson,
  TreeUnion,
} from "./family";
import { RelativeRecord, SEED_RELATIVES } from "./seed";

export const ACTIVE_CLAN_COOKIE = "clanroots_active_clan";

export interface ClanSpaceRecord {
  slug: string;
  name: string;
  ownerEmail: string;
  passcodeHash: string; // scrypt / sha256 salted hash
  config: PartialSiteConfig;
  relatives: RelativeRecord[];
  nextRelativeId: number;
  createdAt: string;
  updatedAt: string;
}

// Salted scrypt for new passcodes; legacy HMAC hashes still verify. See passcode-hash.ts.
export { hashClanPasscode };

/**
 * Link builder for server components: `/tree` becomes `/c/dgaddis/tree` when
 * the current request belongs to the Dgaddis clan, and stays `/tree` for the
 * demo. Sibling of SiteChrome's client-side `href()`, sharing one definition
 * of the URL shape (clanHref in demo-clan.ts).
 */
export async function clanHrefForRequest(path: string): Promise<string> {
  try {
    const raw = (await headers()).get(CLAN_HEADER);
    const { clanHref } = await import("@/lib/demo-clan");
    return clanHref(toStorageSlug(raw), path);
  } catch {
    return path;
  }
}

export async function resolveActiveClanSlug(): Promise<string> {
  return resolveClanSlug();
}

export async function getActiveClanSlugFromCookies(): Promise<string> {
  try {
    const store = await cookies();
    const raw = store.get(ACTIVE_CLAN_COOKIE)?.value || "";
    return toStorageSlug(raw);
  } catch {
    return "default";
  }
}

// Singleton PostgreSQL pool when DATABASE_URL is configured
const globalForDb = globalThis as unknown as {
  pgPool?: Pool;
  pgInitDone?: boolean;
  pgInitPromise?: Promise<void>;
};

function getPool(): Pool | null {
  const url = process.env.DATABASE_URL;
  if (!url || !url.trim()) return null;
  if (!globalForDb.pgPool) {
    globalForDb.pgPool = new Pool({
      connectionString: url,
      ssl:
        url.includes("localhost") || url.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
      max: 5,
    });
  }
  return globalForDb.pgPool;
}

const LOCAL_DATA_DIR = path.join(process.cwd(), "data");
const LOCAL_STORE_FILE = path.join(LOCAL_DATA_DIR, "local-db.json");

export interface RestorePointMeta {
  id: string;
  clanSlug: string;
  label: string;
  trigger: "manual" | "auto-before-wipe" | "auto-before-restore";
  peopleCount: number;
  unionsCount: number;
  householdsCount: number;
  galleryCount: number;
  createdAt: string;
}

export interface RestorePointRecord extends RestorePointMeta {
  configSnapshot: PartialSiteConfig | null;
  relativesSnapshot: RelativeRecord[];
  nextRelativeId: number;
}

interface LocalStoreShape {
  siteConfigOverride: PartialSiteConfig | null;
  defaultClanOwnerEmail?: string;
  defaultClanPasscodeHash?: string;
  relatives: RelativeRecord[];
  nextRelativeId: number;
  clans?: Record<string, ClanSpaceRecord>;
  restorePoints?: RestorePointRecord[];
}

export interface PartialSiteConfig {
  demoWiped?: boolean;
  family?: Partial<FamilyIdentity>;
  founders?: {
    patriarch?: Partial<FoundersConfig["patriarch"]>;
    matriarch?: Partial<FoundersConfig["matriarch"]>;
  };
  branches?: Partial<Record<BranchSlug, Partial<BranchConfig>>>;
  tree?: FamilyTreeConfig;
  reunion?: Partial<ReunionConfig>;
  gallery?: GalleryPhoto[];
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function cleanTreeConfig(
  input: FamilyTreeConfig | undefined,
  fallback: FamilyTreeConfig
): FamilyTreeConfig {
  if (!input || !Array.isArray(input.people) || !Array.isArray(input.unions)) {
    return deepClone(fallback);
  }

  const validBranches: PersonBranch[] = ["root", ...BRANCH_SLUGS];
  const seenPersonIds = new Set<string>();
  const people: TreePerson[] = [];

  for (const p of input.people) {
    if (!p || typeof p.id !== "string" || !p.id.trim()) continue;
    const id = p.id.trim();
    if (seenPersonIds.has(id)) continue;
    seenPersonIds.add(id);

    const branch: PersonBranch = validBranches.includes(
      p.branch as PersonBranch
    )
      ? (p.branch as PersonBranch)
      : "root";

    const socialLinks =
      p.socialLinks && typeof p.socialLinks === "object"
        ? {
            facebook:
              typeof p.socialLinks.facebook === "string"
                ? p.socialLinks.facebook.trim()
                : undefined,
            instagram:
              typeof p.socialLinks.instagram === "string"
                ? p.socialLinks.instagram.trim()
                : undefined,
            linkedin:
              typeof p.socialLinks.linkedin === "string"
                ? p.socialLinks.linkedin.trim()
                : undefined,
            other:
              typeof p.socialLinks.other === "string"
                ? p.socialLinks.other.trim()
                : undefined,
          }
        : undefined;

    const rawFullName =
      typeof p.fullName === "string" ? p.fullName.trim() : "";
    const parsedName = parseStructuredName({
      firstName: typeof p.firstName === "string" ? p.firstName : undefined,
      middleName: typeof p.middleName === "string" ? p.middleName : undefined,
      lastName: typeof p.lastName === "string" ? p.lastName : undefined,
      suffix: typeof p.suffix === "string" ? p.suffix : undefined,
      fullName: rawFullName,
    });
    const composed = composeFullName({
      firstName: parsedName.firstName,
      middleName: parsedName.middleName,
      lastName: parsedName.lastName,
      suffix: parsedName.suffix,
      fallbackFullName: rawFullName || "New family member",
    });

    people.push({
      id,
      firstName: parsedName.firstName,
      middleName: parsedName.middleName,
      lastName: parsedName.lastName,
      suffix: parsedName.suffix,
      fullName: composed || "New family member",
      nickname: typeof p.nickname === "string" ? p.nickname.trim() : "",
      born: typeof p.born === "string" ? p.born.trim() : "",
      died: typeof p.died === "string" ? p.died.trim() : "",
      branch,
      photoUrl: typeof p.photoUrl === "string" ? p.photoUrl.trim() : "",
      roleOrOccupation:
        typeof p.roleOrOccupation === "string"
          ? p.roleOrOccupation.trim()
          : "",
      location: typeof p.location === "string" ? p.location.trim() : "",
      socialHandle:
        typeof p.socialHandle === "string" ? p.socialHandle.trim() : "",
      socialLinks,
      notes: typeof p.notes === "string" ? p.notes.trim() : "",
    });
  }

  if (people.length === 0) {
    return deepClone(fallback);
  }

  const unions: TreeUnion[] = [];
  const seenUnionIds = new Set<string>();

  for (const u of input.unions) {
    if (!u || typeof u.id !== "string" || !u.id.trim()) continue;
    const id = u.id.trim();
    if (seenUnionIds.has(id)) continue;

    const personAId = typeof u.personAId === "string" ? u.personAId.trim() : "";
    if (!seenPersonIds.has(personAId)) continue;

    let personBId = typeof u.personBId === "string" ? u.personBId.trim() : "";
    if (!seenPersonIds.has(personBId) || personBId === personAId) {
      personBId = "";
    }

    const childrenIds: string[] = [];
    const seenChild = new Set<string>();
    if (Array.isArray(u.childrenIds)) {
      for (const cid of u.childrenIds) {
        if (typeof cid !== "string") continue;
        const c = cid.trim();
        if (
          seenPersonIds.has(c) &&
          c !== personAId &&
          c !== personBId &&
          !seenChild.has(c)
        ) {
          seenChild.add(c);
          childrenIds.push(c);
        }
      }
    }

    seenUnionIds.add(id);
    unions.push({
      id,
      personAId,
      personBId,
      marriedYear:
        typeof u.marriedYear === "string" ? u.marriedYear.trim() : "",
      childrenIds,
    });
  }

  let rootUnionId =
    typeof input.rootUnionId === "string" ? input.rootUnionId.trim() : "";
  if (!seenUnionIds.has(rootUnionId)) {
    rootUnionId = unions[0]?.id ?? "";
  }

  return {
    rootUnionId,
    people,
    unions,
  };
}

function cleanGalleryConfig(
  input: GalleryPhoto[] | undefined,
  fallback: GalleryPhoto[]
): GalleryPhoto[] {
  if (!Array.isArray(input)) {
    return deepClone(fallback);
  }
  const validBranches: (PersonBranch | "all")[] = [
    "all",
    "root",
    ...BRANCH_SLUGS,
  ];
  const validCategories: GalleryCategory[] = [
    "portrait",
    "heirloom",
    "gathering",
    "homestead",
  ];
  const seen = new Set<string>();
  const cleaned: GalleryPhoto[] = [];

  for (const item of input) {
    if (!item || typeof item.id !== "string" || !item.id.trim()) continue;
    const id = item.id.trim();
    if (seen.has(id)) continue;
    const imageUrl =
      typeof item.imageUrl === "string" ? item.imageUrl.trim() : "";
    if (!imageUrl) continue;
    seen.add(id);

    cleaned.push({
      id,
      title:
        typeof item.title === "string" && item.title.trim()
          ? item.title.trim()
          : "Family Photo",
      caption: typeof item.caption === "string" ? item.caption.trim() : "",
      imageUrl,
      yearTaken:
        typeof item.yearTaken === "string" ? item.yearTaken.trim() : "",
      branch: validBranches.includes(item.branch as PersonBranch | "all")
        ? (item.branch as PersonBranch | "all")
        : "all",
      category: validCategories.includes(item.category as GalleryCategory)
        ? (item.category as GalleryCategory)
        : "gathering",
      uploadedBy:
        typeof item.uploadedBy === "string" && item.uploadedBy.trim()
          ? item.uploadedBy.trim()
          : "Clan Member",
      createdAt:
        typeof item.createdAt === "string" && item.createdAt.trim()
          ? item.createdAt.trim()
          : new Date().toISOString(),
    });
  }

  return cleaned;
}

export function mergeWithDefaults(
  override: PartialSiteConfig | null | undefined
): SiteConfig {
  // Every clan starts from the BLANK template. It used to start from the sample
  // family unless the clan had been "wiped", so any field a clan had not set —
  // founders, tree, reunion — quietly showed another family's names.
  const template = createBlankWipedConfig();
  const base = deepClone(template);

  if (override) {
    if (override.family) {
      base.family = {
        ...base.family,
        ...override.family,
        heroPortrait:
          override.family.heroPortrait !== undefined
            ? override.family.heroPortrait.trim()
            : template.family.heroPortrait,
      };
    }

    if (override.founders) {
      if (override.founders.patriarch) {
        base.founders.patriarch = {
          ...base.founders.patriarch,
          ...override.founders.patriarch,
        };
      }
      if (override.founders.matriarch) {
        base.founders.matriarch = {
          ...base.founders.matriarch,
          ...override.founders.matriarch,
        };
      }
    }

    if (override.branches) {
      for (const slug of BRANCH_SLUGS) {
        const bOverride = override.branches[slug];
        if (bOverride) {
          base.branches[slug] = {
            ...base.branches[slug],
            ...bOverride,
            slug,
          };
        }
      }
    }

    if (override.tree) {
      base.tree = cleanTreeConfig(override.tree, template.tree);
    }

    if (override.reunion) {
      const r = override.reunion;
      const defaultRowCount = template.reunion.plannedActivities.length;
      let planned = base.reunion.plannedActivities;
      if (Array.isArray(r.plannedActivities)) {
        planned = Array.from({ length: defaultRowCount }, (_, idx) =>
          typeof r.plannedActivities?.[idx] === "string"
            ? r.plannedActivities[idx]
            : base.reunion.plannedActivities[idx]
        );
      }

      let headlines = base.reunion.headlines;
      if (Array.isArray(r.headlines)) {
        headlines = base.reunion.headlines.map((defCard) => {
          const match = r.headlines?.find((h) => h && h.key === defCard.key);
          if (!match) return defCard;
          return {
            key: defCard.key,
            label:
              typeof match.label === "string" && match.label.trim()
                ? match.label.trim()
                : defCard.label,
            value:
              typeof match.value === "string" ? match.value : defCard.value,
            note: typeof match.note === "string" ? match.note : defCard.note,
          };
        });
      }

      base.reunion = {
        ...base.reunion,
        ...r,
        headlines,
        plannedActivities: planned,
        coverPhoto:
          r.coverPhoto !== undefined
            ? r.coverPhoto.trim()
            : template.reunion.coverPhoto,
      };
    }

    if (override.gallery) {
      base.gallery = cleanGalleryConfig(override.gallery, template.gallery);
    }
  }

  // Automatically propagate branch colors/tags from the Root union down through every 1st Gen subtree
  base.tree = autoPropagateTreeBranches(base.tree);

  // Bidirectional sync between the Root Union TreePerson nodes (`p-root-a`/`p-root-b` or custom root union)
  // and `base.founders.patriarch` / `base.founders.matriarch` so editing Progenitor names in either place
  // (tree modals, `/edit/tree`, or `/edit/founders`) always displays real names everywhere!
  const rootUnion =
    base.tree.unions.find((u) => u.id === base.tree.rootUnionId) ||
    base.tree.unions[0];
  if (rootUnion) {
    const isPlaceholderFounder = (val: string | undefined, roleLabel: string) => {
      const clean = (val || "").trim().toLowerCase();
      return (
        !clean ||
        clean === roleLabel ||
        clean.startsWith(`${roleLabel} `)
      );
    };

    const syncFounderSlot = (
      personId: string,
      role: "patriarch" | "matriarch"
    ) => {
      if (!personId) return;
      const pIdx = base.tree.people.findIndex((p) => p.id === personId);
      if (pIdx === -1) return;
      const person = base.tree.people[pIdx];
      const fObj = base.founders[role];

      const personIsGeneric = isPlaceholderFounder(person.fullName, role);
      const founderIsGeneric =
        isPlaceholderFounder(fObj.shortName, role) &&
        isPlaceholderFounder(fObj.fullName, role);

      if (!personIsGeneric) {
        // Tree root person has a real name -> keep `founders[role]` in sync unless explicitly customized to a non-generic label
        const parts = parseStructuredName(person);
        if (founderIsGeneric || fObj.fullName !== person.fullName) {
          // If override explicitly set founders AND tree wasn't the one changed, check which is newer in mergePartialOverrides;
          // here in mergeWithDefaults, prefer non-generic real name:
          if (founderIsGeneric) {
            fObj.fullName = person.fullName;
            fObj.shortName =
              person.nickname?.trim() || parts.firstName || person.fullName;
          }
        }
        if (!fObj.birthYear && person.born) {
          fObj.birthYear = person.born;
        }
        if (!fObj.photoUrl && person.photoUrl) {
          fObj.photoUrl = person.photoUrl;
        }
      } else if (!founderIsGeneric && fObj.fullName.trim()) {
        // `founders[role]` was edited via `/edit/founders`, while tree root node was still generic -> sync tree node!
        const parts = parseStructuredName({ fullName: fObj.fullName });
        base.tree.people[pIdx] = {
          ...person,
          firstName: parts.firstName,
          middleName: parts.middleName,
          lastName: parts.lastName,
          suffix: parts.suffix,
          fullName: fObj.fullName.trim(),
          nickname:
            fObj.shortName && !isPlaceholderFounder(fObj.shortName, role)
              ? fObj.shortName.trim()
              : parts.firstName,
          born: person.born || fObj.birthYear || "",
          photoUrl: person.photoUrl || fObj.photoUrl || "",
        };
      }
    };

    syncFounderSlot(rootUnion.personAId, "patriarch");
    syncFounderSlot(rootUnion.personBId, "matriarch");
  }

  // Sync legacy 4 branch records for backwards-compatible Option A screens
  for (const slug of BRANCH_SLUGS) {
    const derived = deriveBranchLineage(
      slug,
      base.tree,
      override?.branches?.[slug]
    );
    base.branches[slug] = {
      ...base.branches[slug],
      name: derived.displayName,
      headCouple: derived.headCouple,
    };
  }

  return base;
}

export function mergePartialOverrides(
  existing: PartialSiteConfig | null | undefined,
  incoming: PartialSiteConfig
): PartialSiteConfig {
  const next: PartialSiteConfig = deepClone(existing || {});

  if (incoming.demoWiped !== undefined) {
    next.demoWiped = incoming.demoWiped;
  }

  if (incoming.family) {
    next.family = {
      ...(next.family || {}),
      ...incoming.family,
    };
  }

  if (incoming.founders) {
    next.founders = {
      patriarch: {
        ...(next.founders?.patriarch || {}),
        ...(incoming.founders.patriarch || {}),
      },
      matriarch: {
        ...(next.founders?.matriarch || {}),
        ...(incoming.founders.matriarch || {}),
      },
    };

    // If founders were updated directly (e.g. via /edit/founders) without incoming.tree,
    // propagate their updated names/birthYear/photoUrl onto the Root Union people in `next.tree`!
    if (!incoming.tree && next.tree) {
      const rUnion =
        next.tree.unions.find((u) => u.id === next.tree?.rootUnionId) ||
        next.tree.unions[0];
      if (rUnion) {
        const applyFounderToPerson = (
          pid: string,
          fPatch: Partial<FoundersConfig["patriarch"]> | undefined
        ) => {
          if (!pid || !fPatch) return;
          const idx = next.tree!.people.findIndex((p) => p.id === pid);
          if (idx === -1) return;
          const cur = next.tree!.people[idx];
          const updatedFull = fPatch.fullName?.trim() || cur.fullName;
          const parts = parseStructuredName({ fullName: updatedFull });
          next.tree!.people[idx] = {
            ...cur,
            firstName: parts.firstName,
            middleName: parts.middleName,
            lastName: parts.lastName,
            suffix: parts.suffix,
            fullName: updatedFull,
            nickname: fPatch.shortName?.trim() || cur.nickname,
            born: fPatch.birthYear !== undefined ? fPatch.birthYear : cur.born,
            photoUrl:
              fPatch.photoUrl !== undefined && fPatch.photoUrl
                ? fPatch.photoUrl
                : cur.photoUrl,
          };
        };
        applyFounderToPerson(rUnion.personAId, incoming.founders.patriarch);
        applyFounderToPerson(rUnion.personBId, incoming.founders.matriarch);
      }
    }
  }

  if (incoming.branches) {
    next.branches = { ...(next.branches || {}) };
    for (const [slug, val] of Object.entries(incoming.branches)) {
      if (isBranchSlug(slug) && val) {
        next.branches[slug] = {
          ...(next.branches[slug] || {}),
          ...val,
          slug,
        };
      }
    }
  }

  if (incoming.tree) {
    next.tree = cleanTreeConfig(incoming.tree, DEFAULT_SITE_CONFIG.tree);

    // Whenever the tree is saved (via PersonProfileModal, SmartRelativeModal, or /edit/tree),
    // keep `next.founders.patriarch` and `next.founders.matriarch` synced with the Root Union people!
    if (!incoming.founders) {
      const rUnion =
        next.tree.unions.find((u) => u.id === next.tree?.rootUnionId) ||
        next.tree.unions[0];
      if (rUnion) {
        const pA = rUnion.personAId
          ? next.tree.people.find((p) => p.id === rUnion.personAId)
          : undefined;
        const pB = rUnion.personBId
          ? next.tree.people.find((p) => p.id === rUnion.personBId)
          : undefined;
        next.founders = {
          patriarch: {
            ...(next.founders?.patriarch || {}),
            ...(pA
              ? {
                  fullName: pA.fullName,
                  shortName:
                    pA.nickname?.trim() ||
                    parseStructuredName(pA).firstName ||
                    pA.fullName,
                  ...(pA.born ? { birthYear: pA.born } : {}),
                  ...(pA.photoUrl ? { photoUrl: pA.photoUrl } : {}),
                }
              : {}),
          },
          matriarch: {
            ...(next.founders?.matriarch || {}),
            ...(pB
              ? {
                  fullName: pB.fullName,
                  shortName:
                    pB.nickname?.trim() ||
                    parseStructuredName(pB).firstName ||
                    pB.fullName,
                  ...(pB.born ? { birthYear: pB.born } : {}),
                  ...(pB.photoUrl ? { photoUrl: pB.photoUrl } : {}),
                }
              : {}),
          },
        };
      }
    }
  }

  if (incoming.reunion) {
    next.reunion = {
      ...(next.reunion || {}),
      ...incoming.reunion,
    };
  }

  if (incoming.gallery) {
    next.gallery = cleanGalleryConfig(
      incoming.gallery,
      DEFAULT_SITE_CONFIG.gallery
    );
  }

  return next;
}

// ============================================================================
// PostgreSQL Schema Initialization & Seed (Concurrency-Safe across Build Workers)
// ============================================================================

async function isPgDuplicateCreateRace(err: unknown): Promise<boolean> {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: string }).code;
  const constraint = (err as { constraint?: string }).constraint || "";
  // 23505 on pg_type / pg_class or 42P07 duplicate_table happens when two parallel
  // Next.js build/serverless workers run CREATE TABLE IF NOT EXISTS simultaneously.
  return (
    code === "42P07" ||
    (code === "23505" &&
      (constraint.includes("pg_type") ||
        constraint.includes("pg_class") ||
        constraint.includes("pg_namespace")))
  );
}

async function runPgSchemaInit(pool: Pool): Promise<void> {
  // Fast path: if all four tables already exist in public schema, skip DDL completely!
  const existsRes = await pool.query<{
    has_site_config: boolean;
    has_relatives: boolean;
    has_clan_spaces: boolean;
    has_restore_points: boolean;
  }>(`
    SELECT
      to_regclass('public.site_config') IS NOT NULL AS has_site_config,
      to_regclass('public.relatives') IS NOT NULL AS has_relatives,
      to_regclass('public.clan_spaces') IS NOT NULL AS has_clan_spaces,
      to_regclass('public.clan_restore_points') IS NOT NULL AS has_restore_points
  `);

  const row = existsRes.rows[0];
  if (
    row?.has_site_config &&
    row?.has_relatives &&
    row?.has_clan_spaces &&
    row?.has_restore_points
  ) {
    globalForDb.pgInitDone = true;
    return;
  }

  const client = await pool.connect();
  try {
    // Serialize schema creation across all concurrent Next.js build/serverless workers
    await client.query("SELECT pg_advisory_lock(728192801)");
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS site_config (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          config JSONB NOT NULL DEFAULT '{}'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    } catch (err) {
      if (!(await isPgDuplicateCreateRace(err))) throw err;
    }

    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS relatives (
          id SERIAL PRIMARY KEY,
          household_name TEXT NOT NULL,
          contact_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          phone TEXT NOT NULL DEFAULT '',
          city TEXT NOT NULL DEFAULT '',
          branch TEXT NOT NULL,
          connection TEXT NOT NULL DEFAULT '',
          attendance TEXT NOT NULL DEFAULT 'attending',
          party_size INTEGER NOT NULL DEFAULT 1,
          lodging_preference TEXT NOT NULL DEFAULT '',
          dietary_notes TEXT NOT NULL DEFAULT '',
          message TEXT NOT NULL DEFAULT '',
          avatar_url TEXT NOT NULL DEFAULT '',
          registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    } catch (err) {
      if (!(await isPgDuplicateCreateRace(err))) throw err;
    }

    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS clan_spaces (
          slug TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          owner_email TEXT NOT NULL,
          passcode_hash TEXT NOT NULL,
          config JSONB NOT NULL DEFAULT '{}'::jsonb,
          relatives JSONB NOT NULL DEFAULT '[]'::jsonb,
          next_relative_id INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_clan_spaces_owner_email
        ON clan_spaces (LOWER(owner_email));
      `);
    } catch (err) {
      if (!(await isPgDuplicateCreateRace(err))) throw err;
    }

    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS clan_restore_points (
          id TEXT PRIMARY KEY,
          clan_slug TEXT NOT NULL,
          label TEXT NOT NULL,
          trigger_type TEXT NOT NULL DEFAULT 'manual',
          people_count INTEGER NOT NULL DEFAULT 0,
          unions_count INTEGER NOT NULL DEFAULT 0,
          households_count INTEGER NOT NULL DEFAULT 0,
          gallery_count INTEGER NOT NULL DEFAULT 0,
          config_snapshot JSONB,
          relatives_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
          next_relative_id INTEGER NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await client.query(`
        CREATE INDEX IF NOT EXISTS idx_clan_restore_points_slug_created
        ON clan_restore_points (clan_slug, created_at DESC);
      `);
    } catch (err) {
      if (!(await isPgDuplicateCreateRace(err))) throw err;
    }

    // Seed demo households only on a brand-new database where site_config has not been wiped
    const cfgRes = await client.query(
      "SELECT config FROM site_config WHERE id = 1 LIMIT 1"
    );
    const existingCfg = (cfgRes.rows[0]?.config as PartialSiteConfig) || null;
    const countRes = await client.query(
      "SELECT COUNT(*)::int AS cnt FROM relatives"
    );
    const count = countRes.rows[0]?.cnt ?? 0;
    if (count === 0 && !existingCfg?.demoWiped) {
      for (const rel of SEED_RELATIVES) {
        await client.query(
          `INSERT INTO relatives (
            household_name, contact_name, email, phone, city, branch,
            connection, attendance, party_size, lodging_preference,
            dietary_notes, message, avatar_url, registered_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
          ON CONFLICT (email) DO NOTHING`,
          [
            rel.householdName,
            rel.contactName,
            rel.email.toLowerCase(),
            rel.phone,
            rel.city,
            rel.branch,
            rel.connection,
            rel.attendance,
            rel.partySize,
            rel.lodgingPreference,
            rel.dietaryNotes,
            rel.message,
            rel.avatarUrl,
            rel.registeredAt,
          ]
        );
      }
    }

    globalForDb.pgInitDone = true;
  } finally {
    await client
      .query("SELECT pg_advisory_unlock(728192801)")
      .catch(() => undefined);
    client.release();
  }
}

async function ensurePgSchema(pool: Pool): Promise<void> {
  if (globalForDb.pgInitDone) return;
  if (!globalForDb.pgInitPromise) {
    globalForDb.pgInitPromise = runPgSchemaInit(pool).catch((err) => {
      globalForDb.pgInitPromise = undefined;
      throw err;
    });
  }
  await globalForDb.pgInitPromise;
}

// ============================================================================
// Local JSON Store Fallback (when DATABASE_URL is not provided)
// ============================================================================

async function readLocalStore(): Promise<LocalStoreShape> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_FILE, "utf8");
    const parsed = JSON.parse(raw) as LocalStoreShape;
    if (!Array.isArray(parsed.relatives)) {
      throw new Error("Invalid local store");
    }
    return parsed;
  } catch {
    const initial: LocalStoreShape = {
      siteConfigOverride: null,
      relatives: SEED_RELATIVES.map((r, idx) => ({
        ...r,
        email: r.email.toLowerCase(),
        id: idx + 1,
      })),
      nextRelativeId: SEED_RELATIVES.length + 1,
    };
    await writeLocalStore(initial);
    return initial;
  }
}

async function writeLocalStore(store: LocalStoreShape): Promise<void> {
  await fs.mkdir(LOCAL_DATA_DIR, { recursive: true });
  await fs.writeFile(LOCAL_STORE_FILE, JSON.stringify(store, null, 2), "utf8");
}

// ============================================================================
// Multi-Clan Management + Public Repository Functions
// ============================================================================

async function resolveClanSlug(explicitSlug?: string): Promise<string> {
  if (explicitSlug !== undefined) {
    return normalizeClanSlug(explicitSlug);
  }

  // The middleware owns the addressing model: it rewrites /c/<slug>/... and
  // stamps the resolved clan on the request. Reading it here means every one of
  // the call sites below — getSiteConfig, listRelatives, the wipe, the clan-map
  // queries — follows the URL without any of them knowing that clans have URLs.
  try {
    const fromRequest = (await headers()).get(CLAN_HEADER);
    if (fromRequest) return toStorageSlug(fromRequest);
  } catch {
    // no request scope (build time, scripts) — fall through to the cookie
  }

  return getActiveClanSlugFromCookies();
}

export async function getAllClanConfigsForBridges(): Promise<
  Array<{ slug: string; name: string; ownerEmail: string; config: SiteConfig }>
> {
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const [defRes, clansRes] = await Promise.all([
      pool.query("SELECT config FROM site_config WHERE id = 1 LIMIT 1"),
      pool.query("SELECT slug, name, owner_email, config FROM clan_spaces"),
    ]);
    const defOverride = (defRes.rows[0]?.config as PartialSiteConfig) || null;
    const defCfg = mergeWithDefaults(defOverride);
    const out: Array<{
      slug: string;
      name: string;
      ownerEmail: string;
      config: SiteConfig;
    }> = [
      {
        slug: "default",
        name: formatClanName(defCfg.family.surname),
        ownerEmail: "",
        config: defCfg,
      },
    ];
    for (const row of clansRes.rows) {
      const slug = String(row.slug);
      const cfg = mergeWithDefaults((row.config as PartialSiteConfig) || null);
      out.push({
        slug,
        name: formatClanName(row.name || cfg.family.surname),
        ownerEmail: String(row.owner_email || ""),
        config: cfg,
      });
    }
    return out;
  }

  const store = await readLocalStore();
  const defCfg = mergeWithDefaults(store.siteConfigOverride);
  const out: Array<{
    slug: string;
    name: string;
    ownerEmail: string;
    config: SiteConfig;
  }> = [
    {
      slug: "default",
      name: formatClanName(defCfg.family.surname),
      ownerEmail: store.defaultClanOwnerEmail || "",
      config: defCfg,
    },
  ];
  const clansMap = store.clans || {};
  for (const [slug, rec] of Object.entries(clansMap)) {
    const cfg = mergeWithDefaults(rec.config);
    out.push({
      slug,
      name: formatClanName(rec.name || cfg.family.surname),
      ownerEmail: rec.ownerEmail || "",
      config: cfg,
    });
  }
  return out;
}

/**
 * The Postgres pool, if one is configured.
 *
 * Exported for the Clan Map module, which keeps its two publish tables in the
 * same database but deliberately does NOT import the bridge enumerator — the
 * public read must be structurally unable to see an unpublished clan.
 */
export function getDbPool(): Pool | null {
  return getPool();
}

export interface ClanOwnershipProfile {
  slug: string;
  /** only ever used to derive a public stub, never returned as-is */
  surname: string;
  establishedYear: number;
  memberCount: number;
}

/** the few facts a published stub needs, and nothing beyond them */
/**
 * The two founders of a clan, for the Clan Map.
 *
 * Deliberately narrower than the config: it reads `founders` and nothing else.
 * No tree, no households, no reunion settings, no gallery. A published clan
 * has agreed to show these two faces on the map, so these two faces are all
 * this function will ever return.
 *
 * First names only. A public map with a clan's full legal names on it is a
 * different product from the one people opted into.
 */
export async function getClanFoundersForMap(clanSlug: string): Promise<
  Array<{
    /** first name only — this is the field the public map may publish */
    name: string;
    photoUrl: string;
    initial: string;
    /**
     * The founder's full name, returned only so callers that hold it behind
     * their own gate (the passcode-protected connections view) can match the
     * founder to their entry in a tree. `stubFor` drops it before the payload
     * leaves the server; it must never reach a public response.
     */
    fullName: string;
  }>
> {
  const slug = normalizeClanSlug(clanSlug);
  let raw: PartialSiteConfig | null = null;

  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const row =
      slug === "default"
        ? (await pool.query("SELECT config FROM site_config WHERE id = 1 LIMIT 1"))
            .rows[0]
        : (
            await pool.query(
              "SELECT config FROM clan_spaces WHERE slug = $1 LIMIT 1",
              [slug]
            )
          ).rows[0];
    raw = (row?.config as PartialSiteConfig) || null;
  } else {
    const store = await readLocalStore();
    raw =
      slug === "default"
        ? store.siteConfigOverride
        : store.clans?.[slug]?.config || null;
  }

  // Read the clan's OWN founders block, not the merged one: mergeWithDefaults
  // fills an empty slot with the template's "Patriarch (Click to Edit)"
  // placeholder, and a placeholder is not a person. A clan that has recorded
  // one founder gets one face.
  const own = (raw?.founders || {}) as {
    patriarch?: { fullName?: string; shortName?: string; photoUrl?: string };
    matriarch?: { fullName?: string; shortName?: string; photoUrl?: string };
  };

  const pick = (person?: {
    fullName?: string;
    shortName?: string;
    photoUrl?: string;
  }) => {
    const full = (person?.fullName || "").trim();
    const short = (person?.shortName || "").trim();
    // A slot the owner never filled is empty, whatever the template says.
    const name = short || full.split(/\s+/)[0] || "";
    const photoUrl = (person?.photoUrl || "").trim();
    if (!name) return null;
    return {
      name,
      photoUrl,
      initial: name.slice(0, 1).toUpperCase(),
      fullName: full || short || name,
    };
  };

  return [pick(own.patriarch), pick(own.matriarch)].filter(
    (p): p is NonNullable<ReturnType<typeof pick>> => Boolean(p)
  );
}

export async function getClanOwnershipProfile(
  clanSlug: string
): Promise<ClanOwnershipProfile | null> {
  const slug = normalizeClanSlug(clanSlug);
  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    const row =
      slug === "default"
        ? (await pool.query("SELECT config FROM site_config WHERE id = 1 LIMIT 1")).rows[0]
        : (
            await pool.query(
              "SELECT config FROM clan_spaces WHERE slug = $1 LIMIT 1",
              [slug]
            )
          ).rows[0];
    if (!row) return null;
    const cfg = mergeWithDefaults((row.config as PartialSiteConfig) || null);
    return {
      slug,
      surname: cfg.family.surname,
      establishedYear: cfg.family.establishedYear,
      memberCount: cfg.tree.people.length,
    };
  }
  const store = await readLocalStore();
  const cfg =
    slug === "default"
      ? mergeWithDefaults(store.siteConfigOverride)
      : store.clans?.[slug]
        ? mergeWithDefaults(store.clans[slug].config)
        : null;
  if (!cfg) return null;
  return {
    slug,
    surname: cfg.family.surname,
    establishedYear: cfg.family.establishedYear,
    memberCount: cfg.tree.people.length,
  };
}

export async function getClanSecurityRecord(clanSlug: string): Promise<{
  exists: boolean;
  slug: string;
  name: string;
  ownerEmail: string;
  passcodeHash: string | null;
  isDefault: boolean;
}> {
  const slug = normalizeClanSlug(clanSlug);
  const pool = getPool();

  if (slug === "default") {
    if (pool) {
      await ensurePgSchema(pool);
      const res = await pool.query(
        "SELECT name, owner_email, passcode_hash FROM clan_spaces WHERE slug = 'default' LIMIT 1"
      );
      if (res.rows[0]) {
        return {
          exists: true,
          slug: "default",
          name: String(res.rows[0].name || "Primary Clan"),
          ownerEmail: String(res.rows[0].owner_email || ""),
          passcodeHash: String(res.rows[0].passcode_hash || "") || null,
          isDefault: true,
        };
      }
      return {
        exists: true,
        slug: "default",
        name: "Primary Clan",
        ownerEmail: "",
        passcodeHash: null,
        isDefault: true,
      };
    }
    const store = await readLocalStore();
    return {
      exists: true,
      slug: "default",
      name: "Primary Clan",
      ownerEmail: store.defaultClanOwnerEmail || "",
      passcodeHash: store.defaultClanPasscodeHash || null,
      isDefault: true,
    };
  }

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      "SELECT slug, name, owner_email, passcode_hash FROM clan_spaces WHERE slug = $1 LIMIT 1",
      [slug]
    );
    if (!res.rows[0]) {
      return {
        exists: false,
        slug,
        name: "",
        ownerEmail: "",
        passcodeHash: null,
        isDefault: false,
      };
    }
    return {
      exists: true,
      slug,
      name: String(res.rows[0].name || slug),
      ownerEmail: String(res.rows[0].owner_email || ""),
      passcodeHash: String(res.rows[0].passcode_hash || ""),
      isDefault: false,
    };
  }

  const store = await readLocalStore();
  const rec = store.clans?.[slug];
  if (!rec) {
    return {
      exists: false,
      slug,
      name: "",
      ownerEmail: "",
      passcodeHash: null,
      isDefault: false,
    };
  }
  return {
    exists: true,
    slug,
    name: rec.name,
    ownerEmail: rec.ownerEmail,
    passcodeHash: rec.passcodeHash,
    isDefault: false,
  };
}

export async function createClanSpace(input: {
  slug?: string;
  surname: string;
  origin?: string;
  ownerEmail: string;
  passcode: string;
  patriarchFirstName?: string;
  patriarchMiddleName?: string;
  patriarchLastName?: string;
  matriarchFirstName?: string;
  matriarchMiddleName?: string;
  matriarchLastName?: string;
}): Promise<{ clan: ClanMetaInfo; config: SiteConfig }> {
  // Normalize once here so every derived label ("X Clan", "X Family Gathering", "X ClanRoots")
  // is built from a clean stem and can never render "Clan Clan" / "Family Family".
  const surname = normalizeClanSurname(input.surname) || "Our Family";
  const ownerEmail = input.ownerEmail.trim().toLowerCase();
  const baseSlug = normalizeClanSlug(input.slug || surname);
  // "demo" joins "default" on the reserved list: the sample data answers to
  // that name forever, so a real family must not be able to take it over.
  if (isReservedClanSlug(baseSlug)) {
    throw new Error(
      `Slug '${baseSlug}' is reserved by ClanRoots. Please pick a unique clan code.`
    );
  }

  const passcodeHash = hashClanPasscode(input.passcode);
  const blank = createBlankWipedConfig();

  const pFirst = (input.patriarchFirstName || "").trim() || "Patriarch";
  const pMid = (input.patriarchMiddleName || "").trim();
  const pLast = (input.patriarchLastName || "").trim() || surname;
  const pFull = composeFullName({
    firstName: pFirst,
    middleName: pMid,
    lastName: pLast,
    fallbackFullName: `${pFirst} ${pLast}`,
  });

  const mFirst = (input.matriarchFirstName || "").trim() || "Matriarch";
  const mMid = (input.matriarchMiddleName || "").trim();
  const mLast = (input.matriarchLastName || "").trim() || surname;
  const mFull = composeFullName({
    firstName: mFirst,
    middleName: mMid,
    lastName: mLast,
    fallbackFullName: `${mFirst} ${mLast}`,
  });

  const initialOverride: PartialSiteConfig = {
    demoWiped: true,
    family: {
      ...blank.family,
      siteTitle: `${surname} ClanRoots`,
      surname,
      origin: input.origin?.trim() || "Ancestral Origin (Click Edit to Set)",
      motto: "Connected by roots, united by history.",
    },
    founders: {
      patriarch: {
        ...blank.founders.patriarch,
        fullName: pFull,
        shortName: pFirst,
      },
      matriarch: {
        ...blank.founders.matriarch,
        fullName: mFull,
        shortName: mFirst,
      },
    },
    branches: blank.branches,
    tree: {
      rootUnionId: "u-root",
      people: [
        {
          id: "p-root-a",
          firstName: pFirst,
          middleName: pMid,
          lastName: pLast,
          fullName: pFull,
          nickname: pFirst,
          born: "",
          died: "",
          branch: "root",
          photoUrl: "",
          roleOrOccupation: "Root / Progenitor",
          location: input.origin?.trim() || "",
          socialHandle: "",
          notes: "",
        },
        {
          id: "p-root-b",
          firstName: mFirst,
          middleName: mMid,
          lastName: mLast,
          fullName: mFull,
          nickname: mFirst,
          born: "",
          died: "",
          branch: "root",
          photoUrl: "",
          roleOrOccupation: "Root / Progenitor",
          location: input.origin?.trim() || "",
          socialHandle: "",
          notes: "",
        },
      ],
      unions: [
        {
          id: "u-root",
          personAId: "p-root-a",
          personBId: "p-root-b",
          marriedYear: "",
          childrenIds: [],
        },
      ],
    },
    reunion: {
      ...blank.reunion,
      theme: `${formatFamilyName(surname)} Gathering`,
      coordinatorEmail: ownerEmail,
      reunionEmail: ownerEmail,
    },
    gallery: [],
  };

  const clanDisplayName = formatClanName(surname);
  const pool = getPool();

  if (pool) {
    await ensurePgSchema(pool);
    const existing = await pool.query(
      "SELECT slug FROM clan_spaces WHERE slug = $1 LIMIT 1",
      [baseSlug]
    );
    if (existing.rows.length > 0) {
      throw new Error(
        `Clan link code '${baseSlug}' is already taken. Try adding your hometown or year (e.g. '${baseSlug}-malolos').`
      );
    }

    await pool.query(
      `INSERT INTO clan_spaces (
        slug, name, owner_email, passcode_hash, config, relatives, next_relative_id
      ) VALUES ($1, $2, $3, $4, $5::jsonb, '[]'::jsonb, 1)`,
      [
        baseSlug,
        clanDisplayName,
        ownerEmail,
        passcodeHash,
        JSON.stringify(initialOverride),
      ]
    );

    const cfg = await getSiteConfig(baseSlug);
    return {
      clan: {
        slug: baseSlug,
        name: clanDisplayName,
        ownerEmail,
        isDefault: false,
      },
      config: cfg,
    };
  }

  const store = await readLocalStore();
  store.clans = store.clans || {};
  if (store.clans[baseSlug]) {
    throw new Error(
      `Clan link code '${baseSlug}' is already taken. Try adding your hometown or year (e.g. '${baseSlug}-malolos').`
    );
  }

  const now = new Date().toISOString();
  store.clans[baseSlug] = {
    slug: baseSlug,
    name: clanDisplayName,
    ownerEmail,
    passcodeHash,
    config: initialOverride,
    relatives: [],
    nextRelativeId: 1,
    createdAt: now,
    updatedAt: now,
  };
  await writeLocalStore(store);

  const cfg = await getSiteConfig(baseSlug);
  return {
    clan: {
      slug: baseSlug,
      name: clanDisplayName,
      ownerEmail,
      isDefault: false,
    },
    config: cfg,
  };
}

export async function findClansByEmailOrSlug(
  query: string
): Promise<ClanMetaInfo[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const slugCandidate = normalizeClanSlug(q);
  const pool = getPool();

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      `SELECT slug, name, owner_email
       FROM clan_spaces
       WHERE slug != 'default'
         AND (LOWER(owner_email) = $1 OR slug = $2)
       ORDER BY created_at DESC`,
      [q, slugCandidate]
    );
    return res.rows.map((r) => ({
      slug: String(r.slug),
      name: String(r.name),
      ownerEmail: String(r.owner_email),
      isDefault: false,
    }));
  }

  const store = await readLocalStore();
  const clansMap = store.clans || {};
  const matches: ClanMetaInfo[] = [];
  for (const rec of Object.values(clansMap)) {
    if (
      rec.ownerEmail.toLowerCase() === q ||
      rec.slug === slugCandidate
    ) {
      matches.push({
        slug: rec.slug,
        name: rec.name,
        ownerEmail: rec.ownerEmail,
        isDefault: false,
      });
    }
  }
  return matches;
}

export async function updateClanOwnerPasscode(input: {
  clanSlug: string;
  ownerEmail: string;
  newPasscode: string;
}): Promise<void> {
  const slug = normalizeClanSlug(input.clanSlug);
  const email = input.ownerEmail.trim().toLowerCase();
  const nextHash = hashClanPasscode(input.newPasscode);
  const pool = getPool();

  if (slug === "default") {
    throw new Error(
      "The Primary Clan passcode can only be updated via the FAMILY_PASSCODE environment variable."
    );
  }

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      "SELECT owner_email FROM clan_spaces WHERE slug = $1 LIMIT 1",
      [slug]
    );
    if (!res.rows[0]) {
      throw new Error("Clan not found.");
    }
    if (String(res.rows[0].owner_email).toLowerCase() !== email) {
      throw new Error("Owner email does not match the creator email for this clan.");
    }
    await pool.query(
      "UPDATE clan_spaces SET passcode_hash = $1, updated_at = NOW() WHERE slug = $2",
      [nextHash, slug]
    );
    return;
  }

  const store = await readLocalStore();
  const rec = store.clans?.[slug];
  if (!rec) throw new Error("Clan not found.");
  if (rec.ownerEmail.toLowerCase() !== email) {
    throw new Error("Owner email does not match the creator email for this clan.");
  }
  rec.passcodeHash = nextHash;
  rec.updatedAt = new Date().toISOString();
  await writeLocalStore(store);
}

/**
 * The slugs of clans whose owners have opted into the Clan Map.
 *
 * Deliberately tiny and deliberately separate from the Clan Map module: this is
 * the one fact the rest of the app is allowed to know about publication.
 */
export async function listPublishedClanSlugs(): Promise<string[]> {
  try {
    const pool = getPool();
    if (pool) {
      await ensurePgSchema(pool);
      // opt-in tables are created lazily by the Clan Map module; a missing
      // table simply means nobody has published anything yet
      const exists = await pool.query<{ ok: boolean }>(
        "SELECT to_regclass('public.clan_publication') IS NOT NULL AS ok"
      );
      if (!exists.rows[0]?.ok) return [];
      const res = await pool.query(
        "SELECT clan_slug FROM clan_publication WHERE published = TRUE"
      );
      return res.rows.map((r) => String(r.clan_slug));
    }
    const fs = await import("fs/promises");
    const path = await import("path");
    const raw = await fs.readFile(
      path.join(process.cwd(), "data", "clan-map.json"),
      "utf8"
    );
    const parsed = JSON.parse(raw) as {
      publications?: Record<string, { published?: boolean }>;
    };
    return Object.entries(parsed.publications ?? {})
      .filter(([, v]) => v?.published)
      .map(([k]) => k);
  } catch {
    return [];
  }
}

export async function getSiteConfig(explicitClanSlug?: string): Promise<SiteConfig> {
  const requestedSlug = await resolveClanSlug(explicitClanSlug);
  const allClans = await getAllClanConfigsForBridges();

  // No silent fallback. `|| allClans[0]` used to render whichever clan happened
  // to be first for ANY unknown slug — which, once the demo and the real family
  // are separate, is a private family shown to a stranger who mistyped a link.
  // Unknown resolves to the demo, deliberately and visibly.
  const matched =
    allClans.find((c) => c.slug === requestedSlug) ||
    allClans.find((c) => c.slug === "default") ||
    allClans[0];
  const activeSlug = matched.slug;
  const cfg = deepClone(matched.config);

  cfg.clan = {
    slug: activeSlug,
    name: formatClanName(matched.name || cfg.family.surname),
    ownerEmail: matched.ownerEmail,
    isDefault: activeSlug === "default",
  };

  // The root space has no family. Return the product's own neutral config before
  // anything of the sample family can reach a page, a payload or an export.
  if (activeSlug === "default") {
    const root = createRootSpaceConfig();
    root.clan = { ...cfg.clan, name: "ClanRoots" };
    root.crossClanMatches = [];
    return root;
  }

  // ── the privacy boundary ─────────────────────────────────────────────────
  //
  // Bridge detection compares this clan's names against other clans' names. If
  // it could see EVERY clan, then "is clan B published?" would be answerable by
  // finding a match against it — which would make the Clan Map's publish switch
  // a display filter rather than a privacy control.
  //
  // So a clan is only ever a candidate here if it has published a stub. A clan
  // that has not opted in is invisible to this comparison entirely.
  const publishedSlugs = new Set(await listPublishedClanSlugs());
  cfg.crossClanMatches = detectCrossClanBridges(
    activeSlug,
    cfg,
    allClans.filter(
      (c) => c.slug !== activeSlug && publishedSlugs.has(c.slug)
    )
  );

  // ...and a match is only a MATCH. Turning it into a relationship the family
  // can see is the Clan Map's job, and it files each one as a request that the
  // other clan has to accept — see lib/clan-map-links.ts.

  return cfg;
}

export async function updateSiteConfigSection(
  partial: PartialSiteConfig,
  explicitClanSlug?: string
): Promise<SiteConfig> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);
  const pool = getPool();

  if (activeSlug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      const currentRes = await pool.query(
        "SELECT config, name FROM clan_spaces WHERE slug = $1 LIMIT 1",
        [activeSlug]
      );
      if (currentRes.rows[0]) {
        const existing =
          (currentRes.rows[0].config as PartialSiteConfig) || null;
        const mergedOverride = mergePartialOverrides(existing, partial);
        const nextName = mergedOverride.family?.surname
          ? formatClanName(mergedOverride.family.surname)
          : String(currentRes.rows[0].name);
        await pool.query(
          "UPDATE clan_spaces SET config = $1::jsonb, name = $2, updated_at = NOW() WHERE slug = $3",
          [JSON.stringify(mergedOverride), nextName, activeSlug]
        );
        return getSiteConfig(activeSlug);
      }
    } else {
      const store = await readLocalStore();
      const rec = store.clans?.[activeSlug];
      if (rec) {
        rec.config = mergePartialOverrides(rec.config, partial);
        if (rec.config.family?.surname) {
          rec.name = formatClanName(rec.config.family.surname);
        }
        rec.updatedAt = new Date().toISOString();
        await writeLocalStore(store);
        return getSiteConfig(activeSlug);
      }
    }
  }

  if (pool) {
    await ensurePgSchema(pool);
    const currentRes = await pool.query(
      "SELECT config FROM site_config WHERE id = 1 LIMIT 1"
    );
    const existing = (currentRes.rows[0]?.config as PartialSiteConfig) || null;
    const mergedOverride = mergePartialOverrides(existing, partial);

    await pool.query(
      `INSERT INTO site_config (id, config, updated_at)
       VALUES (1, $1::jsonb, NOW())
       ON CONFLICT (id)
       DO UPDATE SET config = EXCLUDED.config, updated_at = NOW()`,
      [JSON.stringify(mergedOverride)]
    );

    return getSiteConfig("default");
  }

  const store = await readLocalStore();
  store.siteConfigOverride = mergePartialOverrides(
    store.siteConfigOverride,
    partial
  );
  await writeLocalStore(store);
  return getSiteConfig("default");
}

export async function resetSiteConfig(
  explicitClanSlug?: string
): Promise<SiteConfig> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);
  if (activeSlug !== "default") {
    return wipeAllDemoData(activeSlug);
  }

  await createRestorePoint({
    clanSlug: "default",
    label: "Auto-checkpoint before Reset to Demo Defaults",
    trigger: "auto-before-wipe",
  }).catch(() => undefined);

  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    await pool.query("DELETE FROM site_config WHERE id = 1");
    // Re-seed demo relatives if directory was wiped
    const countRes = await pool.query(
      "SELECT COUNT(*)::int AS cnt FROM relatives"
    );
    if ((countRes.rows[0]?.cnt ?? 0) === 0) {
      for (const rel of SEED_RELATIVES) {
        await pool.query(
          `INSERT INTO relatives (
            household_name, contact_name, email, phone, city, branch,
            connection, attendance, party_size, lodging_preference,
            dietary_notes, message, avatar_url, registered_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
          ON CONFLICT (email) DO NOTHING`,
          [
            rel.householdName,
            rel.contactName,
            rel.email.toLowerCase(),
            rel.phone,
            rel.city,
            rel.branch,
            rel.connection,
            rel.attendance,
            rel.partySize,
            rel.lodgingPreference,
            rel.dietaryNotes,
            rel.message,
            rel.avatarUrl,
            rel.registeredAt,
          ]
        );
      }
    }
    return getSiteConfig("default");
  }

  const store = await readLocalStore();
  store.siteConfigOverride = null;
  if (store.relatives.length === 0) {
    store.relatives = SEED_RELATIVES.map((r, idx) => ({
      ...r,
      email: r.email.toLowerCase(),
      id: idx + 1,
    }));
    store.nextRelativeId = SEED_RELATIVES.length + 1;
  }
  await writeLocalStore(store);
  return getSiteConfig("default");
}

/**
 * Wipes all sample/demo data (family identity, tree, sample_### photos, gallery, and demo households)
 * so the organiser can build their real family tree from a clean slate.
 */
export async function wipeAllDemoData(
  explicitClanSlug?: string
): Promise<SiteConfig> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);

  await createRestorePoint({
    clanSlug: activeSlug,
    label: "Auto-checkpoint before Wipe Data",
    trigger: "auto-before-wipe",
  }).catch(() => undefined);

  const blank = createBlankWipedConfig();
  const wipedOverride: PartialSiteConfig = {
    demoWiped: true,
    family: blank.family,
    founders: blank.founders,
    branches: blank.branches,
    tree: blank.tree,
    reunion: blank.reunion,
    gallery: [],
  };

  const pool = getPool();
  if (activeSlug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      await pool.query(
        "UPDATE clan_spaces SET config = $1::jsonb, relatives = '[]'::jsonb, next_relative_id = 1, updated_at = NOW() WHERE slug = $2",
        [JSON.stringify(wipedOverride), activeSlug]
      );
      return getSiteConfig(activeSlug);
    }
    const store = await readLocalStore();
    const rec = store.clans?.[activeSlug];
    if (rec) {
      rec.config = wipedOverride;
      rec.relatives = [];
      rec.nextRelativeId = 1;
      rec.updatedAt = new Date().toISOString();
      await writeLocalStore(store);
      return getSiteConfig(activeSlug);
    }
  }

  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `INSERT INTO site_config (id, config, updated_at)
       VALUES (1, $1::jsonb, NOW())
       ON CONFLICT (id)
       DO UPDATE SET config = EXCLUDED.config, updated_at = NOW()`,
      [JSON.stringify(wipedOverride)]
    );
    await pool.query("DELETE FROM relatives");
    return getSiteConfig("default");
  }

  const store = await readLocalStore();
  store.siteConfigOverride = wipedOverride;
  store.relatives = [];
  store.nextRelativeId = 1;
  await writeLocalStore(store);
  return getSiteConfig("default");
}

function mapPgRowToRelative(row: Record<string, unknown>): RelativeRecord {
  const branchRaw = String(row.branch || "daniel");
  return {
    id: Number(row.id),
    householdName: String(row.household_name || ""),
    contactName: String(row.contact_name || ""),
    email: String(row.email || ""),
    phone: String(row.phone || ""),
    city: String(row.city || ""),
    branch: isBranchSlug(branchRaw) ? branchRaw : "daniel",
    connection: String(row.connection || ""),
    attendance:
      row.attendance === "maybe" || row.attendance === "unable"
        ? row.attendance
        : "attending",
    partySize: Number(row.party_size || 1),
    lodgingPreference: String(row.lodging_preference || ""),
    dietaryNotes: String(row.dietary_notes || ""),
    message: String(row.message || ""),
    avatarUrl: String(row.avatar_url || ""),
    registeredAt:
      row.registered_at instanceof Date
        ? row.registered_at.toISOString()
        : String(row.registered_at || new Date().toISOString()),
  };
}

export async function listRelatives(
  explicitClanSlug?: string
): Promise<RelativeRecord[]> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);
  // The root space has no household directory. Its rows were the sample family's
  // (names, emails, phone numbers) and must not be served from the front door.
  if (activeSlug === "default") return [];
  const pool = getPool();

  if (activeSlug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      const res = await pool.query(
        "SELECT relatives FROM clan_spaces WHERE slug = $1 LIMIT 1",
        [activeSlug]
      );
      const arr = (res.rows[0]?.relatives as RelativeRecord[]) || [];
      return [...arr].sort((a, b) =>
        b.registeredAt.localeCompare(a.registeredAt)
      );
    }
    const store = await readLocalStore();
    const arr = store.clans?.[activeSlug]?.relatives || [];
    return [...arr].sort((a, b) =>
      b.registeredAt.localeCompare(a.registeredAt)
    );
  }

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      "SELECT * FROM relatives ORDER BY registered_at DESC, id DESC"
    );
    return res.rows.map(mapPgRowToRelative);
  }

  const store = await readLocalStore();
  return [...store.relatives].sort((a, b) =>
    b.registeredAt.localeCompare(a.registeredAt)
  );
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("DUPLICATE_EMAIL");
  }
}

export async function addRelative(
  input: Omit<RelativeRecord, "id" | "registeredAt">,
  explicitClanSlug?: string
): Promise<RelativeRecord> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);
  const normalizedEmail = input.email.trim().toLowerCase();
  const pool = getPool();

  if (activeSlug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      const res = await pool.query(
        "SELECT relatives, next_relative_id FROM clan_spaces WHERE slug = $1 LIMIT 1",
        [activeSlug]
      );
      if (res.rows[0]) {
        const list = Array.isArray(res.rows[0].relatives)
          ? ([...res.rows[0].relatives] as RelativeRecord[])
          : [];
        if (list.some((r) => r.email.toLowerCase() === normalizedEmail)) {
          throw new DuplicateEmailError();
        }
        const nextId = Number(res.rows[0].next_relative_id || list.length + 1);
        const created: RelativeRecord = {
          ...input,
          email: normalizedEmail,
          id: nextId,
          registeredAt: new Date().toISOString(),
        };
        list.push(created);
        await pool.query(
          "UPDATE clan_spaces SET relatives = $1::jsonb, next_relative_id = $2, updated_at = NOW() WHERE slug = $3",
          [JSON.stringify(list), nextId + 1, activeSlug]
        );
        return created;
      }
    } else {
      const store = await readLocalStore();
      const rec = store.clans?.[activeSlug];
      if (rec) {
        if (
          rec.relatives.some((r) => r.email.toLowerCase() === normalizedEmail)
        ) {
          throw new DuplicateEmailError();
        }
        const created: RelativeRecord = {
          ...input,
          email: normalizedEmail,
          id: rec.nextRelativeId++,
          registeredAt: new Date().toISOString(),
        };
        rec.relatives.push(created);
        rec.updatedAt = new Date().toISOString();
        await writeLocalStore(store);
        return created;
      }
    }
  }

  if (pool) {
    await ensurePgSchema(pool);
    const existing = await pool.query(
      "SELECT id FROM relatives WHERE LOWER(email) = $1 LIMIT 1",
      [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      throw new DuplicateEmailError();
    }

    try {
      const res = await pool.query(
        `INSERT INTO relatives (
          household_name, contact_name, email, phone, city, branch,
          connection, attendance, party_size, lodging_preference,
          dietary_notes, message, avatar_url
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
        RETURNING *`,
        [
          input.householdName,
          input.contactName,
          normalizedEmail,
          input.phone,
          input.city,
          input.branch,
          input.connection,
          input.attendance,
          input.partySize,
          input.lodgingPreference,
          input.dietaryNotes,
          input.message,
          input.avatarUrl,
        ]
      );
      return mapPgRowToRelative(res.rows[0]);
    } catch (err: unknown) {
      const pgErr = err as { code?: string };
      if (pgErr && pgErr.code === "23505") {
        throw new DuplicateEmailError();
      }
      throw err;
    }
  }

  const store = await readLocalStore();
  if (store.relatives.some((r) => r.email.toLowerCase() === normalizedEmail)) {
    throw new DuplicateEmailError();
  }

  const created: RelativeRecord = {
    ...input,
    email: normalizedEmail,
    id: store.nextRelativeId++,
    registeredAt: new Date().toISOString(),
  };
  store.relatives.push(created);
  await writeLocalStore(store);
  return created;
}

export async function updateRelativePhotoByEmail(
  email: string,
  avatarUrl: string,
  explicitClanSlug?: string
): Promise<RelativeRecord | null> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);
  const normalizedEmail = email.trim().toLowerCase();
  const pool = getPool();

  if (activeSlug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      const res = await pool.query(
        "SELECT relatives FROM clan_spaces WHERE slug = $1 LIMIT 1",
        [activeSlug]
      );
      if (!res.rows[0]) return null;
      const list = Array.isArray(res.rows[0].relatives)
        ? ([...res.rows[0].relatives] as RelativeRecord[])
        : [];
      const target = list.find(
        (r) => r.email.toLowerCase() === normalizedEmail
      );
      if (!target) return null;
      target.avatarUrl = avatarUrl;
      await pool.query(
        "UPDATE clan_spaces SET relatives = $1::jsonb, updated_at = NOW() WHERE slug = $2",
        [JSON.stringify(list), activeSlug]
      );
      return target;
    }
    const store = await readLocalStore();
    const rec = store.clans?.[activeSlug];
    if (!rec) return null;
    const target = rec.relatives.find(
      (r) => r.email.toLowerCase() === normalizedEmail
    );
    if (!target) return null;
    target.avatarUrl = avatarUrl;
    rec.updatedAt = new Date().toISOString();
    await writeLocalStore(store);
    return target;
  }

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      `UPDATE relatives
       SET avatar_url = $1
       WHERE LOWER(email) = $2
       RETURNING *`,
      [avatarUrl, normalizedEmail]
    );
    if (res.rows.length === 0) return null;
    return mapPgRowToRelative(res.rows[0]);
  }

  const store = await readLocalStore();
  const target = store.relatives.find(
    (r) => r.email.toLowerCase() === normalizedEmail
  );
  if (!target) return null;
  target.avatarUrl = avatarUrl;
  await writeLocalStore(store);
  return target;
}

const MAX_RESTORE_POINTS_PER_CLAN = 25;

async function captureClanRawSnapshot(clanSlug: string): Promise<{
  configSnapshot: PartialSiteConfig | null;
  relativesSnapshot: RelativeRecord[];
  nextRelativeId: number;
  resolvedConfig: SiteConfig;
}> {
  const slug = normalizeClanSlug(clanSlug);
  const pool = getPool();

  if (slug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      const res = await pool.query(
        "SELECT config, relatives, next_relative_id FROM clan_spaces WHERE slug = $1 LIMIT 1",
        [slug]
      );
      if (!res.rows[0]) {
        throw new Error(`Clan "${slug}" not found.`);
      }
      const cfgOverride = (res.rows[0].config as PartialSiteConfig) || null;
      const rels = Array.isArray(res.rows[0].relatives)
        ? (deepClone(res.rows[0].relatives) as RelativeRecord[])
        : [];
      const nextId = Number(res.rows[0].next_relative_id || rels.length + 1);
      return {
        configSnapshot: deepClone(cfgOverride),
        relativesSnapshot: rels,
        nextRelativeId: nextId,
        resolvedConfig: mergeWithDefaults(cfgOverride),
      };
    }

    const store = await readLocalStore();
    const rec = store.clans?.[slug];
    if (!rec) {
      throw new Error(`Clan "${slug}" not found.`);
    }
    return {
      configSnapshot: deepClone(rec.config),
      relativesSnapshot: deepClone(rec.relatives),
      nextRelativeId: rec.nextRelativeId || rec.relatives.length + 1,
      resolvedConfig: mergeWithDefaults(rec.config),
    };
  }

  // Primary ("default") clan
  if (pool) {
    await ensurePgSchema(pool);
    const [cfgRes, relRes] = await Promise.all([
      pool.query("SELECT config FROM site_config WHERE id = 1 LIMIT 1"),
      pool.query("SELECT * FROM relatives ORDER BY id ASC"),
    ]);
    const cfgOverride = (cfgRes.rows[0]?.config as PartialSiteConfig) || null;
    const rels = relRes.rows.map(mapPgRowToRelative);
    const maxId = rels.reduce((acc, r) => Math.max(acc, r.id), 0);
    return {
      configSnapshot: deepClone(cfgOverride),
      relativesSnapshot: rels,
      nextRelativeId: maxId + 1,
      resolvedConfig: mergeWithDefaults(cfgOverride),
    };
  }

  const store = await readLocalStore();
  return {
    configSnapshot: deepClone(store.siteConfigOverride),
    relativesSnapshot: deepClone(store.relatives),
    nextRelativeId: store.nextRelativeId || store.relatives.length + 1,
    resolvedConfig: mergeWithDefaults(store.siteConfigOverride),
  };
}

export async function listRestorePoints(
  explicitClanSlug?: string
): Promise<RestorePointMeta[]> {
  const activeSlug = await resolveClanSlug(explicitClanSlug);
  const pool = getPool();

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      `SELECT id, clan_slug, label, trigger_type, people_count, unions_count, households_count, gallery_count, created_at
       FROM clan_restore_points
       WHERE clan_slug = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [activeSlug, MAX_RESTORE_POINTS_PER_CLAN]
    );
    return res.rows.map((r) => ({
      id: String(r.id),
      clanSlug: String(r.clan_slug),
      label: String(r.label),
      trigger:
        r.trigger_type === "auto-before-wipe" ||
        r.trigger_type === "auto-before-restore"
          ? r.trigger_type
          : "manual",
      peopleCount: Number(r.people_count || 0),
      unionsCount: Number(r.unions_count || 0),
      householdsCount: Number(r.households_count || 0),
      galleryCount: Number(r.gallery_count || 0),
      createdAt:
        r.created_at instanceof Date
          ? r.created_at.toISOString()
          : String(r.created_at || new Date().toISOString()),
    }));
  }

  const store = await readLocalStore();
  const list = (store.restorePoints || [])
    .filter((rp) => rp.clanSlug === activeSlug)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_RESTORE_POINTS_PER_CLAN);

  return list.map(
    ({
      id,
      clanSlug,
      label,
      trigger,
      peopleCount,
      unionsCount,
      householdsCount,
      galleryCount,
      createdAt,
    }) => ({
      id,
      clanSlug,
      label,
      trigger,
      peopleCount,
      unionsCount,
      householdsCount,
      galleryCount,
      createdAt,
    })
  );
}

export async function createRestorePoint(input?: {
  clanSlug?: string;
  label?: string;
  trigger?: "manual" | "auto-before-wipe" | "auto-before-restore";
}): Promise<RestorePointMeta> {
  const activeSlug = await resolveClanSlug(input?.clanSlug);
  const snap = await captureClanRawSnapshot(activeSlug);
  const now = new Date().toISOString();
  const id = `rp-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const trigger = input?.trigger || "manual";
  const label =
    (input?.label || "").trim() ||
    `Restore Point · ${new Date(now).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    })}`;

  const meta: RestorePointMeta = {
    id,
    clanSlug: activeSlug,
    label,
    trigger,
    peopleCount: snap.resolvedConfig.tree.people.length,
    unionsCount: snap.resolvedConfig.tree.unions.length,
    householdsCount: snap.relativesSnapshot.length,
    galleryCount: snap.resolvedConfig.gallery.length,
    createdAt: now,
  };

  const pool = getPool();
  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `INSERT INTO clan_restore_points (
        id, clan_slug, label, trigger_type,
        people_count, unions_count, households_count, gallery_count,
        config_snapshot, relatives_snapshot, next_relative_id, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12)`,
      [
        meta.id,
        meta.clanSlug,
        meta.label,
        meta.trigger,
        meta.peopleCount,
        meta.unionsCount,
        meta.householdsCount,
        meta.galleryCount,
        snap.configSnapshot === null
          ? null
          : JSON.stringify(snap.configSnapshot),
        JSON.stringify(snap.relativesSnapshot),
        snap.nextRelativeId,
        meta.createdAt,
      ]
    );
    // Prune older restore points beyond MAX_RESTORE_POINTS_PER_CLAN
    await pool.query(
      `DELETE FROM clan_restore_points
       WHERE clan_slug = $1
         AND id NOT IN (
           SELECT id FROM clan_restore_points
           WHERE clan_slug = $1
           ORDER BY created_at DESC
           LIMIT $2
         )`,
      [activeSlug, MAX_RESTORE_POINTS_PER_CLAN]
    );
    return meta;
  }

  const store = await readLocalStore();
  const fullRecord: RestorePointRecord = {
    ...meta,
    configSnapshot: snap.configSnapshot,
    relativesSnapshot: snap.relativesSnapshot,
    nextRelativeId: snap.nextRelativeId,
  };
  const others = (store.restorePoints || []).filter(
    (r) => r.clanSlug !== activeSlug
  );
  const sameClan = [
    fullRecord,
    ...(store.restorePoints || []).filter((r) => r.clanSlug === activeSlug),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_RESTORE_POINTS_PER_CLAN);
  store.restorePoints = [...sameClan, ...others];
  await writeLocalStore(store);
  return meta;
}

export async function applyRestorePoint(input: {
  id: string;
  clanSlug?: string;
}): Promise<{ restoredMeta: RestorePointMeta; config: SiteConfig }> {
  const activeSlug = await resolveClanSlug(input.clanSlug);
  const pool = getPool();

  let target: RestorePointRecord | null = null;
  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      `SELECT * FROM clan_restore_points WHERE id = $1 AND clan_slug = $2 LIMIT 1`,
      [input.id, activeSlug]
    );
    if (res.rows[0]) {
      const r = res.rows[0];
      target = {
        id: String(r.id),
        clanSlug: String(r.clan_slug),
        label: String(r.label),
        trigger:
          r.trigger_type === "auto-before-wipe" ||
          r.trigger_type === "auto-before-restore"
            ? r.trigger_type
            : "manual",
        peopleCount: Number(r.people_count || 0),
        unionsCount: Number(r.unions_count || 0),
        householdsCount: Number(r.households_count || 0),
        galleryCount: Number(r.gallery_count || 0),
        configSnapshot:
          r.config_snapshot === null || r.config_snapshot === undefined
            ? null
            : (r.config_snapshot as PartialSiteConfig),
        relativesSnapshot: Array.isArray(r.relatives_snapshot)
          ? (r.relatives_snapshot as RelativeRecord[])
          : [],
        nextRelativeId: Number(r.next_relative_id || 1),
        createdAt:
          r.created_at instanceof Date
            ? r.created_at.toISOString()
            : String(r.created_at || new Date().toISOString()),
      };
    }
  } else {
    const store = await readLocalStore();
    target =
      (store.restorePoints || []).find(
        (r) => r.id === input.id && r.clanSlug === activeSlug
      ) || null;
  }

  if (!target) {
    throw new Error("Restore point not found for this clan.");
  }

  // Save a safety checkpoint right before rolling back
  await createRestorePoint({
    clanSlug: activeSlug,
    label: `Auto-checkpoint before restoring "${target.label}"`,
    trigger: "auto-before-restore",
  }).catch(() => undefined);

  if (activeSlug !== "default") {
    if (pool) {
      await ensurePgSchema(pool);
      await pool.query(
        `UPDATE clan_spaces
         SET config = $1::jsonb, relatives = $2::jsonb, next_relative_id = $3, updated_at = NOW()
         WHERE slug = $4`,
        [
          JSON.stringify(target.configSnapshot || {}),
          JSON.stringify(target.relativesSnapshot),
          target.nextRelativeId,
          activeSlug,
        ]
      );
    } else {
      const store = await readLocalStore();
      const rec = store.clans?.[activeSlug];
      if (!rec) throw new Error("Clan not found.");
      rec.config = deepClone(target.configSnapshot || {});
      rec.relatives = deepClone(target.relativesSnapshot);
      rec.nextRelativeId = target.nextRelativeId;
      rec.updatedAt = new Date().toISOString();
      await writeLocalStore(store);
    }
  } else {
    if (pool) {
      await ensurePgSchema(pool);
      if (target.configSnapshot === null) {
        await pool.query("DELETE FROM site_config WHERE id = 1");
      } else {
        await pool.query(
          `INSERT INTO site_config (id, config, updated_at)
           VALUES (1, $1::jsonb, NOW())
           ON CONFLICT (id)
           DO UPDATE SET config = EXCLUDED.config, updated_at = NOW()`,
          [JSON.stringify(target.configSnapshot)]
        );
      }
      await pool.query("DELETE FROM relatives");
      for (const rel of target.relativesSnapshot) {
        await pool.query(
          `INSERT INTO relatives (
            household_name, contact_name, email, phone, city, branch,
            connection, attendance, party_size, lodging_preference,
            dietary_notes, message, avatar_url, registered_at
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
          ON CONFLICT (email) DO NOTHING`,
          [
            rel.householdName,
            rel.contactName,
            rel.email.toLowerCase(),
            rel.phone,
            rel.city,
            rel.branch,
            rel.connection,
            rel.attendance,
            rel.partySize,
            rel.lodgingPreference,
            rel.dietaryNotes,
            rel.message,
            rel.avatarUrl,
            rel.registeredAt,
          ]
        );
      }
    } else {
      const store = await readLocalStore();
      store.siteConfigOverride = deepClone(target.configSnapshot);
      store.relatives = deepClone(target.relativesSnapshot);
      store.nextRelativeId = target.nextRelativeId;
      await writeLocalStore(store);
    }
  }

  const config = await getSiteConfig(activeSlug);
  const { configSnapshot: _c, relativesSnapshot: _r, nextRelativeId: _n, ...meta } =
    target;
  void _c;
  void _r;
  void _n;
  return { restoredMeta: meta, config };
}

export async function deleteRestorePoint(input: {
  id: string;
  clanSlug?: string;
}): Promise<void> {
  const activeSlug = await resolveClanSlug(input.clanSlug);
  const pool = getPool();

  if (pool) {
    await ensurePgSchema(pool);
    await pool.query(
      `DELETE FROM clan_restore_points WHERE id = $1 AND clan_slug = $2`,
      [input.id, activeSlug]
    );
    return;
  }

  const store = await readLocalStore();
  store.restorePoints = (store.restorePoints || []).filter(
    (r) => !(r.id === input.id && r.clanSlug === activeSlug)
  );
  await writeLocalStore(store);
}

export async function checkDatabaseHealth(): Promise<{
  ok: boolean;
  driver: "postgresql" | "local-json-fallback";
  timestamp: string;
  details?: string;
}> {
  const pool = getPool();
  if (pool) {
    try {
      await ensurePgSchema(pool);
      await pool.query("SELECT 1");
      return {
        ok: true,
        driver: "postgresql",
        timestamp: new Date().toISOString(),
      };
    } catch (err: unknown) {
      return {
        ok: false,
        driver: "postgresql",
        timestamp: new Date().toISOString(),
        details: err instanceof Error ? err.message : "Database check failed",
      };
    }
  }

  await readLocalStore();
  return {
    ok: true,
    driver: "local-json-fallback",
    timestamp: new Date().toISOString(),
    details:
      "Running with local JSON persistence (set DATABASE_URL to use PostgreSQL).",
  };
}

/**
 * Replace a clan's legacy passcode hash with a salted scrypt one, after the
 * caller has just verified the plaintext against `oldHash`.
 *
 * Compare-and-set: only writes if the stored hash is still `oldHash`, so a
 * passcode change made in the meantime is never overwritten. Returns the new
 * hash, or null if nothing was written.
 */
export async function upgradeClanPasscodeHash(
  clanSlug: string,
  plaintext: string,
  oldHash: string
): Promise<string | null> {
  const slug = normalizeClanSlug(clanSlug);
  if (slug === "default" || !oldHash) return null;
  const nextHash = hashClanPasscode(plaintext);
  const pool = getPool();

  if (pool) {
    await ensurePgSchema(pool);
    const res = await pool.query(
      "UPDATE clan_spaces SET passcode_hash = $1 WHERE slug = $2 AND passcode_hash = $3",
      [nextHash, slug, oldHash]
    );
    return res.rowCount ? nextHash : null;
  }

  const store = await readLocalStore();
  const rec = store.clans?.[slug];
  if (!rec || rec.passcodeHash !== oldHash) return null;
  rec.passcodeHash = nextHash;
  await writeLocalStore(store);
  return nextHash;
}
