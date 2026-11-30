export type BranchSlug = "daniel" | "miriam" | "caleb" | "grace";
export type PersonBranch = "root" | BranchSlug;

export const BRANCH_SLUGS: readonly BranchSlug[] = [
  "daniel",
  "miriam",
  "caleb",
  "grace",
] as const;

export const BRANCH_ROMAN: Record<BranchSlug, string> = {
  daniel: "Branch I",
  miriam: "Branch II",
  caleb: "Branch III",
  grace: "Branch IV",
};

export const BRANCH_PORTRAITS: Record<BranchSlug, string> = {
  daniel: "/images/sample_002.jpg",
  miriam: "/images/sample_003.jpg",
  caleb: "/images/sample_004.jpg",
  grace: "/images/sample_005.jpg",
};

export function isSampleImageUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  return /\/images\/sample_\d+\./i.test(url.trim());
}

export function getSampleImageLabel(
  url: string | undefined | null
): string | null {
  if (!url) return null;
  const match = url.trim().match(/\/images\/(sample_\d+)\.[a-z0-9]+$/i);
  return match ? match[1].toLowerCase() : null;
}

export function isBranchSlug(val: string): val is BranchSlug {
  return (BRANCH_SLUGS as readonly string[]).includes(val);
}

export interface FamilyIdentity {
  siteTitle: string;
  surname: string;
  origin: string;
  establishedYear: number;
  foundersMarriageYear: number;
  generationsCount: number;
  grandchildrenCount: number;
  greatGrandchildrenCount: number;
  motto: string;
  heroPortrait: string;
}

export interface FounderProfile {
  fullName: string;
  shortName: string;
  birthYear: string;
  birthplace: string;
  biography: string;
  photoUrl: string;
}

export interface FoundersConfig {
  patriarch: FounderProfile;
  matriarch: FounderProfile;
}

export interface BranchConfig {
  slug: BranchSlug;
  name: string;
  headCouple: string;
  roleLine: string;
  homeCity: string;
  establishedLabel: string;
  elderName: string;
  elderEmail: string;
  story: string;
}

export interface PersonSocialLinks {
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  other?: string;
}

export interface TreePerson {
  id: string;
  firstName?: string;
  middleName?: string; // e.g. maternal/maiden surname — used for cross-clan bridge matching!
  lastName?: string;
  suffix?: string; // e.g. "Jr.", "Sr.", "III", "IV", "MD", "PhD"
  fullName: string;
  nickname?: string;
  born: string;
  died: string;
  branch: PersonBranch;
  photoUrl: string;
  roleOrOccupation?: string;
  location?: string;
  socialHandle?: string; // primary social handle e.g. "@eduardo.delacruz" or "fb.com/..."
  socialLinks?: PersonSocialLinks;
  notes?: string;
}

export interface ClanMetaInfo {
  slug: string; // "default" or e.g. "santos-malolos"
  name: string;
  ownerEmail: string;
  isDefault: boolean;
}

/**
 * ── the Clan Map's public vocabulary ────────────────────────────────────────
 *
 * Everything a clan chooses to publish, and nothing else. Note what is NOT
 * here: no config, no tree, no relatives, no photos, no passcode material.
 * A `ClanStub` is the ONLY shape that may cross from one clan's database into
 * another clan's response, which is what keeps "not published" meaning "not
 * reachable" rather than merely "not listed".
 */
export interface ClanStub {
  slug: string;
  /** the owner said this name is fit to publish; never the raw config surname */
  displayName: string;
  surname: string;
  place: string;
  establishedYear: number;
  memberCount: number;
  /** one of the accent family used by the Family Map, so the map stays of a piece */
  accent: string;
  emblem: "seal";
  /** the seal is the initial, shown when a founder has no portrait */
  initial: string;
  publishedAt: string;

  /**
   * The clan's two founders, and ONLY for a clan that published itself.
   *
   * This is the one place where something other than a name crosses between
   * clans, so the rule is explicit: publishing the clan publishes the faces of
   * its founders. That is the trade the owner makes when they turn publication
   * on, and it is the only face the public map will ever show.
   *
   * Every other person in the clan is a circle with their initials, always —
   * see ClanMapGraph. There is no path from another clan's tree to this
   * payload; `stubFor` reads the founders block and nothing else.
   */
  progenitors: Array<{
    /** first name only — a full legal name is not the map's business */
    name: string;
    /** data URL or /images path; "" when the family never uploaded one */
    photoUrl: string;
    /** what to draw when there is no photo */
    initial: string;
  }>;
}

export type ClanLinkKind = "shared_member" | "intermarriage";
export type ClanLinkStatus = "pending" | "confirmed" | "declined";

/** one piece of evidence: the two people a link is claimed to be about */
export interface ClanLinkEvidence {
  aPersonId: string;
  aFullName: string;
  aBorn: string;
  bPersonId: string;
  bFullName: string;
  bBorn: string;
}

export interface ClanLink {
  id: string;
  clanA: string;
  clanB: string;
  kind: ClanLinkKind;
  status: ClanLinkStatus;
  evidence: ClanLinkEvidence[];
  /** whichever clan raised it — the other one is the one that confirms */
  proposedBy: string;
  createdAt: string;
  confirmedAt: string;
}

/**
 * A link as the PUBLIC map may see it.
 *
 * `ClanLink` carries `evidence`: the full names and birth years of the people
 * on both ends. That is the right shape for the family answering a request,
 * and the wrong shape for a visitor — a confirmed link being public is a fact
 * about two CLANS, not consent to publish the people inside them.
 *
 * So the public read replaces the evidence with how much of it there is. The
 * edge can honestly say "3 family links" without naming one of the three.
 */
export interface PublicClanLink
  extends Omit<ClanLink, "evidence" | "proposedBy"> {
  evidenceCount: number;
}

/** the public map: published clans, and only links both ends confirmed */
export interface ClanMapPayload {
  clans: ClanStub[];
  links: PublicClanLink[];
}

export const CLAN_LINK_KIND_LABEL: Record<ClanLinkKind, string> = {
  shared_member: "Shared member",
  intermarriage: "Intermarriage",
};

export interface CrossClanBridgeMatch {
  localPersonId: string;
  localFullName: string;
  localFirstName: string;
  localMiddleName: string;
  localLastName: string;
  localBorn: string;
  remoteClanSlug: string;
  remoteClanName: string;
  remotePersonId: string;
  remoteFullName: string;
  remoteFirstName: string;
  remoteMiddleName: string;
  remoteLastName: string;
  remoteBorn: string;
  matchType: "exact_member" | "maiden_bridge" | "clan_surname_bridge";
  confidenceLabel: string;
}

export type GalleryCategory =
  | "portrait"
  | "heirloom"
  | "gathering"
  | "homestead";

export interface GalleryPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  yearTaken: string;
  branch: PersonBranch | "all";
  category: GalleryCategory;
  uploadedBy: string;
  createdAt: string;
}

export interface TreeUnion {
  id: string;
  personAId: string;
  personBId: string; // "" when no second parent is recorded
  marriedYear: string; // "" when there is no marriage year to show
  childrenIds: string[];
}

export interface FamilyTreeConfig {
  rootUnionId: string;
  people: TreePerson[];
  unions: TreeUnion[];
}

export interface ReunionHeadlineCard {
  key: "when" | "where" | "programme" | "cost";
  label: string;
  value: string;
  note: string;
}

export interface ReunionConfig {
  status: "tba" | "confirmed";
  editionLabel: string;
  announcement: string;
  theme: string;
  headlines: ReunionHeadlineCard[];
  plannedActivities: string[];
  dates: string;
  registrationNote: string;
  venueName: string;
  venueCity: string;
  streetAddress: string;
  hostLabel: string;
  reunionEmail: string;
  coordinatorName: string;
  coordinatorRole: string;
  coordinatorEmail: string;
  coordinatorPhone: string;
  coverPhoto: string;
}

export interface SiteConfig {
  clan?: ClanMetaInfo;
  crossClanMatches?: CrossClanBridgeMatch[];
  family: FamilyIdentity;
  founders: FoundersConfig;
  branches: Record<BranchSlug, BranchConfig>;
  tree: FamilyTreeConfig;
  reunion: ReunionConfig;
  gallery: GalleryPhoto[];
}

export interface BranchPalette {
  label: string;
  bg: string;
  bgSoft: string;
  border: string;
  text: string;
  badgeBg: string;
  badgeText: string;
  avatarBg: string;
  avatarText: string;
  barClass: string;
  accentHex: string;
}

export const BRANCH_PALETTES: Record<PersonBranch, BranchPalette> = {
  root: {
    label: "Root / Progenitors",
    bg: "bg-parchment-surface",
    bgSoft: "bg-parchment-canvas",
    border: "border-branch-connector",
    text: "text-secondary",
    badgeBg: "bg-secondary-fixed",
    badgeText: "text-on-secondary-fixed-variant",
    avatarBg: "bg-secondary",
    avatarText: "text-on-secondary",
    barClass: "bg-bronze-burnished",
    accentHex: "#7c5815",
  },
  daniel: {
    label: "1st Gen · Branch I",
    bg: "bg-parchment-canvas",
    bgSoft: "bg-surface-container-low",
    border: "border-branch-connector",
    text: "text-primary",
    badgeBg: "bg-primary-fixed",
    badgeText: "text-on-primary-fixed-variant",
    avatarBg: "bg-primary-container",
    avatarText: "text-on-primary-container",
    barClass: "bg-secondary",
    accentHex: "#183b31",
  },
  miriam: {
    label: "1st Gen · Branch II",
    bg: "bg-parchment-canvas",
    bgSoft: "bg-surface-container-low",
    border: "border-branch-connector",
    text: "text-secondary",
    badgeBg: "bg-secondary-fixed/70",
    badgeText: "text-on-secondary-fixed-variant",
    avatarBg: "bg-secondary",
    avatarText: "text-on-secondary",
    barClass: "bg-secondary-container",
    accentHex: "#7c5815",
  },
  caleb: {
    label: "1st Gen · Branch III",
    bg: "bg-parchment-canvas",
    bgSoft: "bg-surface-container-low",
    border: "border-branch-connector",
    text: "text-tertiary",
    badgeBg: "bg-tertiary-fixed",
    badgeText: "text-on-tertiary-fixed-variant",
    avatarBg: "bg-tertiary",
    avatarText: "text-on-tertiary",
    barClass: "bg-tertiary-container",
    accentHex: "#403229",
  },
  grace: {
    label: "1st Gen · Branch IV",
    bg: "bg-parchment-canvas",
    bgSoft: "bg-surface-container-low",
    border: "border-branch-connector",
    text: "text-on-primary-fixed-variant",
    badgeBg: "bg-secondary-fixed/50",
    badgeText: "text-on-secondary-fixed-variant",
    avatarBg: "bg-surface-tint",
    avatarText: "text-on-primary",
    barClass: "bg-primary-container",
    accentHex: "#42655a",
  },
};

export const CONNECTION_OPTIONS = [
  "Direct descendant (1st Gen, 2nd Gen, 3rd Gen…)",
  "In-Law / spouse or partner in the clan",
  "Extended cousin or kin",
  "Family elder guest / archivist",
] as const;

export const ATTENDANCE_OPTIONS = [
  { value: "attending", label: "Hoping to attend when dates are set" },
  { value: "maybe", label: "Tentative — keep our household updated" },
  { value: "unable", label: "Joining the ClanRoots register from afar" },
] as const;

export const LODGING_OPTIONS = [
  "No preference yet (waiting on venue details)",
  "Ancestral estate / shared clan villa block",
  "Nearby resort / hotel block",
  "Staying with Bulacan / Manila kin (day visitor)",
] as const;

export const SHIRT_SIZE_OPTIONS = ["XS", "S", "M", "L", "XL", "2XL", "3XL"] as const;

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  family: {
    siteTitle: "ClanRoots",
    surname: "Dela Cruz",
    origin: "Bulacan Ancestral Homestead",
    establishedYear: 1928,
    foundersMarriageYear: 1928,
    generationsCount: 3, // 3 descendant generations beneath the Root / Progenitors
    grandchildrenCount: 32,
    greatGrandchildrenCount: 85,
    motto: "Connected by roots, united by history.",
    heroPortrait: "/images/sample_001.jpg",
  },
  founders: {
    patriarch: {
      fullName: "Don Marcelo S. Dela Cruz",
      shortName: "Marcelo",
      birthYear: "1904",
      birthplace: "Malolos, Bulacan",
      biography:
        "Progenitor, master carpenter, town council elder and steward of the Bulacan ancestral orchard who recorded every baptism and marriage in his leather ledger.",
      photoUrl: "/images/sample_001.jpg",
    },
    matriarch: {
      fullName: "Doña Engracia Reyes Dela Cruz",
      shortName: "Engracia",
      birthYear: "1908",
      birthplace: "Baliuag, Bulacan",
      biography:
        "Progenitor matriarch, piña embroidery artisan and keeper of family novenas whose long dining table united every generation every Sunday.",
      photoUrl: "/images/sample_001.jpg",
    },
  },
  branches: {
    daniel: {
      slug: "daniel",
      name: "",
      headCouple: "",
      roleLine: "1930 – 2014 · 1st Gen Eldest · Head of Branch I",
      homeCity: "Quezon City & Bulacan",
      establishedLabel: "1st Gen · Branch I",
      elderName: "Eduardo Dela Cruz",
      elderEmail: "eduardo.branch1@delacruzclan.example",
      story:
        "1st Generation eldest branch anchored in Bulacan and Quezon City, spanning civil engineers, educators and merchants who maintain the ancestral homestead.",
    },
    miriam: {
      slug: "miriam",
      name: "",
      headCouple: "",
      roleLine: "1932 – 2019 · 1st Gen Daughter · Branch II (Santos Alliance)",
      homeCity: "Cavite & California",
      establishedLabel: "1st Gen · Branch II",
      elderName: "Lourdes Santos-Reyes",
      elderEmail: "beatriz.branch2@delacruzclan.example",
      story:
        "2nd and 3rd Generation households cataloged across Cavite and California, preserving Lola Engracia's heirloom recipes and Filipiniana archives.",
    },
    caleb: {
      slug: "caleb",
      name: "",
      headCouple: "",
      roleLine: "b. 1935 · 1st Gen Son · Branch III (Cebu Sub-Branch)",
      homeCity: "Cebu & Makati",
      establishedLabel: "1st Gen · Branch III",
      elderName: "Tita Teresa Villanueva-Dela Cruz",
      elderEmail: "carlos.branch3@delacruzclan.example",
      story:
        "Uncle Carlos's Cebu and Makati sub-branch with oral history notes and maritime academy archives currently being verified with young cousins.",
    },
    grace: {
      slug: "grace",
      name: "",
      headCouple: "",
      roleLine: "b. 1937 · 1st Gen Youngest · Branch IV (Aquino Alliance)",
      homeCity: "Iloilo & Manila",
      establishedLabel: "1st Gen · Branch IV",
      elderName: "Elena D. Aquino",
      elderEmail: "elena.branch4@delacruzclan.example",
      story:
        "Warm musical and medical household bridging Iloilo and Metro Manila, coordinating the regional Visayas reunion delegation.",
    },
  },
  tree: {
    rootUnionId: "u-founders",
    people: [
      // Root / Progenitors (Depth 0)
      {
        id: "p-marcelo",
        fullName: "Marcelo S. Dela Cruz",
        nickname: "Lolo Celo",
        born: "1904",
        died: "1986",
        branch: "root",
        photoUrl: "/images/sample_001.jpg",
        roleOrOccupation: "Progenitor · Master Carpenter & Homestead Steward",
        location: "Malolos, Bulacan",
        socialHandle: "",
        notes:
          "Built the 1928 ancestral house in Malolos and kept the original handwritten family ledger that inspired ClanRoots.",
      },
      {
        id: "p-engracia",
        fullName: "Engracia Reyes Dela Cruz",
        nickname: "Lola Gracia",
        born: "1908",
        died: "1994",
        branch: "root",
        photoUrl: "/images/sample_001.jpg",
        roleOrOccupation: "Progenitor · Piña Embroidery Artisan",
        location: "Baliuag & Malolos, Bulacan",
        socialHandle: "",
        notes:
          "Known across Bulacan for fine callado embroidery, Sunday ensaymada, and keeping cousins close across islands.",
      },

      // 1st Generation, 2nd Generation & 3rd Generation — Branch I (Antonio / slug: daniel)
      {
        id: "p-antonio",
        fullName: "Antonio S. Dela Cruz",
        nickname: "Tito Tony",
        born: "1930",
        died: "2014",
        branch: "daniel",
        photoUrl: "/images/sample_002.jpg",
        roleOrOccupation: "1st Gen Eldest · Provincial Surveyor",
        location: "Malolos & Quezon City",
        socialHandle: "",
        notes:
          "Eldest child of Marcelo & Engracia. Preserved the Malolos orchard deeds and funded university scholarships for younger cousins.",
      },
      {
        id: "p-clara",
        fullName: "Clara Morales",
        nickname: "Tita Caring",
        born: "1933",
        died: "2018",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Public School Principal",
        location: "Quezon City",
        socialHandle: "",
        notes:
          "Married Antonio in 1951. Remembered fondly for summer reading camps for all the 2nd Gen nieces and nephews.",
      },
      {
        id: "p-eduardo",
        fullName: "Eduardo Dela Cruz",
        nickname: "Ed",
        born: "1952",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Civil Engineer · Branch I Representative",
        location: "Quezon City, Metro Manila",
        socialHandle: "@eduardo.delacruz.qc",
        socialLinks: {
          facebook: "facebook.com/eduardo.delacruz.qc",
        },
        notes:
          "Custodian of Lolo Marcelo's 1928 carpentry ledger and coordinator for Metro Manila households.",
      },
      {
        id: "p-maria",
        fullName: "Maria Lopez",
        nickname: "Maricar",
        born: "1954",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Pediatric Nurse",
        location: "Quezon City, Metro Manila",
        socialHandle: "@marialopez.dc",
        notes: "Organises the annual December clan novena and potluck.",
      },
      {
        id: "p-paolo",
        fullName: "Paolo Dela Cruz",
        nickname: "Pao",
        born: "1982",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Architect",
        location: "Makati, Metro Manila",
        socialHandle: "@paolo.builds",
        socialLinks: {
          instagram: "instagram.com/paolo.builds",
          linkedin: "linkedin.com/in/paolodelacruz",
        },
        notes:
          "Leading the architectural restoration sketches for the Bulacan ancestral veranda.",
      },
      {
        id: "p-bianca",
        fullName: "Bianca Dela Cruz",
        nickname: "Bia",
        born: "1986",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Centennial Clan Secretary · UX Researcher",
        location: "Quezon City, Metro Manila",
        socialHandle: "@biancadc",
        socialLinks: {
          instagram: "instagram.com/biancadc",
          facebook: "facebook.com/bianca.delacruz",
        },
        notes:
          "Digitising heirloom portraits and coordinating venue inspections for the Centennial gathering.",
      },
      {
        id: "p-lourdes",
        fullName: "Lourdes Dela Cruz",
        nickname: "Odette",
        born: "1955",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "High School Literature Educator",
        location: "Malolos, Bulacan",
        socialHandle: "@titalourdes.malolos",
        notes:
          "Keeps Lola Engracia's handwritten recipe book of pastillas de leche and ensaymada.",
      },
      {
        id: "p-rafael",
        fullName: "Rafael Tan",
        nickname: "Paeng",
        born: "1953",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Agricultural Supplier",
        location: "Malolos, Bulacan",
        socialHandle: "",
        notes: "Married Lourdes in 1980; avid orchid grower in Bulacan.",
      },
      {
        id: "p-miguel",
        fullName: "Miguel Tan",
        nickname: "Migs",
        born: "1984",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Culinary Chef",
        location: "Taguig & Malolos",
        socialHandle: "@chefmigueltan",
        notes: "Planning the heritage Bulacan menu for the reunion salu-salo.",
      },
      {
        id: "p-roberto",
        fullName: "Roberto Dela Cruz",
        nickname: "Bobby",
        born: "1958",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Hardware & Timber Merchant",
        location: "Baliuag, Bulacan",
        socialHandle: "@roberto.dc58",
        notes: "Manages logistics and sound system setup for family milestones.",
      },
      {
        id: "p-carmelita",
        fullName: "Carmelita Ramos",
        nickname: "Mel",
        born: "1960",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Community Pharmacist",
        location: "Baliuag, Bulacan",
        socialHandle: "",
        notes: "Always ready with elder wellness kits at every family outing.",
      },
      {
        id: "p-sofia",
        fullName: "Sofia Dela Cruz",
        nickname: "Pia",
        born: "1990",
        died: "",
        branch: "daniel",
        photoUrl: "",
        roleOrOccupation: "Graphic Designer",
        location: "Pasig, Metro Manila",
        socialHandle: "@sofiadc.studio",
        notes: "Designing the commemorative reunion shirts and printed tree poster.",
      },

      // Branch II (Beatriz / slug: miriam)
      {
        id: "p-beatriz",
        fullName: "Beatriz D. Santos",
        nickname: "Tita Betty",
        born: "1932",
        died: "2019",
        branch: "miriam",
        photoUrl: "/images/sample_003.jpg",
        roleOrOccupation: "1st Gen Daughter · Classical Pianist",
        location: "Imus, Cavite",
        socialHandle: "",
        notes:
          "Taught piano to two generations of cousins and preserved the 1948 studio portraits.",
      },
      {
        id: "p-dominador",
        fullName: "Dominador Santos",
        nickname: "Tito Domeng",
        born: "1930",
        died: "2015",
        branch: "miriam",
        photoUrl: "",
        roleOrOccupation: "Civil Registrar",
        location: "Imus, Cavite",
        socialHandle: "",
        notes: "Helped trace early 1900s civil registry records in Bulacan and Cavite.",
      },
      {
        id: "p-marisol",
        fullName: "Marisol Santos",
        nickname: "Sol",
        born: "1959",
        died: "",
        branch: "miriam",
        photoUrl: "",
        roleOrOccupation: "Clinical Lab Scientist",
        location: "Daly City, California",
        socialHandle: "@marisol.santos.ca",
        notes: "Coordinates US West Coast balikbayan travel blocks.",
      },
      {
        id: "p-daniel-partner",
        fullName: "Gabriel Mendoza",
        nickname: "Gabby",
        born: "1958",
        died: "",
        branch: "miriam",
        photoUrl: "",
        roleOrOccupation: "Documentary Photographer",
        location: "Daly City, California",
        socialHandle: "@gabmendoza.photo",
        notes: "Scanning 35mm negatives from the 1970s–1990s reunions.",
      },
      {
        id: "p-lucas",
        fullName: "Lucas Santos-Mendoza",
        nickname: "Luke",
        born: "1992",
        died: "",
        branch: "miriam",
        photoUrl: "",
        roleOrOccupation: "Software Engineer",
        location: "San Francisco, CA",
        socialHandle: "@lucassm",
        notes: "Helping archive video interviews with 1st Gen elders.",
      },

      // Branch III (Carlos / slug: caleb)
      {
        id: "p-carlos",
        fullName: "Carlos Dela Cruz",
        nickname: "Tito Caloy",
        born: "1935",
        died: "",
        branch: "caleb",
        photoUrl: "/images/sample_004.jpg",
        roleOrOccupation: "1st Gen Son · Retired Maritime Captain",
        location: "Cebu City",
        socialHandle: "",
        notes:
          "Settled in Cebu in the 1960s; storyteller of the clan's seafaring and Visayas chapters.",
      },
      {
        id: "p-teresa",
        fullName: "Teresa Villanueva",
        nickname: "Tita Tess",
        born: "1938",
        died: "",
        branch: "caleb",
        photoUrl: "",
        roleOrOccupation: "Branch III Elder · Botanist",
        location: "Cebu City",
        socialHandle: "@titateresa.cebu",
        notes: "Submitted oral history notes for the Cebu sub-branch.",
      },
      {
        id: "p-marco",
        fullName: "Marco Dela Cruz",
        nickname: "Mac",
        born: "1965",
        died: "",
        branch: "caleb",
        photoUrl: "",
        roleOrOccupation: "Marine Architect",
        location: "Cebu City",
        socialHandle: "@marcodc.cebu",
        notes: "Coordinating Visayas ferry and flight arrivals for the clan.",
      },
      {
        id: "p-tala",
        fullName: "Tala Dela Cruz",
        nickname: "Tala",
        born: "", // Blank birth year -> triggers Needs Review
        died: "",
        branch: "caleb",
        photoUrl: "",
        roleOrOccupation: "University Student",
        location: "Cebu & Makati",
        socialHandle: "@taladc_",
        notes: "Birth year pending confirmation from Marco & Tita Teresa.",
      },

      // Branch IV (Elena / slug: grace)
      {
        id: "p-elena",
        fullName: "Elena D. Aquino",
        nickname: "Lola Nena",
        born: "1937",
        died: "",
        branch: "grace",
        photoUrl: "/images/sample_005.jpg",
        roleOrOccupation: "1st Gen Youngest · Choral Director",
        location: "Iloilo City",
        socialHandle: "@lolaelena.aquino",
        notes:
          "Youngest child of the Progenitors; leads the family choir and thanksgiving hymns.",
      },
      {
        id: "p-vicente",
        fullName: "Vicente Aquino",
        nickname: "Lolo Enteng",
        born: "1935",
        died: "2020",
        branch: "grace",
        photoUrl: "",
        roleOrOccupation: "Sugar Cane Agronomist",
        location: "Iloilo City",
        socialHandle: "",
        notes: "Beloved host of many summer vacations in Iloilo.",
      },
      {
        id: "p-patricia",
        fullName: "Patricia Aquino",
        nickname: "Patty",
        born: "1966",
        died: "",
        branch: "grace",
        photoUrl: "",
        roleOrOccupation: "Cardiologist · Branch IV Coordinator",
        location: "Iloilo City",
        socialHandle: "@drpatricia.aquino",
        notes: "Organising elder accessibility and medical standby for the reunion.",
      },
      {
        id: "p-andres",
        fullName: "Andres Aquino",
        nickname: "Andy",
        born: "1970",
        died: "",
        branch: "grace",
        photoUrl: "",
        roleOrOccupation: "Music Teacher & Guitarist",
        location: "Iloilo & Manila",
        socialHandle: "@andresaquino.music",
        notes: "Leading the kundiman & acoustic jam session for Saturday night.",
      },
    ],
    unions: [
      {
        id: "u-founders",
        personAId: "p-marcelo",
        personBId: "p-engracia",
        marriedYear: "1928",
        childrenIds: ["p-antonio", "p-beatriz", "p-carlos", "p-elena"],
      },
      {
        id: "u-antonio",
        personAId: "p-antonio",
        personBId: "p-clara",
        marriedYear: "1951",
        childrenIds: ["p-eduardo", "p-lourdes", "p-roberto"],
      },
      {
        id: "u-eduardo",
        personAId: "p-eduardo",
        personBId: "p-maria",
        marriedYear: "1978",
        childrenIds: ["p-paolo", "p-bianca"],
      },
      {
        id: "u-lourdes",
        personAId: "p-lourdes",
        personBId: "p-rafael",
        marriedYear: "1980",
        childrenIds: ["p-miguel"],
      },
      {
        id: "u-roberto",
        personAId: "p-roberto",
        personBId: "p-carmelita",
        marriedYear: "1985",
        childrenIds: ["p-sofia"],
      },
      {
        id: "u-beatriz",
        personAId: "p-beatriz",
        personBId: "p-dominador",
        marriedYear: "1955",
        childrenIds: ["p-marisol"],
      },
      {
        id: "u-marisol",
        personAId: "p-marisol",
        personBId: "p-daniel-partner",
        marriedYear: "", // Unmarried partners -> dashed italic "partner" pill
        childrenIds: ["p-lucas"],
      },
      {
        id: "u-carlos",
        personAId: "p-carlos",
        personBId: "p-teresa",
        marriedYear: "1962",
        childrenIds: ["p-marco"],
      },
      {
        id: "u-marco",
        personAId: "p-marco",
        personBId: "", // Single parent -> no partner badge
        marriedYear: "",
        childrenIds: ["p-tala"],
      },
      {
        id: "u-elena",
        personAId: "p-elena",
        personBId: "p-vicente",
        marriedYear: "1963",
        childrenIds: ["p-patricia", "p-andres"],
      },
    ],
  },
  reunion: {
    status: "tba",
    editionLabel: "Centennial 2028",
    announcement:
      "As we approach the centennial of our Progenitors Marcelo & Engracia's 1928 union in Bulacan, all 1st Generation branches are comparing dry-season dates and accessible heritage venues. Register your household so you receive confirmed details first.",
    theme: "Isang Ugat, Maraming Sanga · One Root, Many Branches",
    headlines: [
      {
        key: "when",
        label: "When",
        value: "To be announced",
        note: "Comparing dry-season & holiday windows for balikbayan kin",
      },
      {
        key: "where",
        label: "Where",
        value: "In planning",
        note: "Shortlisting Bulacan & Tagaytay estates with elder-friendly access",
      },
      {
        key: "programme",
        label: "Programme",
        value: "3-day Salu-salo",
        note: "Welcome merienda, ancestral ledger exhibit & thanksgiving Mass",
      },
      {
        key: "cost",
        label: "Cost",
        value: "No payment now",
        note: "Household pledges shared only after dates & venue are final",
      },
    ],
    plannedActivities: [
      "Friday afternoon Balikbayan welcome merienda & 1st Gen branch roll-call",
      "Saturday morning Progenitor Ledger & heirloom photo archive exhibit",
      "Saturday afternoon cousins' palaro, oral history circle & portraits",
      "Saturday evening Grand Clan Salu-salo honouring Root & 1st Gen elders",
      "Sunday morning Thanksgiving Mass & farewell almusal",
    ],
    dates: "Dates to be announced",
    registrationNote:
      "Registering adds your household to the ClanRoots directory and branch roll-call — no fees are collected until reunion plans are confirmed.",
    venueName: "Bulacan / Tagaytay Heritage Shortlist",
    venueCity: "Luzon, Philippines (TBA)",
    streetAddress: "Full estate address will appear here once confirmed",
    hostLabel: "Hosted jointly by the four 1st Generation Dela Cruz Branches",
    reunionEmail: "reunion@delacruzclan.example",
    coordinatorName: "Bianca Dela Cruz",
    coordinatorRole: "Centennial Clan Secretary",
    coordinatorEmail: "bianca.secretary@delacruzclan.example",
    coordinatorPhone: "+63 917 555 0192",
    coverPhoto: "/images/sample_006.jpg",
  },
  gallery: [
    {
      id: "gal-progenitors",
      title: "sample_001 · Lolo Celo & Lola Gracia Studio Portrait",
      caption:
        "Sample demo portrait (sample_001) of our Progenitors Don Marcelo & Doña Engracia in formal Barong Tagalog and Filipiniana terno.",
      imageUrl: "/images/sample_001.jpg",
      yearTaken: "1948",
      branch: "root",
      category: "portrait",
      uploadedBy: "Demo Sample",
      createdAt: "2026-08-10T09:00:00.000Z",
    },
    {
      id: "gal-antonio",
      title: "sample_002 · Tito Tony (Antonio S. Dela Cruz)",
      caption:
        "Sample demo portrait (sample_002) of 1st Gen eldest son Antonio in formal Barong Tagalog.",
      imageUrl: "/images/sample_002.jpg",
      yearTaken: "1958",
      branch: "daniel",
      category: "portrait",
      uploadedBy: "Demo Sample",
      createdAt: "2026-08-12T11:30:00.000Z",
    },
    {
      id: "gal-beatriz",
      title: "sample_003 · Tita Betty (Beatriz D. Santos)",
      caption:
        "Sample demo portrait (sample_003) of 1st Gen eldest daughter Beatriz in classic Filipiniana attire.",
      imageUrl: "/images/sample_003.jpg",
      yearTaken: "1955",
      branch: "miriam",
      category: "portrait",
      uploadedBy: "Demo Sample",
      createdAt: "2026-09-03T14:20:00.000Z",
    },
    {
      id: "gal-carlos",
      title: "sample_004 · Tito Caloy (Carlos Dela Cruz)",
      caption:
        "Sample demo portrait (sample_004) of Uncle Carlos prior to his Cebu maritime assignment.",
      imageUrl: "/images/sample_004.jpg",
      yearTaken: "1960",
      branch: "caleb",
      category: "portrait",
      uploadedBy: "Demo Sample",
      createdAt: "2026-09-21T17:45:00.000Z",
    },
    {
      id: "gal-elena",
      title: "sample_005 · Lola Nena (Elena D. Aquino)",
      caption:
        "Sample demo portrait (sample_005) of 1st Gen youngest daughter Elena in Iloilo.",
      imageUrl: "/images/sample_005.jpg",
      yearTaken: "1964",
      branch: "grace",
      category: "portrait",
      uploadedBy: "Demo Sample",
      createdAt: "2026-10-08T10:05:00.000Z",
    },
    {
      id: "gal-homestead",
      title: "sample_006 · Ancestral Veranda & Pavilion",
      caption:
        "Sample demo photo (sample_006) of the shaded mango-tree veranda prepared for clan salu-salo weekends.",
      imageUrl: "/images/sample_006.jpg",
      yearTaken: "2025",
      branch: "all",
      category: "homestead",
      uploadedBy: "Demo Sample",
      createdAt: "2026-11-02T16:00:00.000Z",
    },
  ],
};

export const SURNAME_PARTICLES = new Set([
  "de",
  "del",
  "dela",
  "de la",
  "delos",
  "de los",
  "delas",
  "de las",
  "san",
  "santa",
  "sta",
  "sta.",
  "st",
  "st.",
  "van",
  "von",
  "da",
  "dos",
]);

/** Common name suffixes offered in the name forms (type-ahead suggestions). */
export const SUFFIX_OPTIONS = [
  "Jr.",
  "Sr.",
  "II",
  "III",
  "IV",
  "V",
  "VI",
  "MD",
  "PhD",
  "DDS",
  "RN",
  "CPA",
  "Esq.",
];

const RECOGNIZED_SUFFIXES = new Set([
  "jr",
  "jr.",
  "sr",
  "sr.",
  "ii",
  "iii",
  "iv",
  "v",
  "vi",
  "md",
  "m.d.",
  "phd",
  "ph.d.",
  "dds",
  "dmd",
  "esq",
  "esq.",
]);

/**
 * Composes `fullName` cleanly from separate `firstName`, `middleName`, `lastName`, and `suffix` fields.
 */
export function composeFullName(parts: {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  fallbackFullName?: string;
}): string {
  const f = (parts.firstName || "").trim();
  const m = (parts.middleName || "").trim();
  const l = (parts.lastName || "").trim();
  const s = (parts.suffix || "").trim().replace(/^,+|,+$/g, "").trim();
  const joined = [f, m, l, s]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (joined) return joined;
  return (parts.fallbackFullName || "").trim();
}

/**
 * Splits a legacy `fullName` into `{ firstName, middleName, lastName, suffix }` if structured name parts
 * haven't been saved yet (recognizing multi-word surnames like "Dela Cruz", "De Los Reyes", "San Jose"
 * and trailing generational/professional suffixes like "Jr.", "Sr.", "III", "IV", "MD").
 */
export function parseStructuredName(person: {
  firstName?: string;
  middleName?: string;
  lastName?: string;
  suffix?: string;
  fullName?: string;
}): {
  firstName: string;
  middleName: string;
  lastName: string;
  suffix: string;
} {
  const hasExplicit =
    Boolean(person.firstName?.trim()) ||
    Boolean(person.middleName?.trim()) ||
    Boolean(person.lastName?.trim()) ||
    Boolean(person.suffix?.trim());

  if (hasExplicit) {
    return {
      firstName: (person.firstName || "").trim(),
      middleName: (person.middleName || "").trim(),
      lastName: (person.lastName || "").trim(),
      suffix: (person.suffix || "").trim(),
    };
  }

  const raw = (person.fullName || "").trim();
  if (!raw)
    return { firstName: "", middleName: "", lastName: "", suffix: "" };

  const tokens = raw
    .split(/\s+/)
    .map((t) => t.replace(/,+$/g, ""))
    .filter(Boolean);
  if (tokens.length === 1) {
    return { firstName: tokens[0], middleName: "", lastName: "", suffix: "" };
  }

  // Peel off trailing generational / professional suffix (e.g. "Jr.", "Sr.", "III") if present
  let extractedSuffix = "";
  if (
    tokens.length >= 2 &&
    RECOGNIZED_SUFFIXES.has(tokens[tokens.length - 1].toLowerCase())
  ) {
    extractedSuffix = tokens.pop() || "";
  }

  if (tokens.length === 1) {
    return {
      firstName: tokens[0],
      middleName: "",
      lastName: "",
      suffix: extractedSuffix,
    };
  }

  // Detect compound surname at the end (e.g. "Dela Cruz", "De Los Santos")
  let lastStart = tokens.length - 1;
  if (
    lastStart >= 2 &&
    tokens[lastStart - 2].toLowerCase() === "de" &&
    ["la", "los", "las"].includes(tokens[lastStart - 1].toLowerCase())
  ) {
    lastStart -= 2;
  } else if (
    lastStart >= 1 &&
    SURNAME_PARTICLES.has(tokens[lastStart - 1].toLowerCase())
  ) {
    lastStart -= 1;
  }

  const lastName = tokens.slice(lastStart).join(" ");
  const beforeLast = tokens.slice(0, lastStart);

  if (beforeLast.length === 0) {
    return { firstName: raw, middleName: "", lastName: "", suffix: extractedSuffix };
  }
  if (beforeLast.length === 1) {
    return {
      firstName: beforeLast[0],
      middleName: "",
      lastName,
      suffix: extractedSuffix,
    };
  }

  // Treat final token(s) before lastName as middleName (or middle initial / maiden surname)
  let midStart = beforeLast.length - 1;
  if (
    midStart >= 2 &&
    SURNAME_PARTICLES.has(beforeLast[midStart - 1].toLowerCase())
  ) {
    midStart -= 1;
  }

  return {
    firstName: beforeLast.slice(0, midStart).join(" "),
    middleName: beforeLast.slice(midStart).join(" "),
    lastName,
    suffix: extractedSuffix,
  };
}

export function normalizeClanToken(val: string | undefined | null): string {
  return (val || "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeClanSlug(raw: string | undefined | null): string {
  const cleaned = (raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned || "default";
}

/**
 * Words that, when trailing a clan name, are redundant because the UI already appends them.
 * Stripped by `normalizeClanSurname` so `"Dela Cruz Clan"` and `"Dela Cruz"` are the same clan.
 */
const REDUNDANT_CLAN_SUFFIX_WORDS = ["clan", "clans", "family", "families"];

/**
 * Reduces any clan name / surname input down to its bare surname stem, so callers can safely
 * append " Clan" exactly once and never render "Clan Clan" or "Family Family".
 *
 * - Strips leading articles ("The", "Ang", "Mga").
 * - Strips trailing redundant nouns, repeated as often as they appear:
 *   "Dela Cruz Clan Clan" -> "Dela Cruz".
 * - Never strips a lone word (a surname that IS "Clan" is left alone).
 */
export function normalizeClanSurname(raw: string | undefined | null): string {
  let val = (raw || "").trim();
  if (!val) return "";

  // Remove leading articles, repeatedly ("The Mga ..." -> "...")
  for (;;) {
    const next = val.replace(/^(the|ang|mga|ng)\s+/i, "");
    if (next === val) break;
    val = next;
  }

  // Remove trailing redundant nouns, repeatedly ("Dela Cruz Clan Clan" -> "Dela Cruz")
  for (;;) {
    const words = val.split(/\s+/).filter(Boolean);
    if (words.length <= 1) break;
    const lastWord = words[words.length - 1]
      .toLowerCase()
      .replace(/[^a-z]/g, "");
    if (!REDUNDANT_CLAN_SUFFIX_WORDS.includes(lastWord)) break;
    words.pop();
    val = words.join(" ").trim();
  }

  return val.replace(/\s+/g, " ").trim();
}

/**
 * Renders a clan name for display with exactly ONE trailing "Clan".
 * Safe to call with a raw surname ("Dela Cruz"), an already-suffixed name ("Dela Cruz Clan"),
 * or a doubled-up legacy value ("Dela Cruz Clan Clan").
 */
export function formatClanName(
  raw: string | undefined | null,
  opts: { article?: boolean; fallback?: string } = {}
): string {
  const stem =
    normalizeClanSurname(raw) || normalizeClanSurname(opts.fallback) || "Primary";
  const display = `${stem} Clan`;
  return opts.article ? `The ${display}` : display;
}

/**
 * Renders a family/household label with exactly ONE trailing "Family" — same de-duplication rules
 * as `formatClanName`, for copy like "The Dela Cruz Family" or "Dela Cruz Family Gathering".
 */
export function formatFamilyName(
  raw: string | undefined | null,
  opts: { article?: boolean; fallback?: string } = {}
): string {
  const stem =
    normalizeClanSurname(raw) || normalizeClanSurname(opts.fallback) || "";
  if (!stem) return opts.article ? "The Family" : "Family";
  const display = `${stem} Family`;
  return opts.article ? `The ${display}` : display;
}

/**
 * Detects cross-clan member links & intermarriage bridges between a target clan and other clans!
 * Uses separate `firstName`, `middleName` (maternal/maiden surname), and `lastName` fields:
 * 1. `exact_member`: Same person appears in both clans (matching firstName + lastName or maiden swap, with compatible birth year).
 * 2. `maiden_bridge`: A member's `middleName` or `lastName` matches another clan's family surname & root/branch surname, surfacing intermarriage / maternal lineage links.
 */
export function detectCrossClanBridges(
  currentClanSlug: string,
  currentConfig: { family: FamilyIdentity; tree: FamilyTreeConfig },
  otherClans: Array<{
    slug: string;
    name: string;
    config: { family: FamilyIdentity; tree: FamilyTreeConfig };
  }>
): CrossClanBridgeMatch[] {
  const matches: CrossClanBridgeMatch[] = [];
  const seenKeys = new Set<string>();

  for (const lp of currentConfig.tree.people) {
    const lParts = parseStructuredName(lp);
    const lFirst = normalizeClanToken(lParts.firstName);
    const lMid = normalizeClanToken(lParts.middleName);
    const lLast = normalizeClanToken(lParts.lastName);
    if (!lFirst && !lLast) continue;
    if (/^progenitor\b|^new family member/i.test(lp.fullName)) continue;

    for (const remote of otherClans) {
      if (remote.slug === currentClanSlug) continue;
      const remoteClanSurname = normalizeClanToken(remote.config.family.surname);

      // 1. Check person-to-person exact & maiden-name bridge matches
      let matchedExactPersonInClan = false;
      for (const rp of remote.config.tree.people) {
        if (/^progenitor\b|^new family member/i.test(rp.fullName)) continue;
        const rParts = parseStructuredName(rp);
        const rFirst = normalizeClanToken(rParts.firstName);
        const rMid = normalizeClanToken(rParts.middleName);
        const rLast = normalizeClanToken(rParts.lastName);

        const yearsCompatible =
          !lp.born.trim() ||
          !rp.born.trim() ||
          Math.abs(parseBirthYearNum(lp.born) - parseBirthYearNum(rp.born)) <= 2;

        // Same first name + (same last name OR married surname swap where middleName == maiden lastName)
        const sameFirst = lFirst.length >= 2 && lFirst === rFirst;
        const exactSurnameMatch = lLast.length >= 2 && lLast === rLast;
        const maidenSwapMatch =
          (lMid.length >= 2 && lMid === rLast) ||
          (rMid.length >= 2 && rMid === lLast);

        if (sameFirst && yearsCompatible && (exactSurnameMatch || maidenSwapMatch)) {
          const key = `${lp.id}::${remote.slug}::${rp.id}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            matchedExactPersonInClan = true;
            matches.push({
              localPersonId: lp.id,
              localFullName: lp.fullName,
              localFirstName: lParts.firstName,
              localMiddleName: lParts.middleName,
              localLastName: lParts.lastName,
              localBorn: lp.born,
              remoteClanSlug: remote.slug,
              remoteClanName: remote.name,
              remotePersonId: rp.id,
              remoteFullName: rp.fullName,
              remoteFirstName: rParts.firstName,
              remoteMiddleName: rParts.middleName,
              remoteLastName: rParts.lastName,
              remoteBorn: rp.born,
              matchType: exactSurnameMatch ? "exact_member" : "maiden_bridge",
              confidenceLabel: exactSurnameMatch
                ? "Shared Member Across Clans"
                : "Maiden / Middle Name Bridge",
            });
          }
        }
      }

      // 2. Check if this member's separate Middle Name (or Last Name if married-in spouse) matches the other clan's primary surname!
      if (
        !matchedExactPersonInClan &&
        remoteClanSurname.length >= 3 &&
        remoteClanSurname !== "our family" &&
        (lMid === remoteClanSurname ||
          (lLast === remoteClanSurname &&
            normalizeClanToken(currentConfig.family.surname) !== remoteClanSurname))
      ) {
        const remoteRootUnion =
          remote.config.tree.unions.find(
            (u) => u.id === remote.config.tree.rootUnionId
          ) || remote.config.tree.unions[0];
        const remoteRep =
          remote.config.tree.people.find(
            (p) => p.id === remoteRootUnion?.personAId
          ) || remote.config.tree.people[0];

        if (remoteRep) {
          const rParts = parseStructuredName(remoteRep);
          const key = `${lp.id}::${remote.slug}::clan-surname`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            matches.push({
              localPersonId: lp.id,
              localFullName: lp.fullName,
              localFirstName: lParts.firstName,
              localMiddleName: lParts.middleName,
              localLastName: lParts.lastName,
              localBorn: lp.born,
              remoteClanSlug: remote.slug,
              remoteClanName: remote.name,
              remotePersonId: remoteRep.id,
              remoteFullName: remoteRep.fullName,
              remoteFirstName: rParts.firstName,
              remoteMiddleName: rParts.middleName,
              remoteLastName: rParts.lastName,
              remoteBorn: remoteRep.born,
              matchType: "clan_surname_bridge",
              confidenceLabel:
                lMid === remoteClanSurname
                  ? `Middle Name "${lParts.middleName}" Links to ${remote.name}`
                  : `Surname "${lParts.lastName}" Links to ${remote.name}`,
            });
          }
        }
      }
    }
  }

  return matches;
}

export function getDisplayNickname(person: {
  firstName?: string;
  nickname?: string;
  fullName: string;
}): string {
  const nick = (person.nickname || "").trim();
  if (nick) return nick;
  if (person.firstName?.trim()) return person.firstName.trim();
  const cleaned = person.fullName
    .replace(
      /^(Don|Doña|Papa|Mama|Col\.|Dr\.|Engr\.|Prof\.|Mr\.|Mrs\.|Ms\.)\s+/i,
      ""
    )
    .trim();
  const first = cleaned.split(/\s+/)[0];
  return first || person.fullName;
}

export function getInitials(name: string): string {
  const cleaned = name
    .replace(
      /^(Don|Doña|Papa|Mama|Col\.|Dr\.|Engr\.|Prof\.|Tito|Tita|Lolo|Lola|Mr\.|Mrs\.|Ms\.)\s+/i,
      ""
    )
    .replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V|VI|MD|M\.D\.|PhD|Ph\.D\.|Esq\.?)$/i, "")
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getMonogram(shortA: string, shortB: string): string {
  const a = (shortA || "").trim()[0]?.toUpperCase() || "M";
  const b = (shortB || "").trim()[0]?.toUpperCase() || "E";
  return `${a}&${b}`;
}

export function isPersonDeceased(
  person: { died?: string | null } | string | null | undefined
): boolean {
  if (!person) return false;
  const raw =
    typeof person === "string" ? person : String(person.died || "");
  return raw.trim().length > 0;
}

export function formatPersonYears(born: string, died: string): {
  text: string;
  isMuted: boolean;
  isDeceased: boolean;
} {
  const b = (born || "").trim();
  const d = (died || "").trim();
  const hasPassing = d.length > 0;
  const cleanDeathYear = /^passed$/i.test(d) ? "" : d;

  if (b && hasPassing) {
    return {
      text: cleanDeathYear ? `✝ ${b}–${cleanDeathYear}` : `✝ b. ${b}`,
      isMuted: false,
      isDeceased: true,
    };
  }
  if (b && !hasPassing) {
    return { text: `b. ${b}`, isMuted: false, isDeceased: false };
  }
  if (!b && hasPassing) {
    return {
      text: cleanDeathYear ? `✝ d. ${cleanDeathYear}` : "✝ In Memoriam",
      isMuted: false,
      isDeceased: true,
    };
  }
  return { text: "add years", isMuted: true, isDeceased: false };
}

/**
 * Parses a birth (or marriage) year string into a numeric year for chronological sorting.
 * Extracts the first 3–4 digit year (e.g. "1952", "c. 1952", "1952-04-12") or 2-digit year.
 * Returns `Number.POSITIVE_INFINITY` when blank/unknown so undated entries appear cleanly at the end.
 */
export function parseBirthYearNum(rawYear: string | undefined | null): number {
  const s = (rawYear || "").trim();
  if (!s) return Number.POSITIVE_INFINITY;
  const fourDigit = s.match(/\b(\d{3,4})\b/);
  if (fourDigit) return parseInt(fourDigit[1], 10);
  const twoDigit = s.match(/^\d{2}$/);
  if (twoDigit) return 1900 + parseInt(twoDigit[0], 10);
  const anyNum = parseInt(s, 10);
  return Number.isFinite(anyNum) ? anyNum : Number.POSITIVE_INFINITY;
}

/**
 * Chronological comparator for two `TreePerson` records (oldest -> youngest; undated last).
 * Preserves relative order or alphabetical tie-break when years are equal/missing.
 */
export function comparePeopleByBirthYear(
  a: TreePerson | undefined,
  b: TreePerson | undefined
): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const ya = parseBirthYearNum(a.born);
  const yb = parseBirthYearNum(b.born);
  if (ya !== yb) return ya - yb;
  return 0;
}

/**
 * Returns a new array of child IDs sorted chronologically by birth year (oldest -> youngest),
 * preserving existing order as a stable tie-breaker when birth years match or are both blank.
 */
export function sortChildIdsByBirthYear(
  childIds: string[],
  peopleById: Map<string, TreePerson>
): string[] {
  return childIds
    .map((id, idx) => ({ id, idx, person: peopleById.get(id) }))
    .sort((x, y) => {
      const cmp = comparePeopleByBirthYear(x.person, y.person);
      return cmp !== 0 ? cmp : x.idx - y.idx;
    })
    .map((item) => item.id);
}

/**
 * Returns a new array of `TreePerson` records sorted chronologically by birth year (oldest -> youngest),
 * with optional generation-depth primary sort when `depthMap` is provided.
 */
export function sortPeopleChronologically(
  people: TreePerson[],
  depthMap?: Map<string, number>
): TreePerson[] {
  return people
    .map((person, idx) => ({ person, idx }))
    .sort((x, y) => {
      if (depthMap) {
        const dx = depthMap.get(x.person.id) ?? 999;
        const dy = depthMap.get(y.person.id) ?? 999;
        if (dx !== dy) return dx - dy;
      }
      const cmp = comparePeopleByBirthYear(x.person, y.person);
      if (cmp !== 0) return cmp;
      return x.idx - y.idx;
    })
    .map((item) => item.person);
}

/**
 * Formats a generation depth (where 0 = Root / Progenitors, 1 = 1st Gen, 2 = 2nd Gen, 3 = 3rd Gen, etc.)
 */
export function formatGenerationDepth(
  depth: number | undefined,
  short = false
): string {
  if (depth === undefined || depth < 0) return short ? "Kin" : "Extended Kin";
  if (depth === 0) return short ? "Root" : "Root / Progenitor";
  const mod10 = depth % 10;
  const mod100 = depth % 100;
  let suffix = "th";
  if (mod10 === 1 && mod100 !== 11) suffix = "st";
  else if (mod10 === 2 && mod100 !== 12) suffix = "nd";
  else if (mod10 === 3 && mod100 !== 13) suffix = "rd";
  return short ? `${depth}${suffix} Gen` : `${depth}${suffix} Generation`;
}

/**
 * Computes generation depth map for every person in the tree starting from rootUnionId = depth 0 (Root / Progenitor).
 * Children of depth 0 are depth 1 (1st Gen), their spouses share depth 1, their children are depth 2 (2nd Gen), etc.
 */
export function computeGenerationDepthMap(
  tree: FamilyTreeConfig
): Map<string, number> {
  const depths = new Map<string, number>();
  const rootUnion =
    tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];
  if (!rootUnion) return depths;

  const unionsByParent = new Map<string, TreeUnion[]>();
  for (const u of tree.unions) {
    if (u.personAId) {
      unionsByParent.set(u.personAId, [
        ...(unionsByParent.get(u.personAId) || []),
        u,
      ]);
    }
    if (u.personBId) {
      unionsByParent.set(u.personBId, [
        ...(unionsByParent.get(u.personBId) || []),
        u,
      ]);
    }
  }

  const visitedUnions = new Set<string>();
  const queue: { union: TreeUnion; depth: number }[] = [
    { union: rootUnion, depth: 0 },
  ];

  while (queue.length > 0) {
    const { union, depth } = queue.shift()!;
    if (visitedUnions.has(union.id)) continue;
    visitedUnions.add(union.id);

    if (union.personAId && !depths.has(union.personAId)) {
      depths.set(union.personAId, depth);
    }
    if (union.personBId && !depths.has(union.personBId)) {
      depths.set(union.personBId, depth);
    }

    for (const cid of union.childrenIds) {
      if (!depths.has(cid)) {
        depths.set(cid, depth + 1);
      }
      const childUnions = unionsByParent.get(cid) || [];
      for (const cu of childUnions) {
        if (!visitedUnions.has(cu.id)) {
          queue.push({ union: cu, depth: depth + 1 });
        }
      }
    }
  }

  return depths;
}

export interface DynamicFirstGenBranch {
  id: string; // headPerson.id (e.g. "p-antonio", "p-5th-child", etc.)
  index: number; // 0-based order among Progenitors' children
  romanLabel: string; // "Branch I", "Branch II", ..., "Branch IX"
  paletteSlug: BranchSlug; // cycles cleanly through daniel | miriam | caleb | grace
  legacySlug?: BranchSlug; // set if index < 4 or headPerson.branch is a legacy slug
  headPerson: TreePerson;
  headUnion?: TreeUnion;
  spousePerson?: TreePerson;
  secondGenChildren: TreePerson[];
  descendantPeople: TreePerson[]; // all descendants & spouses in this 1st Gen subtree
  missingYearMembers: TreePerson[];
  displayName: string; // e.g. "Antonio’s Lineage"
  headCouple: string; // e.g. "Antonio S. Dela Cruz & Clara Morales"
  roleLine: string;
  homeCity: string;
}

export function toRomanNumeral(num: number): string {
  const table: [number, string][] = [
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ];
  let n = Math.max(1, Math.floor(num));
  let out = "";
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

/**
 * Computes all dynamic 1st Gen Branch Lineages purely from the children of the Root / Progenitors union!
 * - If the Progenitors have 0 children yet, returns `[]` (no fixed branch slots).
 * - If the Progenitors have 1, 3, 6, or 10 children, returns that exact number of dynamic branches.
 */
export function computeDynamicBranches(
  tree: FamilyTreeConfig,
  legacyBranches?: Partial<Record<BranchSlug, Partial<BranchConfig>>>
): DynamicFirstGenBranch[] {
  const peopleById = new Map<string, TreePerson>();
  for (const p of tree.people) {
    peopleById.set(p.id, p);
  }

  const rootUnion =
    tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];
  if (!rootUnion) return [];

  const unionsByParent = new Map<string, TreeUnion[]>();
  for (const u of tree.unions) {
    if (u.id === rootUnion.id) continue;
    if (u.personAId) {
      unionsByParent.set(u.personAId, [
        ...(unionsByParent.get(u.personAId) || []),
        u,
      ]);
    }
    if (u.personBId) {
      unionsByParent.set(u.personBId, [
        ...(unionsByParent.get(u.personBId) || []),
        u,
      ]);
    }
  }

  const result: DynamicFirstGenBranch[] = [];
  let branchIdx = 0;

  // `BRANCH_SLUGS` only has 4 entries but a clan can have any number of 1st Gen children, so the
  // 5th child onward wraps back onto an already-used slug. Track which slugs an earlier branch has
  // already claimed so a later branch never inherits the same custom name / city (which used to
  // render two identical lineages, e.g. "Ana\u2019s Lineage" twice).
  const claimedLegacySlugs = new Set<string>();

  const sortedFirstGenIds = sortChildIdsByBirthYear(
    rootUnion.childrenIds,
    peopleById
  );

  for (const cid of sortedFirstGenIds) {
    const headPerson = peopleById.get(cid);
    if (!headPerson) continue;
    const cleanName = headPerson.fullName.trim();
    if (!cleanName || /^new family member$/i.test(cleanName)) continue;

    const paletteSlug = BRANCH_SLUGS[branchIdx % BRANCH_SLUGS.length];
    const legacySlug: BranchSlug | undefined = isBranchSlug(headPerson.branch)
      ? headPerson.branch
      : branchIdx < BRANCH_SLUGS.length
      ? BRANCH_SLUGS[branchIdx]
      : undefined;

    const romanLabel = `Branch ${toRomanNumeral(branchIdx + 1)}`;
    const headUnions = [...(unionsByParent.get(headPerson.id) || [])].sort(
      (ua, ub) =>
        parseBirthYearNum(ua.marriedYear) - parseBirthYearNum(ub.marriedYear)
    );
    const headUnion = headUnions[0];
    const spouseId = headUnion
      ? headUnion.personAId === headPerson.id
        ? headUnion.personBId
        : headUnion.personAId
      : "";
    const spousePerson = spouseId ? peopleById.get(spouseId) : undefined;

    // Collect entire subtree under this 1st Gen child
    const subtreeIds = new Set<string>([headPerson.id]);
    const visitedUnions = new Set<string>();
    const queue: TreeUnion[] = [...headUnions];

    while (queue.length > 0) {
      const u = queue.shift()!;
      if (visitedUnions.has(u.id)) continue;
      visitedUnions.add(u.id);
      if (u.personAId) subtreeIds.add(u.personAId);
      if (u.personBId) subtreeIds.add(u.personBId);
      const sortedSubChildIds = sortChildIdsByBirthYear(
        u.childrenIds,
        peopleById
      );
      for (const subChildId of sortedSubChildIds) {
        subtreeIds.add(subChildId);
        for (const cu of unionsByParent.get(subChildId) || []) {
          if (!visitedUnions.has(cu.id)) {
            queue.push(cu);
          }
        }
      }
    }

    const descendantPeople = sortPeopleChronologically(
      Array.from(subtreeIds)
        .map((id) => peopleById.get(id))
        .filter((p): p is TreePerson => Boolean(p))
    );

    const rawSecondGenChildren: TreePerson[] = [];
    for (const hu of headUnions) {
      for (const scId of hu.childrenIds) {
        const sc = peopleById.get(scId);
        if (sc && !rawSecondGenChildren.some((x) => x.id === sc.id)) {
          rawSecondGenChildren.push(sc);
        }
      }
    }
    const secondGenChildren = sortPeopleChronologically(rawSecondGenChildren);

    const missingYearMembers = descendantPeople.filter((p) => !p.born.trim());

    const firstName = extractGivenFirstName(cleanName);
    const autoName = firstName.endsWith("s")
      ? `${firstName}’ Lineage`
      : `${firstName}’s Lineage`;

    const slugAlreadyClaimed =
      legacySlug !== undefined && claimedLegacySlugs.has(legacySlug);
    if (legacySlug) claimedLegacySlugs.add(legacySlug);

    // A recycled slug must fall back to the head member's own name instead of re-using the
    // custom label that already belongs to an earlier branch.
    const legacyMeta =
      legacySlug && !slugAlreadyClaimed
        ? legacyBranches?.[legacySlug]
        : undefined;
    const customName = legacyMeta?.name?.trim() || "";
    const displayName =
      customName && !/^not yet linked$/i.test(customName)
        ? customName
        : autoName;

    const headCouple = spousePerson?.fullName?.trim()
      ? `${cleanName} & ${spousePerson.fullName.trim()}`
      : cleanName;

    const yearsText = formatPersonYears(headPerson.born, headPerson.died).text;
    const roleParts = [
      yearsText !== "add years" ? yearsText : "",
      headPerson.roleOrOccupation?.trim() || `1st Gen · ${romanLabel}`,
    ].filter(Boolean);

    const homeCity =
      headPerson.location?.trim() || legacyMeta?.homeCity?.trim() || "";

    result.push({
      id: headPerson.id,
      index: branchIdx,
      romanLabel,
      paletteSlug,
      legacySlug,
      headPerson,
      headUnion,
      spousePerson,
      secondGenChildren,
      descendantPeople,
      missingYearMembers,
      displayName,
      headCouple,
      roleLine: roleParts.join(" · "),
      homeCity,
    });

    branchIdx += 1;
  }

  // Final safety net: two branches must never render under the same lineage label.
  // Disambiguate collisions by falling back to the head member's full name, then the roman label.
  const nameCounts = new Map<string, number>();
  for (const b of result) {
    nameCounts.set(b.displayName, (nameCounts.get(b.displayName) || 0) + 1);
  }
  const usedNames = new Set<string>();
  for (const b of result) {
    if ((nameCounts.get(b.displayName) || 0) > 1 || usedNames.has(b.displayName)) {
      const fromFullName = `${extractGivenFirstName(
        b.headPerson.fullName.trim()
      )} ${b.headPerson.lastName?.trim() || ""}`.trim();
      const fallback = `${fromFullName}\u2019s Lineage`.replace(/\s+\u2019/, "\u2019");
      b.displayName = usedNames.has(fallback)
        ? `${b.displayName} (${b.romanLabel})`
        : fallback;
    }
    usedNames.add(b.displayName);
  }

  return result;
}

/**
 * Returns every person in `tree.people` who is NOT reachable from the Root / Progenitors union
 * (i.e. newly entered relatives whose parents/spouse haven't been linked to the main tree yet).
 */
export function computeUnlinkedPeople(tree: FamilyTreeConfig): TreePerson[] {
  const depthMap = computeGenerationDepthMap(tree);
  return sortPeopleChronologically(
    tree.people.filter((p) => !depthMap.has(p.id))
  );
}

/**
 * Automatically sorts siblings chronologically by birth year inside every union, orders people
 * chronologically (Root -> 1st Gen -> 2nd Gen -> 3rd Gen -> Unlinked, oldest to youngest within each),
 * and propagates `branch` color/tag assignments across the entire tree!
 */
export function autoPropagateTreeBranches(
  tree: FamilyTreeConfig
): FamilyTreeConfig {
  const peopleById = new Map<string, TreePerson>();
  for (const p of tree.people) {
    peopleById.set(p.id, p);
  }

  // Sort every union's childrenIds chronologically by birth year (oldest -> youngest)
  const chronologicallySortedUnions: TreeUnion[] = tree.unions.map((u) => ({
    ...u,
    childrenIds: sortChildIdsByBirthYear(u.childrenIds, peopleById),
  }));

  const rootUnion =
    chronologicallySortedUnions.find((u) => u.id === tree.rootUnionId) ||
    chronologicallySortedUnions[0];

  if (!rootUnion) {
    return {
      ...tree,
      people: sortPeopleChronologically(tree.people),
      unions: chronologicallySortedUnions,
    };
  }

  const branchByPerson = new Map<string, PersonBranch>();
  if (rootUnion.personAId) branchByPerson.set(rootUnion.personAId, "root");
  if (rootUnion.personBId) branchByPerson.set(rootUnion.personBId, "root");

  const unionsByParent = new Map<string, TreeUnion[]>();
  for (const u of chronologicallySortedUnions) {
    if (u.id === rootUnion.id) continue;
    if (u.personAId) {
      unionsByParent.set(u.personAId, [
        ...(unionsByParent.get(u.personAId) || []),
        u,
      ]);
    }
    if (u.personBId) {
      unionsByParent.set(u.personBId, [
        ...(unionsByParent.get(u.personBId) || []),
        u,
      ]);
    }
  }

  rootUnion.childrenIds.forEach((cid, idx) => {
    const assignedSlug = BRANCH_SLUGS[idx % BRANCH_SLUGS.length];
    branchByPerson.set(cid, assignedSlug);

    const visited = new Set<string>();
    const queue = [...(unionsByParent.get(cid) || [])];
    while (queue.length > 0) {
      const u = queue.shift()!;
      if (visited.has(u.id)) continue;
      visited.add(u.id);
      if (u.personAId && !branchByPerson.has(u.personAId)) {
        branchByPerson.set(u.personAId, assignedSlug);
      }
      if (u.personBId && !branchByPerson.has(u.personBId)) {
        branchByPerson.set(u.personBId, assignedSlug);
      }
      for (const subId of u.childrenIds) {
        if (!branchByPerson.has(subId)) {
          branchByPerson.set(subId, assignedSlug);
        }
        for (const cu of unionsByParent.get(subId) || []) {
          if (!visited.has(cu.id)) queue.push(cu);
        }
      }
    }
  });

  const updatedPeople = tree.people.map((p) => {
    const derivedBranch = branchByPerson.get(p.id);
    return derivedBranch ? { ...p, branch: derivedBranch } : p;
  });

  const nextTreePreSort: FamilyTreeConfig = {
    ...tree,
    people: updatedPeople,
    unions: chronologicallySortedUnions,
  };

  const depthMap = computeGenerationDepthMap(nextTreePreSort);
  const sortedPeople = sortPeopleChronologically(updatedPeople, depthMap);

  // Also order unions vertically by generation depth & parents' birth/marriage year (Root union first)
  const updatedPeopleById = new Map<string, TreePerson>();
  for (const p of sortedPeople) updatedPeopleById.set(p.id, p);

  const sortedUnions = chronologicallySortedUnions
    .map((u, idx) => ({ u, idx }))
    .sort((a, b) => {
      if (a.u.id === rootUnion.id) return -1;
      if (b.u.id === rootUnion.id) return 1;
      const da = depthMap.get(a.u.personAId) ?? depthMap.get(a.u.personBId) ?? 999;
      const db = depthMap.get(b.u.personAId) ?? depthMap.get(b.u.personBId) ?? 999;
      if (da !== db) return da - db;
      const ya = Math.min(
        parseBirthYearNum(updatedPeopleById.get(a.u.personAId)?.born),
        parseBirthYearNum(updatedPeopleById.get(a.u.personBId)?.born),
        parseBirthYearNum(a.u.marriedYear)
      );
      const yb = Math.min(
        parseBirthYearNum(updatedPeopleById.get(b.u.personAId)?.born),
        parseBirthYearNum(updatedPeopleById.get(b.u.personBId)?.born),
        parseBirthYearNum(b.u.marriedYear)
      );
      if (ya !== yb) return ya - yb;
      return a.idx - b.idx;
    })
    .map((x) => x.u);

  return {
    ...tree,
    people: sortedPeople,
    unions: sortedUnions,
  };
}

/**
 * Formats a union as a clear human-readable couple/parent option for dropdowns, e.g.:
 * "Marcelo S. Dela Cruz & Engracia Reyes Dela Cruz (Root · m. 1928)"
 */
export const UNLINKED_BRANCH_LABEL = "Not yet linked";

export function formatUnionLabel(
  union: TreeUnion,
  peopleById: Map<string, TreePerson>,
  depthMap: Map<string, number>
): string {
  const pA = peopleById.get(union.personAId);
  const pB = union.personBId ? peopleById.get(union.personBId) : undefined;
  // No verdict on the household: just who is connected. A union with one
  // person is that person; the absence of a second parent is not a category.
  const names = pB
    ? `${pA?.fullName || "Unknown"} & ${pB.fullName}`
    : `${pA?.fullName || "Unknown"}`;
  const depth = depthMap.get(union.personAId);
  const genTag = depth !== undefined ? formatGenerationDepth(depth, true) : "Unlinked";
  const mTag = union.marriedYear ? ` · m. ${union.marriedYear}` : "";
  return `${names} (${genTag}${mTag})`;
}


function extractGivenFirstName(fullName: string): string {
  const cleaned = fullName
    .replace(
      /^(Don|Doña|Papa|Mama|Col\.|Dr\.|Engr\.|Prof\.|Tito|Tita|Lolo|Lola|Mr\.|Mrs\.|Ms\.)\s+/i,
      ""
    )
    .trim();
  return cleaned.split(/\s+/)[0] || fullName.trim();
}

export interface DerivedBranchInfo {
  isLinked: boolean;
  headPerson?: TreePerson;
  spousePerson?: TreePerson;
  displayName: string; // e.g. "Antonio’s Lineage" or "Not yet linked"
  headCouple: string; // e.g. "Antonio S. Dela Cruz & Clara Morales" or "Not yet linked"
}

/**
 * Automatically derives a branch's 1st Gen head & lineage name from the tree's Root union children
 * ONLY. Descendants are never used as a lineage head; until a 1st Gen relative is filled out for
 * that branch, returns "Not yet linked".
 */
export function deriveBranchLineage(
  slug: BranchSlug,
  tree: FamilyTreeConfig,
  explicitBranch?: Partial<BranchConfig>
): DerivedBranchInfo {
  const peopleById = new Map<string, TreePerson>();
  for (const p of tree.people) {
    peopleById.set(p.id, p);
  }

  const rootUnion =
    tree.unions.find((u) => u.id === tree.rootUnionId) || tree.unions[0];

  // 1. Prefer a direct child of the Root / Progenitors union assigned to this branch
  let headPerson: TreePerson | undefined;
  if (rootUnion) {
    for (const cid of rootUnion.childrenIds) {
      const candidate = peopleById.get(cid);
      if (candidate && candidate.branch === slug) {
        headPerson = candidate;
        break;
      }
    }
  }

  // 2. No cross-generation fallback. A lineage name must always belong to a direct child of the
  // Root / Progenitors union, so a 2nd/3rd Gen descendant (or an unlinked member) who happens to
  // carry this branch tag must never become the named head of a 1st Gen lineage. `db.ts` runs
  // `autoPropagateTreeBranches` before this, so every root child already owns a distinct slug and
  // an unmatched slug simply means this branch has no 1st Gen member yet -> "Not yet linked".

  const cleanHeadName = headPerson?.fullName?.trim() || "";
  const isPlaceholder =
    !cleanHeadName ||
    /^new family member$/i.test(cleanHeadName) ||
    /^progenitor\b/i.test(cleanHeadName) ||
    /^not yet linked$/i.test(cleanHeadName);

  if (!headPerson || isPlaceholder) {
    const manualName = explicitBranch?.name?.trim() || "";
    const hasManual =
      manualName.length > 0 &&
      !/^not yet linked$/i.test(manualName);
    return {
      isLinked: hasManual,
      displayName: hasManual ? manualName : UNLINKED_BRANCH_LABEL,
      headCouple:
        explicitBranch?.headCouple?.trim() &&
        !/^not yet linked$/i.test(explicitBranch.headCouple.trim())
          ? explicitBranch.headCouple.trim()
          : UNLINKED_BRANCH_LABEL,
    };
  }

  // Find spouse/partner on headPerson's first union (where headPerson is parent)
  const headUnion = tree.unions.find(
    (u) =>
      u.id !== rootUnion?.id &&
      (u.personAId === headPerson!.id || u.personBId === headPerson!.id)
  );
  const partnerId = headUnion
    ? headUnion.personAId === headPerson.id
      ? headUnion.personBId
      : headUnion.personAId
    : "";
  const spousePerson = partnerId ? peopleById.get(partnerId) : undefined;

  const firstName = extractGivenFirstName(cleanHeadName);
  const possessive = firstName.endsWith("s")
    ? `${firstName}’ Lineage`
    : `${firstName}’s Lineage`;

  const manualName = explicitBranch?.name?.trim() || "";
  const displayName =
    manualName && !/^not yet linked$/i.test(manualName)
      ? manualName
      : possessive;

  const manualCouple = explicitBranch?.headCouple?.trim() || "";
  const autoCouple = spousePerson?.fullName?.trim()
    ? `${cleanHeadName} & ${spousePerson.fullName.trim()}`
    : cleanHeadName;

  return {
    isLinked: true,
    headPerson,
    spousePerson,
    displayName,
    headCouple:
      manualCouple && !/^not yet linked$/i.test(manualCouple)
        ? manualCouple
        : autoCouple,
  };
}

/**
 * Clean empty template used when the organiser chooses "Wipe Demo Data" to start entering their real clan.
 */
/**
 * The config of the ROOT space (clanroots.vercel.app, no /c/<slug>).
 *
 * The root belongs to the product, not to a family. It used to serve a sample
 * family, and its name, founders and reunion coordinator leaked into the header,
 * the footer and the page data of every root page. This is what the root serves
 * now: no people, no gallery, no reunion — only the product's own identity.
 */
export function createRootSpaceConfig(): SiteConfig {
  const base = createBlankWipedConfig();
  return {
    ...base,
    family: {
      ...base.family,
      siteTitle: "ClanRoots",
      surname: "ClanRoots",
      origin: "",
    },
    founders: {
      patriarch: { ...base.founders.patriarch, fullName: "", shortName: "Clan" },
      matriarch: { ...base.founders.matriarch, fullName: "", shortName: "Roots" },
    },
    tree: { rootUnionId: "", people: [], unions: [] },
    reunion: {
      ...base.reunion,
      coordinatorName: "",
      coordinatorRole: "",
    },
    gallery: [],
  };
}

export function createBlankWipedConfig(): SiteConfig {
  const makeUnlinkedBranch = (
    slug: BranchSlug,
    roman: string
  ): BranchConfig => ({
    slug,
    name: "",
    headCouple: "",
    roleLine: `1st Gen · ${roman} (Not yet linked)`,
    homeCity: "",
    establishedLabel: `1st Gen · ${roman}`,
    elderName: "",
    elderEmail: "",
    story: "",
  });

  return {
    family: {
      siteTitle: "ClanRoots",
      surname: "Our Family",
      origin: "Ancestral Origin (Click Edit to Set)",
      establishedYear: new Date().getFullYear(),
      foundersMarriageYear: new Date().getFullYear(),
      generationsCount: 1,
      grandchildrenCount: 0,
      greatGrandchildrenCount: 0,
      motto: "Connected by roots, united by history.",
      heroPortrait: "",
    },
    founders: {
      patriarch: {
        fullName: "Patriarch (Click to Edit)",
        shortName: "Patriarch",
        birthYear: "",
        birthplace: "",
        biography: "",
        photoUrl: "",
      },
      matriarch: {
        fullName: "Matriarch (Click to Edit)",
        shortName: "Matriarch",
        birthYear: "",
        birthplace: "",
        biography: "",
        photoUrl: "",
      },
    },
    branches: {
      daniel: makeUnlinkedBranch("daniel", "Branch I"),
      miriam: makeUnlinkedBranch("miriam", "Branch II"),
      caleb: makeUnlinkedBranch("caleb", "Branch III"),
      grace: makeUnlinkedBranch("grace", "Branch IV"),
    },
    tree: {
      rootUnionId: "u-root",
      people: [
        {
          id: "p-root-a",
          fullName: "Progenitor A",
          nickname: "Root A",
          born: "",
          died: "",
          branch: "root",
          photoUrl: "",
          roleOrOccupation: "Root / Progenitor",
          location: "",
          socialHandle: "",
          notes: "",
        },
        {
          id: "p-root-b",
          fullName: "Progenitor B",
          nickname: "Root B",
          born: "",
          died: "",
          branch: "root",
          photoUrl: "",
          roleOrOccupation: "Root / Progenitor",
          location: "",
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
      status: "tba",
      editionLabel: "Upcoming Reunion",
      announcement:
        "Reunion dates and venue have not been set yet. Register your household below to receive updates.",
      theme: "",
      headlines: [
        { key: "when", label: "When", value: "TBA", note: "Dates in planning" },
        { key: "where", label: "Where", value: "TBA", note: "Venue in planning" },
        { key: "programme", label: "Programme", value: "TBA", note: "Schedule TBA" },
        { key: "cost", label: "Cost", value: "TBA", note: "Details TBA" },
      ],
      plannedActivities: ["", "", "", "", ""],
      dates: "TBA",
      registrationNote:
        "Register your household to join the family directory.",
      venueName: "TBA",
      venueCity: "",
      streetAddress: "",
      hostLabel: "",
      reunionEmail: "",
      coordinatorName: "TBA",
      coordinatorRole: "Reunion Coordinator",
      coordinatorEmail: "",
      coordinatorPhone: "",
      coverPhoto: "",
    },
    gallery: [],
  };
}

