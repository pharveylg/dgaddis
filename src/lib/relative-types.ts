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
