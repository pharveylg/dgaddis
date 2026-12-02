"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Camera,
  MapPin,
  Users,
  UserPlus,
  X,
  CheckCircle2,
  AlertCircle,
  Search,
} from "lucide-react";
import {
  BRANCH_PALETTES,
  BranchConfig,
  BranchSlug,
  computeDynamicBranches,
  FamilyTreeConfig,
} from "@/lib/family";
import type { RelativeRecord } from "@/lib/relative-types";
import { Avatar } from "./Avatar";
import { PhotoPicker } from "./PhotoPicker";
import { useClanHref } from "@/lib/use-clan-href";

interface DirectoryClientProps {
  relatives: RelativeRecord[];
  branches: Record<BranchSlug, BranchConfig>;
  tree: FamilyTreeConfig;
  surname: string;
}

export function DirectoryClient({
  relatives,
  branches,
  tree,
  surname,
}: DirectoryClientProps) {
  const href = useClanHref();
  const router = useRouter();
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);

  const dynamicBranches = useMemo(
    () => computeDynamicBranches(tree, branches),
    [tree, branches]
  );

  // Photo modal state
  const [email, setEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccess, setModalSuccess] = useState<string | null>(null);

  const filtered = relatives.filter((r) => {
    if (branchFilter !== "all" && r.branch !== branchFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        r.householdName.toLowerCase().includes(q) ||
        r.contactName.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  async function handlePhotoSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);
    setModalSuccess(null);
    try {
      const res = await fetch("/api/relatives/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, avatarUrl }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setModalError(data.error || "Could not update photo.");
        return;
      }
      setModalSuccess(
        `Saved photo for ${data.relative.householdName}. Refreshing directory…`
      );
      router.refresh();
      setTimeout(() => {
        setModalOpen(false);
        setModalSuccess(null);
      }, 1100);
    } catch (err: unknown) {
      setModalError(
        err instanceof Error ? err.message : "Network error while saving photo."
      );
    } finally {
      setSubmitting(false);
    }
  }

  // Unique palette keys represented by dynamic 1st Gen branches
  const activeBranches = useMemo(() => {
    const seen = new Set<string>();
    const list: {
      key: BranchSlug;
      name: string;
      headCouple: string;
      roman: string;
    }[] = [];
    for (const db of dynamicBranches) {
      if (!seen.has(db.paletteSlug)) {
        seen.add(db.paletteSlug);
        list.push({
          key: db.paletteSlug,
          name: db.displayName,
          headCouple: db.headCouple,
          roman: db.romanLabel,
        });
      }
    }
    return list;
  }, [dynamicBranches]);

  const branchesToRender =
    branchFilter === "all"
      ? activeBranches
      : activeBranches.filter((b) => b.key === branchFilter);

  const matchedKeys = new Set(activeBranches.map((b) => b.key));
  const ungroupedHouseholds = filtered.filter(
    (r) => !matchedKeys.has(r.branch)
  );

  return (
    <div>
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-3xl border border-parchment-200 bg-white p-5 sm:p-6 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBranchFilter("all")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              branchFilter === "all"
                ? "bg-ink-900 text-white"
                : "border border-parchment-300 bg-parchment-50 text-ink-700 hover:bg-parchment-100"
            }`}
          >
            All households ({relatives.length})
          </button>
          {activeBranches.map((b) => {
            const count = relatives.filter((r) => r.branch === b.key).length;
            const pal = BRANCH_PALETTES[b.key];
            const active = branchFilter === b.key;
            return (
              <button
                key={b.key}
                type="button"
                onClick={() => setBranchFilter(active ? "all" : b.key)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? `${pal.badgeBg} ${pal.badgeText} ${pal.border}`
                    : "border-parchment-300 bg-white text-ink-700 hover:bg-parchment-100"
                }`}
              >
                {b.roman} · {b.name} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search household or city…"
              className="w-48 rounded-full border border-parchment-300 bg-parchment-50 pl-8 pr-3 py-1.5 text-xs text-ink-900 placeholder:text-ink-400 focus:border-gold-500 focus:bg-white focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setModalError(null);
              setModalSuccess(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-gold-500/60 bg-gold-50 px-3.5 py-1.5 text-xs font-semibold text-gold-700 shadow-sm hover:bg-gold-100 transition"
          >
            <Camera className="h-3.5 w-3.5" />
            Add / update your photo
          </button>

          <Link
            href={href("/register")}
            className="inline-flex items-center gap-1.5 rounded-full bg-forest-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-forest-800 transition"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Register household
          </Link>
        </div>
      </div>

      {/* Grouped Directory Cards */}
      <div className="mt-10 space-y-12">
        {activeBranches.length === 0 && ungroupedHouseholds.length === 0 && (
          <div className="rounded-3xl border border-dashed border-parchment-300 bg-white/70 p-8 text-center">
            <p className="font-serif text-lg font-bold text-ink-900">
              No households registered yet
            </p>
            <p className="mt-1 text-xs text-ink-600 max-w-md mx-auto">
              1st Generation branches are derived automatically as children of the Progenitors are added to the Family Tree.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Link
                href={href("/register")}
                className="inline-flex items-center gap-1.5 rounded-full bg-forest-700 px-4 py-2 text-xs font-semibold text-white hover:bg-forest-800 transition"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Register First Household
              </Link>
              <Link
                href={href("/tree")}
                className="inline-flex items-center gap-1.5 rounded-full border border-parchment-300 bg-white px-4 py-2 text-xs font-semibold text-ink-800 hover:bg-parchment-100 transition"
              >
                Open Family Tree
              </Link>
            </div>
          </div>
        )}

        {branchesToRender.map((b) => {
          const group = filtered.filter((r) => r.branch === b.key);
          const pal = BRANCH_PALETTES[b.key];

          return (
            <section key={b.key}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-3 mb-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-semibold ${pal.badgeBg} ${pal.badgeText}`}
                  >
                    {b.roman} · {b.name}
                  </span>
                  <span className="text-sm font-medium text-ink-800">
                    {b.headCouple}
                  </span>
                </div>
              </div>

              {group.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-parchment-300 bg-white/60 p-6 text-center text-xs text-ink-500">
                  No households matching your filter in {b.name} yet.{" "}
                  <Link
                    href={href(`/register?branch=${b.key}`)}
                    className="font-semibold text-forest-700 underline"
                  >
                    Be the first to register
                  </Link>
                  .
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.map((rel) => (
                    <div
                      key={rel.id}
                      className="flex flex-col justify-between rounded-2xl border border-parchment-200 bg-white p-5 shadow-sm"
                    >
                      <div>
                        <div className="flex items-start gap-3.5">
                          <Avatar
                            name={rel.householdName}
                            photoUrl={rel.avatarUrl}
                            branch={rel.branch}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <h3 className="font-serif text-base font-bold text-ink-900 leading-snug">
                              {rel.householdName}
                            </h3>
                            <p className="mt-0.5 text-xs text-ink-600">
                              Contact: {rel.contactName}
                            </p>
                            {rel.city && (
                              <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-500">
                                <MapPin className="h-3 w-3 text-ink-400" />
                                {rel.city}
                              </p>
                            )}
                          </div>
                        </div>

                        {rel.message && (
                          <p className="mt-3.5 rounded-xl bg-parchment-50 px-3 py-2 font-serif italic text-xs text-ink-700">
                            “{rel.message}”
                          </p>
                        )}
                      </div>

                      <div className="mt-4 pt-3 border-t border-parchment-100 flex items-center justify-between text-[11px] text-ink-500">
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3 text-ink-400" />
                          Party of {rel.partySize}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            rel.attendance === "attending"
                              ? "bg-emerald-50 text-emerald-800"
                              : rel.attendance === "maybe"
                              ? "bg-amber-50 text-amber-800"
                              : "bg-parchment-100 text-ink-600"
                          }`}
                        >
                          {rel.attendance === "attending"
                            ? "Hoping to attend"
                            : rel.attendance === "maybe"
                            ? "Tentative"
                            : "From afar"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {branchFilter === "all" && ungroupedHouseholds.length > 0 && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-200 pb-3 mb-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-semibold text-amber-900">
                  Awaiting 1st Gen Lineage Connection
                </span>
                <span className="text-xs text-ink-500">
                  Not linked to a 1st Gen branch yet
                </span>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {ungroupedHouseholds.map((rel) => (
                <div
                  key={rel.id}
                  className="flex flex-col justify-between rounded-2xl border border-parchment-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start gap-3.5">
                    <Avatar
                      name={rel.householdName}
                      photoUrl={rel.avatarUrl}
                      branch={rel.branch}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <h3 className="font-serif text-base font-bold text-ink-900 leading-snug">
                        {rel.householdName}
                      </h3>
                      <p className="mt-0.5 text-xs text-ink-600">
                        Contact: {rel.contactName}
                      </p>
                      {rel.city && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs text-ink-500">
                          <MapPin className="h-3 w-3 text-ink-400" />
                          {rel.city}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Self-Service Photo Modal (Section 8 of Option A Guide) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-parchment-200 bg-white p-6 sm:p-7 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
                  Self-Service Directory Photo
                </span>
                <h2 className="mt-1 font-serif text-2xl font-bold text-ink-900">
                  Add or update your household photo
                </h2>
                <p className="mt-1 text-xs text-ink-600">
                  Enter the exact email address used to register your {surname}{" "}
                  household. Leave the photo blank and save if you want to return
                  to branch initials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-full p-1.5 text-ink-400 hover:bg-parchment-100 hover:text-ink-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePhotoSave} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Registered household email address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. tunde.amara@adebayofamily.example"
                  className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm text-ink-900 placeholder:text-ink-400 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
                />
              </div>

              <PhotoPicker
                label="Household photo or avatar"
                value={avatarUrl}
                onChange={setAvatarUrl}
                mode="avatar"
                fallbackName={surname}
                branch="daniel"
              />

              {modalError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                  {modalError}
                </div>
              )}

              {modalSuccess && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  {modalSuccess}
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-parchment-300 px-4 py-2 text-xs font-semibold text-ink-700 hover:bg-parchment-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-forest-700 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-800 disabled:opacity-60"
                >
                  {submitting ? "Saving…" : "Save photo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
