"use client";

import React, { useState } from "react";
import Link from "next/link";
import { FounderProfile, FoundersConfig } from "@/lib/family";
import { PhotoPicker } from "@/components/PhotoPicker";
import { StickySaveBar } from "@/components/StickySaveBar";
import { useClanHref } from "@/lib/use-clan-href";

export function EditFoundersForm({
  initial,
  marriageYear,
}: {
  initial: FoundersConfig;
  marriageYear: number;
}) {
  const href = useClanHref();
  const [founders, setFounders] = useState<FoundersConfig>(initial);

  function updateRole<K extends keyof FounderProfile>(
    role: "patriarch" | "matriarch",
    key: K,
    val: FounderProfile[K]
  ) {
    setFounders((prev) => ({
      ...prev,
      [role]: {
        ...prev[role],
        [key]: val,
      },
    }));
  }

  async function handleSave() {
    const res = await fetch("/api/customise", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ founders }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Failed to save founders.");
    }
    setFounders(data.config.founders);
  }

  return (
    <div className="pb-24 space-y-6">
      <div className="rounded-2xl border border-gold-200 bg-gold-50/70 px-5 py-3.5 text-xs text-ink-700 flex flex-wrap items-center justify-between gap-2">
        <span>
          Generation I currently displays <strong>Married {marriageYear}</strong>{" "}
          (from Family Identity). To record a death year such as{" "}
          <code>1910–1978</code>, edit the founder&apos;s card on{" "}
          <Link href={href("/edit/tree")} className="font-semibold underline">
            /edit/tree
          </Link>
          .
        </span>
        <Link
          href={href("/edit/family")}
          className="font-semibold text-forest-700 hover:underline"
        >
          Change marriage year or joint portrait →
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {(["patriarch", "matriarch"] as const).map((role) => {
          const item = founders[role];
          const heading = role === "patriarch" ? "Patriarch" : "Matriarch";

          return (
            <div
              key={role}
              className="space-y-4 rounded-3xl border border-parchment-200 bg-white p-6 shadow-sm"
            >
              <div className="border-b border-parchment-200 pb-3">
                <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
                  Generation I
                </span>
                <h2 className="font-serif text-2xl font-bold text-ink-900">
                  {heading}
                </h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Full name
                </label>
                <input
                  type="text"
                  value={item.fullName}
                  onChange={(e) => updateRole(role, "fullName", e.target.value)}
                  placeholder="e.g. Papa Josiah Adebayo"
                  className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-800 mb-1">
                    Short name
                  </label>
                  <input
                    type="text"
                    value={item.shortName}
                    onChange={(e) =>
                      updateRole(role, "shortName", e.target.value)
                    }
                    placeholder="e.g. Josiah"
                    className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink-800 mb-1">
                    Birth year (4 digits)
                  </label>
                  <input
                    type="text"
                    value={item.birthYear}
                    onChange={(e) =>
                      updateRole(role, "birthYear", e.target.value)
                    }
                    placeholder="1936"
                    className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Birthplace
                </label>
                <input
                  type="text"
                  value={item.birthplace}
                  onChange={(e) =>
                    updateRole(role, "birthplace", e.target.value)
                  }
                  placeholder="e.g. Abeokuta, Ogun State"
                  className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-800 mb-1">
                  Short biography
                </label>
                <textarea
                  rows={3}
                  value={item.biography}
                  onChange={(e) =>
                    updateRole(role, "biography", e.target.value)
                  }
                  className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
                />
              </div>

              <PhotoPicker
                label={`${heading} round avatar`}
                value={item.photoUrl}
                onChange={(val) => updateRole(role, "photoUrl", val)}
                mode="avatar"
                fallbackName={item.shortName || item.fullName}
                branch="root"
              />
            </div>
          );
        })}
      </div>

      <StickySaveBar onSave={handleSave} backHref="/" />
    </div>
  );
}
