"use client";

import React, { useState } from "react";
import { MapPin, Mail } from "lucide-react";
import { BRANCH_PALETTES, BranchConfig } from "@/lib/family";
import { StickySaveBar } from "@/components/StickySaveBar";

export function EditBranchForm({ initial }: { initial: BranchConfig }) {
  const [branch, setBranch] = useState<BranchConfig>(initial);
  const palette = BRANCH_PALETTES[branch.slug];

  function updateField<K extends keyof BranchConfig>(
    key: K,
    val: BranchConfig[K]
  ) {
    setBranch((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSave() {
    const res = await fetch("/api/customise", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branches: {
          [branch.slug]: branch,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Failed to save branch details.");
    }
    setBranch(data.config.branches[branch.slug]);
  }

  return (
    <div className="pb-24 space-y-6">
      {/* Live Branch Card Preview */}
      <div className="rounded-3xl border border-parchment-200 bg-parchment-100/60 p-5 sm:p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-ink-500 mb-3">
          Live Card Preview (Preset Branch Colours)
        </p>
        <div
          className={`max-w-md rounded-2xl border p-5 shadow-sm ${palette.bg} ${palette.border}`}
        >
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${palette.badgeBg} ${palette.badgeText}`}
          >
            {branch.establishedLabel || branch.name}
          </span>
          <h3 className="mt-3 font-serif text-xl font-bold text-ink-900">
            {branch.name}
          </h3>
          <p className="mt-0.5 text-sm font-semibold text-forest-700">
            {branch.headCouple}
          </p>
          <p className="mt-0.5 text-xs text-ink-600">{branch.roleLine}</p>
          <p className="mt-3 text-xs leading-relaxed text-ink-800">
            {branch.story}
          </p>
          <div className="mt-4 pt-3 border-t border-parchment-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-700">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-ink-500" />
              {branch.homeCity}
            </span>
            <span className="inline-flex items-center gap-1">
              <Mail className="h-3.5 w-3.5 text-ink-500" />
              {branch.elderName}
            </span>
          </div>
        </div>
      </div>

      {/* Form Fields */}
      <div className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Branch name (leave blank to auto-derive from 1st Gen child)
            </label>
            <input
              type="text"
              value={branch.name === "Not yet linked" ? "" : branch.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="Auto-derived from 1st Gen child on tree (or Not yet linked)"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Head / couple name (leave blank to auto-derive from 1st Gen union)
            </label>
            <input
              type="text"
              value={
                branch.headCouple === "Not yet linked" ? "" : branch.headCouple
              }
              onChange={(e) => updateField("headCouple", e.target.value)}
              placeholder="Auto-derived from 1st Gen child & spouse"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Role / line
            </label>
            <input
              type="text"
              value={branch.roleLine}
              onChange={(e) => updateField("roleLine", e.target.value)}
              placeholder="e.g. First son · married 1986"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Home city / regions
            </label>
            <input
              type="text"
              value={branch.homeCity}
              onChange={(e) => updateField("homeCity", e.target.value)}
              placeholder="e.g. Lagos & London"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Established label
            </label>
            <input
              type="text"
              value={branch.establishedLabel}
              onChange={(e) => updateField("establishedLabel", e.target.value)}
              placeholder="e.g. Est. 1986"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div />

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Branch elder name
            </label>
            <input
              type="text"
              value={branch.elderName}
              onChange={(e) => updateField("elderName", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Branch elder email
            </label>
            <input
              type="email"
              value={branch.elderEmail}
              onChange={(e) => updateField("elderEmail", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Branch story / blurb
            </label>
            <textarea
              rows={3}
              value={branch.story}
              onChange={(e) => updateField("story", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>
        </div>
      </div>

      <StickySaveBar onSave={handleSave} backHref="/" />
    </div>
  );
}
