"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Mail,
  Users,
} from "lucide-react";
import {
  ATTENDANCE_OPTIONS,
  BRANCH_PALETTES,
  BRANCH_SLUGS,
  BranchConfig,
  BranchSlug,
  CONNECTION_OPTIONS,
  isBranchSlug,
  LODGING_OPTIONS,
  SiteConfig,
} from "@/lib/family";
import { RelativeRecord } from "@/lib/seed";
import { PhotoPicker } from "./PhotoPicker";
import { Avatar } from "./Avatar";

interface RegisterFormClientProps {
  config: SiteConfig;
  initialBranch?: string;
}

export function RegisterFormClient({
  config,
  initialBranch,
}: RegisterFormClientProps) {
  const router = useRouter();
  const { family, branches, reunion } = config;

  const defaultBranch: BranchSlug =
    initialBranch && isBranchSlug(initialBranch) ? initialBranch : "daniel";

  const [householdName, setHouseholdName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [branch, setBranch] = useState<BranchSlug>(defaultBranch);
  const [connection, setConnection] = useState<string>(CONNECTION_OPTIONS[0]);
  const [attendance, setAttendance] = useState<
    "attending" | "maybe" | "unable"
  >("attending");
  const [partySize, setPartySize] = useState(2);
  const [lodgingPreference, setLodgingPreference] = useState<string>(
    LODGING_OPTIONS[0]
  );
  const [dietaryNotes, setDietaryNotes] = useState("");
  const [message, setMessage] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRecord, setCreatedRecord] = useState<RelativeRecord | null>(
    null
  );

  const selectedBranch: BranchConfig = branches[branch];
  const selectedPalette = BRANCH_PALETTES[branch];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/relatives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdName,
          contactName,
          email,
          phone,
          city,
          branch,
          connection,
          attendance,
          partySize,
          lodgingPreference,
          dietaryNotes,
          message,
          avatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Registration failed.");
        return;
      }
      setCreatedRecord(data.relative);
      router.refresh();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Network error submitting form."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (createdRecord) {
    const bInfo = branches[createdRecord.branch];
    return (
      <div className="mx-auto max-w-2xl rounded-3xl border border-emerald-200 bg-white p-8 shadow-md">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
              Household Added to {family.siteTitle}
            </p>
            <h2 className="font-serif text-2xl font-bold text-ink-900">
              Welcome to the register, {createdRecord.householdName}!
            </h2>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-4 rounded-2xl border border-parchment-200 bg-parchment-50 p-4">
          <Avatar
            name={createdRecord.householdName}
            photoUrl={createdRecord.avatarUrl}
            branch={createdRecord.branch}
            size="lg"
          />
          <div>
            <p className="font-serif text-base font-bold text-ink-900">
              {createdRecord.householdName}
            </p>
            <p className="text-xs text-ink-600">
              {bInfo.name} · Party of {createdRecord.partySize} ·{" "}
              {createdRecord.city || "Location noted"}
            </p>
            <p className="text-xs text-ink-500">
              Registered email: {createdRecord.email}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-parchment-200 bg-white p-5 text-xs leading-relaxed text-ink-700 space-y-2">
          <p className="font-semibold text-ink-900">
            Next steps &amp; branch elder contact:
          </p>
          <p>
            Your household now appears in the{" "}
            <strong>{family.siteTitle} Directory</strong> under{" "}
            <strong>{bInfo.name}</strong> ({bInfo.headCouple}). No payment is
            collected now; {reunion.coordinatorName} will notify all registered
            households as soon as reunion plans are confirmed.
          </p>
          <p className="flex items-center gap-1.5 pt-1 text-ink-800">
            <Mail className="h-3.5 w-3.5 text-gold-600" />
            Branch elder: <strong>{bInfo.elderName}</strong> (
            <a href={`mailto:${bInfo.elderEmail}`} className="underline">
              {bInfo.elderEmail}
            </a>
            )
          </p>
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href="/family"
            className="inline-flex items-center gap-2 rounded-full bg-forest-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 transition"
          >
            <Users className="h-4 w-4" />
            View in Family Directory
          </Link>
          <Link
            href="/#tree"
            className="inline-flex items-center gap-1.5 rounded-full border border-parchment-300 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-parchment-100 transition"
          >
            Back to Family Tree
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto max-w-3xl space-y-8 rounded-3xl border border-parchment-200 bg-white p-6 sm:p-10 shadow-sm"
    >
      {/* Step 1: Household & Photo */}
      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
          Step 1 · Household &amp; Portrait
        </span>
        <h2 className="mt-1 font-serif text-xl font-bold text-ink-900">
          Who is in your {family.surname} household?
        </h2>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Household display name *
            </label>
            <input
              type="text"
              required
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder={`e.g. Kunle & Sade ${family.surname} Household`}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Primary contact name *
            </label>
            <input
              type="text"
              required
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Your full name"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Email address * (used later if you update your photo)
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Phone / WhatsApp (optional)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 … / +44 … / +1 …"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Current city &amp; country
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Ibadan, Nigeria · London, UK · Houston, USA"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
        </div>

        <div className="mt-4">
          <PhotoPicker
            label="Optional household photo"
            value={avatarUrl}
            onChange={setAvatarUrl}
            mode="avatar"
            fallbackName={householdName || contactName || family.surname}
            branch={branch}
          />
        </div>
      </div>

      {/* Step 2: Branch Selection */}
      <div className="border-t border-parchment-200 pt-7">
        <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
          Step 2 · Family Branch
        </span>
        <h2 className="mt-1 font-serif text-xl font-bold text-ink-900">
          Choose your 1st Generation family branch
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {BRANCH_SLUGS.map((slug) => {
            const b = branches[slug];
            const pal = BRANCH_PALETTES[slug];
            const active = branch === slug;
            return (
              <label
                key={slug}
                className={`cursor-pointer rounded-2xl border p-4 transition ${
                  active
                    ? `${pal.bg} ${pal.border} ring-2 ring-gold-400`
                    : "border-parchment-200 bg-white hover:bg-parchment-50"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="branch"
                    value={slug}
                    checked={active}
                    onChange={() => setBranch(slug)}
                    className="mt-1 text-forest-700 focus:ring-gold-500"
                  />
                  <div>
                    <p className="font-serif text-sm font-bold text-ink-900">
                      {b.name}
                    </p>
                    <p className="text-xs font-medium text-ink-700">
                      {b.headCouple}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-500">
                      {b.roleLine} · {b.homeCity}
                    </p>
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        {/* Selected Branch Elder Box */}
        <div
          className={`mt-4 rounded-2xl border p-4 text-xs ${selectedPalette.bg} ${selectedPalette.border}`}
        >
          <span className="font-semibold text-ink-900">
            {selectedBranch.name} elder contact:{" "}
          </span>
          <span className="text-ink-800">
            {selectedBranch.elderName} ({selectedBranch.elderEmail})
          </span>
        </div>

        <div className="mt-4">
          <label className="block text-xs font-semibold text-ink-800 mb-1">
            How are you connected?
          </label>
          <select
            value={connection}
            onChange={(e) => setConnection(e.target.value)}
            className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
          >
            {CONNECTION_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Step 3: Reunion Interest & Note */}
      <div className="border-t border-parchment-200 pt-7">
        <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
          Step 3 · Gathering Interest &amp; Family Note
        </span>
        <h2 className="mt-1 font-serif text-xl font-bold text-ink-900">
          Reunion planning &amp; directory message
        </h2>
        <p className="mt-1 text-xs text-ink-500">{reunion.registrationNote}</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Gathering interest
            </label>
            <select
              value={attendance}
              onChange={(e) =>
                setAttendance(
                  e.target.value as "attending" | "maybe" | "unable"
                )
              }
              className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            >
              {ATTENDANCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Household size
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value || 1))}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Lodging preference (for planning estimates)
            </label>
            <select
              value={lodgingPreference}
              onChange={(e) => setLodgingPreference(e.target.value)}
              className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            >
              {LODGING_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Accessibility or dietary notes (optional)
            </label>
            <input
              type="text"
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              placeholder="e.g. Ground-floor room for elder, nut allergy, vegetarian"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Short greeting or note for the directory (optional)
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share a quick greeting, milestone, or family memory…"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-2">
        <Link
          href="/family"
          className="rounded-full border border-parchment-300 px-5 py-2.5 text-xs font-semibold text-ink-700 hover:bg-parchment-100"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 rounded-full bg-forest-700 px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-forest-800 disabled:opacity-60 transition"
        >
          {submitting ? "Adding household…" : "Add household to register"}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
