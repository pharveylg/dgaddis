import { parseBirthYearNum, parseStructuredName } from "@/lib/family";

/**
 * ── is this the same person in two clans? ──────────────────────────────────
 *
 * Used by the Clan Map to merge a member who appears in two clans' trees into
 * ONE node. The basis is the full name AND the birth year — never a nickname or
 * a first name alone, because "Maria Santos" is a very common name and drawing
 * two different women as one person would invent a family connection.
 *
 *   strong  full name matches and both birth years are known and agree (±1,
 *           for estimated dates). Safe to merge on its own.
 *   weak    full name matches but a birth year is missing on one side. Not
 *           enough alone; only merged when the two clans already have a
 *           confirmed link, or the people share a merged parent.
 *   null    different people (names differ, or the birth years disagree).
 */
export type MatchStrength = "strong" | "weak";

/** Titles that are part of how a person is addressed, not of their name. */
const HONORIFICS = new Set([
  "lolo", "lola", "tito", "tita", "tatay", "nanay", "kuya", "ate",
  "mr", "mrs", "ms", "miss", "dr", "engr", "atty", "fr", "sr.", "hon",
]);

/** Matches the placeholder people a new tree starts with. */
const PLACEHOLDER = /^progenitor\b|^new family member/i;

export interface MatchablePerson {
  fullName: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  born?: string;
}

function clean(s: string | undefined | null): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // e-acute to e
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

interface Sig {
  /** first + middle + last as one string, so "Cruz-Santos" equals "Cruz Santos" */
  full: string;
  first: string;
  middle: string;
  last: string;
  suffix: string;
  year: number | null;
}

export function nameSignature(p: MatchablePerson): Sig | null {
  if (PLACEHOLDER.test((p.fullName || "").trim())) return null;
  // "Lolo Marcel Gaddi" is Marcel Gaddi: drop titles BEFORE splitting the name,
  // or the title would be read as the first name.
  const dropTitles = (v: string | undefined) =>
    (v || "")
      .split(/\s+/)
      .filter((t) => t && !HONORIFICS.has(clean(t)))
      .join(" ");
  const parts = parseStructuredName({
    ...p,
    fullName: dropTitles(p.fullName),
    firstName: p.firstName ? dropTitles(p.firstName) : p.firstName,
  });
  const first = clean(parts.firstName);
  const last = clean(parts.lastName);
  if (first.length < 2 || last.length < 2) return null; // too little to compare
  const y = parseBirthYearNum(p.born);
  return {
    full: [first, clean(parts.middleName), last].filter(Boolean).join(" "),
    first,
    middle: clean(parts.middleName),
    last,
    suffix: clean(parts.suffix).replace(/\s/g, ""),
    year: Number.isFinite(y) ? y : null,
  };
}

/** Same middle name, or one is just the other's initial, or one is blank. */
function middleCompatible(a: string, b: string): boolean {
  if (!a || !b) return true;
  if (a === b) return true;
  if (a.length === 1 || b.length === 1) return a[0] === b[0];
  return false;
}

export function matchSignatures(a: Sig, b: Sig): MatchStrength | null {
  // Jr. / Sr. / III are different people: father and son share every other token.
  if (a.suffix && b.suffix && a.suffix !== b.suffix) return null;

  // A woman may be filed under her married surname in one clan and her maiden
  // surname in another; the maiden name then sits in the other record's middle.
  if (a.full !== b.full) {
    if (a.first !== b.first) return null;
    const sameLast = a.last === b.last;
    const maidenSwap =
      (a.middle.length >= 2 && a.middle === b.last) ||
      (b.middle.length >= 2 && b.middle === a.last);
    if (!sameLast && !maidenSwap) return null;
    if (sameLast && !middleCompatible(a.middle, b.middle)) return null;
  }

  if (a.year !== null && b.year !== null) {
    return Math.abs(a.year - b.year) <= 1 ? "strong" : null;
  }
  return "weak";
}

export function matchPeople(
  a: MatchablePerson,
  b: MatchablePerson
): MatchStrength | null {
  const sa = nameSignature(a);
  const sb = nameSignature(b);
  if (!sa || !sb) return null;
  return matchSignatures(sa, sb);
}

function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [longer, shorter] = a.length > b.length ? [a, b] : [b, a];
  return longer.slice(i + 1) === shorter.slice(i);
}

/**
 * For two people who are both children of an already-merged couple. The shared
 * parents vouch for them, so a one-letter spelling variant ("Proserpina" /
 * "Proserphina") is tolerated — but only with the same surname and a birth year
 * that is known on both sides and agrees, so it can never pair strangers.
 */
export function matchChildSignatures(a: Sig, b: Sig): MatchStrength | null {
  const exact = matchSignatures(a, b);
  if (exact) return exact;
  if (a.suffix && b.suffix && a.suffix !== b.suffix) return null;
  if (a.year === null || b.year === null || Math.abs(a.year - b.year) > 1) return null;
  if (a.last !== b.last || a.first.length < 5 || !withinOneEdit(a.first, b.first)) return null;
  if (!middleCompatible(a.middle, b.middle)) return null;
  return "strong";
}
