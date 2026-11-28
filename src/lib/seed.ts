import type { BranchSlug } from "./family";

export interface RelativeRecord {
  id: number;
  householdName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  branch: BranchSlug;
  connection: string;
  attendance: "attending" | "maybe" | "unable";
  partySize: number;
  lodgingPreference: string;
  dietaryNotes: string;
  message: string;
  avatarUrl: string;
  registeredAt: string;
}

export const SEED_RELATIVES: Omit<RelativeRecord, "id">[] = [
  {
    householdName: "Eduardo & Maria Dela Cruz Household",
    contactName: "Eduardo Dela Cruz",
    email: "eduardo.maria@delacruzclan.example",
    phone: "+63 917 555 0101",
    city: "Quezon City, Metro Manila",
    branch: "daniel",
    connection: "Direct descendant (child, grandchild, great-grandchild)",
    attendance: "attending",
    partySize: 6,
    lodgingPreference: "Ancestral estate / shared clan villa block",
    dietaryNotes: "Low-sodium options for elders",
    message:
      "Bringing Lolo Marcelo's 1928 carpentry ledger and framed wedding portrait from Malolos!",
    avatarUrl: "",
    registeredAt: "2026-08-14T10:15:00.000Z",
  },
  {
    householdName: "Lourdes Dela Cruz & Rafael Tan",
    contactName: "Lourdes Dela Cruz-Tan",
    email: "lourdes.tan@delacruzclan.example",
    phone: "+63 918 555 0144",
    city: "Malolos, Bulacan",
    branch: "daniel",
    connection: "Direct descendant (child, grandchild, great-grandchild)",
    attendance: "attending",
    partySize: 5,
    lodgingPreference: "Staying with Bulacan / Manila kin (day visitor)",
    dietaryNotes: "",
    message:
      "Preparing pastillas de leche and Lola Engracia's ensaymada recipe for the welcome merienda.",
    avatarUrl: "",
    registeredAt: "2026-09-01T08:30:00.000Z",
  },
  {
    householdName: "Marisol Santos & Gabriel Mendoza",
    contactName: "Marisol Santos",
    email: "marisol.santos@delacruzclan.example",
    phone: "+1 650 555 0198",
    city: "Daly City, California",
    branch: "miriam",
    connection: "Direct descendant (child, grandchild, great-grandchild)",
    attendance: "attending",
    partySize: 3,
    lodgingPreference: "Nearby resort / hotel block",
    dietaryNotes: "One pescatarian adult",
    message:
      "Digitizing Tita Beatriz's 1950s Cavite & Manila photo albums for the archive exhibit.",
    avatarUrl: "",
    registeredAt: "2026-09-18T16:40:00.000Z",
  },
  {
    householdName: "Marco & Tala Dela Cruz",
    contactName: "Marco Dela Cruz",
    email: "marco.cebu@delacruzclan.example",
    phone: "+63 920 555 0172",
    city: "Cebu City, Philippines",
    branch: "caleb",
    connection: "Direct descendant (child, grandchild, great-grandchild)",
    attendance: "maybe",
    partySize: 2,
    lodgingPreference: "No preference yet (waiting on venue details)",
    dietaryNotes: "",
    message:
      "Helping Tita Teresa verify the missing birthdays on the Cebu sub-branch before the reunion.",
    avatarUrl: "",
    registeredAt: "2026-10-07T09:20:00.000Z",
  },
  {
    householdName: "Elena D. Aquino & Iloilo Household",
    contactName: "Patricia Aquino",
    email: "patricia.aquino@delacruzclan.example",
    phone: "+63 917 555 0311",
    city: "Iloilo City, Philippines",
    branch: "grace",
    connection: "Direct descendant (child, grandchild, great-grandchild)",
    attendance: "attending",
    partySize: 4,
    lodgingPreference: "Ancestral estate / shared clan villa block",
    dietaryNotes: "Ground-floor room near veranda for Lola Elena",
    message:
      "Andres and the Iloilo cousins are rehearsing kundiman and acoustic classics for Saturday night!",
    avatarUrl: "",
    registeredAt: "2026-10-25T19:10:00.000Z",
  },
  {
    householdName: "Bianca Dela Cruz",
    contactName: "Bianca Dela Cruz",
    email: "bianca.secretary@delacruzclan.example",
    phone: "+63 917 555 0192",
    city: "Quezon City, Metro Manila",
    branch: "daniel",
    connection: "Direct descendant (child, grandchild, great-grandchild)",
    attendance: "attending",
    partySize: 1,
    lodgingPreference: "Ancestral estate / shared clan villa block",
    dietaryNotes: "",
    message:
      "Coordinating venue inspections in Bulacan and Tagaytay with all four branch elders.",
    avatarUrl: "",
    registeredAt: "2026-11-05T11:45:00.000Z",
  },
];
