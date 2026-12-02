"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { SearchSelect } from "./SearchSelect";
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
  BranchSlug,
  composeFullName,
  computeDynamicBranches,
  computeGenerationDepthMap,
  CONNECTION_OPTIONS,
  formatGenerationDepth,
  formatPersonYears,
  formatUnionLabel,
  getDisplayNickname,
  isBranchSlug,
  LODGING_OPTIONS,
  normalizeClanSurname,
  parseStructuredName,
  SiteConfig,
  sortPeopleChronologically,
  SUFFIX_OPTIONS,
  TreePerson,
} from "@/lib/family";
import type { RelativeRecord } from "@/lib/relative-types";
import { PhotoPicker } from "./PhotoPicker";
import { Avatar } from "./Avatar";
import { useClanHref } from "@/lib/use-clan-href";

interface RegisterFormClientProps {
  config: SiteConfig;
  initialBranch?: string;
}

export function RegisterFormClient({
  config,
  initialBranch,
}: RegisterFormClientProps) {
  const href = useClanHref();
  const router = useRouter();
  const { family, branches, reunion } = config;

  const defaultBranch: BranchSlug =
    initialBranch && isBranchSlug(initialBranch) ? initialBranch : "daniel";

  const [linkedPersonId, setLinkedPersonId] = useState<string>("");
  const [addSelfToTree, setAddSelfToTree] = useState<boolean>(true);
  const [parentUnionId, setParentUnionId] = useState<string>("");
  const [birthYear, setBirthYear] = useState<string>("");
  const [nickname, setNickname] = useState<string>("");

  const [householdName, setHouseholdName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [suffix, setSuffix] = useState("");
  const [email, setEmail] = useState("");

  const contactName = useMemo(
    () => composeFullName({ firstName, middleName, lastName, suffix }),
    [firstName, middleName, lastName, suffix]
  );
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

  const dynamicBranches = useMemo(
    () => computeDynamicBranches(config.tree, branches),
    [config.tree, branches]
  );
  const depthMap = useMemo(
    () => computeGenerationDepthMap(config.tree),
    [config.tree]
  );
  const peopleById = useMemo(() => {
    const m = new Map<string, TreePerson>();
    for (const p of config.tree.people) m.set(p.id, p);
    return m;
  }, [config.tree.people]);
  const sortedPeople = useMemo(
    () => sortPeopleChronologically(config.tree.people, depthMap),
    [config.tree.people, depthMap]
  );

  function handleSelectExistingTreeMember(pid: string) {
    setLinkedPersonId(pid);
    if (!pid) return;
    const person = peopleById.get(pid);
    if (!person) return;

    const parts = parseStructuredName(person);
    setFirstName(parts.firstName);
    setMiddleName(parts.middleName);
    setLastName(parts.lastName);
    setSuffix(parts.suffix);
    setNickname(person.nickname || "");
    setBirthYear(person.born || "");
    if (person.location) setCity(person.location);
    if (person.photoUrl) setAvatarUrl(person.photoUrl);
    if (isBranchSlug(person.branch)) setBranch(person.branch);

    // Find spouse to auto-compose household name
    const u = config.tree.unions.find(
      (un) => un.personAId === pid || un.personBId === pid
    );
    const spId = u ? (u.personAId === pid ? u.personBId : u.personAId) : "";
    const spouse = spId ? peopleById.get(spId) : undefined;
    if (spouse) {
      setHouseholdName(`${person.fullName} & ${spouse.fullName} Household`);
    } else {
      setHouseholdName(`${person.fullName} Household`);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      let effectiveBranch = branch;

      // Also create or update the relative on the Family Tree so there's zero duplicate entry!
      if (linkedPersonId || addSelfToTree) {
        const treeRes = await fetch("/api/tree/member", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            personId: linkedPersonId || undefined,
            firstName,
            middleName,
            lastName,
            suffix,
            fullName: contactName,
            nickname,
            born: birthYear,
            photoUrl: avatarUrl,
            location: city,
            parentMode: linkedPersonId
              ? "keep"
              : parentUnionId
              ? "union"
              : "none",
            parentUnionId: parentUnionId || undefined,
          }),
        });
        const treeData = await treeRes.json();
        if (treeRes.ok && treeData?.person?.branch && isBranchSlug(treeData.person.branch)) {
          effectiveBranch = treeData.person.branch;
        }
      }

      const res = await fetch("/api/relatives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdName,
          contactName,
          email,
          phone,
          city,
          branch: effectiveBranch,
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
            href={href("/family")}
            className="inline-flex items-center gap-2 rounded-full bg-forest-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-forest-800 transition"
          >
            <Users className="h-4 w-4" />
            View in Family Directory
          </Link>
          <Link
            href={href("/tree")}
            className="inline-flex items-center gap-1.5 rounded-full border border-parchment-300 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-parchment-100 transition"
          >
            Next: View Yourself on Family Tree
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href={href("/")}
            className="inline-flex items-center gap-1.5 rounded-full border border-parchment-300 px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-parchment-100 transition"
          >
            Add Spouses / Children on Home →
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
      {/* Clear 3-Step Reunion Registration Roadmap */}
      <div className="rounded-2xl border border-gold-300/70 bg-parchment-50 p-4 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-widest text-gold-700">
          Simple 3-Step Registration Guide
        </p>
        <div className="grid gap-2 sm:grid-cols-3 text-xs text-ink-800">
          <div className="rounded-xl bg-white p-2.5 border border-parchment-200">
            <span className="font-bold text-forest-800">1. Match or Add:</span>{" "}
            Pick your name if you’re already on the tree, or type your name to
            add yourself automatically.
          </div>
          <div className="rounded-xl bg-white p-2.5 border border-parchment-200">
            <span className="font-bold text-forest-800">2. Household Info:</span>{" "}
            Enter your contact email, city, and optional household photo.
          </div>
          <div className="rounded-xl bg-white p-2.5 border border-parchment-200">
            <span className="font-bold text-forest-800">3. Reunion RSVP:</span>{" "}
            Choose your attendance &amp; party size (no payment collected now!).
          </div>
        </div>
      </div>

      {/* Step 1: Household & Photo */}
      <div>
        <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
          Step 1 · Link to Family Tree &amp; Household Details
        </span>
        <h2 className="mt-1 font-serif text-xl font-bold text-ink-900">
          Who is in your {normalizeClanSurname(family.surname)} household?
        </h2>
        <p className="mt-1 text-xs text-ink-600">
          Select yourself if you are already on the family tree to prevent duplicate entries, or enter your details below to be added automatically.
        </p>

        {/* Duplicate-Free Existing Member Selector */}
        <div className="mt-4 rounded-2xl border border-parchment-200 bg-parchment-50/80 p-4">
          <label htmlFor="reg-f1" className="block text-xs font-semibold text-ink-800 mb-1.5">
            Are you already listed on the family tree?
          </label>
          <SearchSelect
            value={linkedPersonId}
            onChange={handleSelectExistingTreeMember}
            placeholder="+ Not listed yet — create my entry on the family tree"
            pinned={[{ value: "", label: "+ Not listed yet — create my entry on the family tree" }]}
            options={sortedPeople.map((p) => {
              const depth = depthMap.get(p.id);
              const genText = depth !== undefined ? formatGenerationDepth(depth) : "Not linked";
              return {
                value: p.id,
                label: p.fullName,
                detail: `“${getDisplayNickname(p)}” · ${genText} · ${formatPersonYears(p.born, p.died).text}`,
                keywords: `${p.nickname || ""} ${p.born || ""}`,
              };
            })}
          />

          {!linkedPersonId && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Parents on the Family Tree (automatically sets your 1st Gen branch!)
                </label>
                <SearchSelect
                  value={parentUnionId}
                  onChange={setParentUnionId}
                  placeholder="Not linked yet (place in Unlinked Relatives tray for now)"
                  searchPlaceholder="Search couples by name…"
                  pinned={[
                    {
                      value: "",
                      label: "Not linked yet (place in Unlinked Relatives tray for now)",
                    },
                  ]}
                  options={config.tree.unions.map((u) => ({
                    value: u.id,
                    label: formatUnionLabel(u, peopleById, depthMap),
                  }))}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Nickname (shown on tree)
                </label>
                <input id="reg-f1"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="e.g. Tunde"
                  className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="reg-f2" className="block text-xs font-semibold text-ink-800 mb-1">
                  Birth year (optional)
                </label>
                <input id="reg-f2"
                  type="text"
                  value={birthYear}
                  onChange={(e) => setBirthYear(e.target.value)}
                  placeholder="e.g. 1990"
                  className="w-full rounded-xl border border-parchment-300 bg-white px-3 py-2 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs text-ink-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addSelfToTree}
                    onChange={(e) => setAddSelfToTree(e.target.checked)}
                    className="rounded text-forest-700"
                  />
                  Also add/sync me onto the interactive Family Tree
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="reg-f3" className="block text-xs font-semibold text-ink-800 mb-1">
              First name *
            </label>
            <input id="reg-f3"
              type="text"
              required
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label htmlFor="reg-f4" className="block text-xs font-semibold text-ink-800 mb-1">
              Middle / Maiden name
            </label>
            <input id="reg-f4"
              type="text"
              value={middleName}
              onChange={(e) => setMiddleName(e.target.value)}
              placeholder="e.g. Reyes (links clans)"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label htmlFor="reg-f5" className="block text-xs font-semibold text-ink-800 mb-1">
              Last name *
            </label>
            <input id="reg-f5"
              type="text"
              required
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder={`e.g. ${family.surname}`}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label htmlFor="reg-f6" className="block text-xs font-semibold text-ink-800 mb-1">
              Suffix (optional)
            </label>
            <input id="reg-f6"
              type="text"
              list="register-suffix-options"
              value={suffix}
              onChange={(e) => setSuffix(e.target.value)}
              placeholder="e.g. Jr., Sr., III"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
            <datalist id="register-suffix-options">
              {SUFFIX_OPTIONS.map((opt) => (
                <option key={opt} value={opt} />
              ))}
            </datalist>
            <p className="mt-1 text-[11px] text-ink-600 leading-snug">
              Shown after the last name, e.g. &quot;Juan Reyes Santos
              Jr.&quot;
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="reg-f7" className="block text-xs font-semibold text-ink-800 mb-1">
              Household display name *
            </label>
            <input id="reg-f7"
              type="text"
              required
              value={householdName}
              onChange={(e) => setHouseholdName(e.target.value)}
              placeholder={`e.g. Kunle & Sade ${family.surname} Household`}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label htmlFor="reg-f8" className="block text-xs font-semibold text-ink-800 mb-1">
              Email address * (used later if you update your photo)
            </label>
            <input id="reg-f8"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div>
            <label htmlFor="reg-f9" className="block text-xs font-semibold text-ink-800 mb-1">
              Phone / WhatsApp (optional)
            </label>
            <input id="reg-f9"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234 … / +44 … / +1 …"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="reg-f10" className="block text-xs font-semibold text-ink-800 mb-1">
              Current city &amp; country
            </label>
            <input id="reg-f10"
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

      {/* Step 2: Automatic Branch Lineage & Connection */}
      <div className="border-t border-parchment-200 pt-7">
        <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
          Step 2 · 1st Generation Lineage (Automatic)
        </span>
        <h2 className="mt-1 font-serif text-xl font-bold text-ink-900">
          Your family branch is derived from your tree connections
        </h2>
        <p className="mt-1 text-xs text-ink-600">
          Lineages are set automatically from the 1st Generation children of our Progenitors. If you know which existing 1st Gen branch your household belongs to, you may also select it below.
        </p>

        {dynamicBranches.length > 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {dynamicBranches.map((db) => {
              const pal = BRANCH_PALETTES[db.paletteSlug];
              const active = branch === db.paletteSlug;
              return (
                <label
                  key={db.id}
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
                      value={db.paletteSlug}
                      checked={active}
                      onChange={() => setBranch(db.paletteSlug)}
                      className="mt-1 text-forest-700 focus:ring-gold-500"
                    />
                    <div>
                      <p className="font-serif text-sm font-bold text-ink-900">
                        {db.romanLabel} · {db.displayName}
                      </p>
                      <p className="text-xs font-medium text-ink-700">
                        {db.headCouple}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-500">
                        {db.roleLine || "1st Generation Lineage"}
                        {db.homeCity ? ` · ${db.homeCity}` : ""}
                      </p>
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-dashed border-parchment-300 bg-parchment-50 p-4 text-xs text-ink-700">
            <strong>No 1st Generation branches yet:</strong> Once children of the Progenitors are linked on the Family Tree, 1st Generation branches appear automatically. Your household will be saved cleanly and linked automatically once connected.
          </div>
        )}

        <div className="mt-4">
          <label htmlFor="reg-f11" className="block text-xs font-semibold text-ink-800 mb-1">
            How is your household connected?
          </label>
          <select id="reg-f11"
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
            <label htmlFor="reg-f12" className="block text-xs font-semibold text-ink-800 mb-1">
              Gathering interest
            </label>
            <select id="reg-f12"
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
            <label htmlFor="reg-f13" className="block text-xs font-semibold text-ink-800 mb-1">
              Household size
            </label>
            <input id="reg-f13"
              type="number"
              min={1}
              max={30}
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value || 1))}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="reg-f14" className="block text-xs font-semibold text-ink-800 mb-1">
              Lodging preference (for planning estimates)
            </label>
            <select id="reg-f14"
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
            <label htmlFor="reg-f15" className="block text-xs font-semibold text-ink-800 mb-1">
              Accessibility or dietary notes (optional)
            </label>
            <input id="reg-f15"
              type="text"
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              placeholder="e.g. Ground-floor room for elder, nut allergy, vegetarian"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="reg-f16" className="block text-xs font-semibold text-ink-800 mb-1">
              Short greeting or note for the directory (optional)
            </label>
            <textarea id="reg-f16"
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
          href={href("/family")}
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
