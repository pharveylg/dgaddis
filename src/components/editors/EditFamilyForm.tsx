"use client";

import React, { useState } from "react";
import { DEFAULT_SITE_CONFIG, FamilyIdentity } from "@/lib/family";
import { PhotoPicker } from "@/components/PhotoPicker";
import { StickySaveBar } from "@/components/StickySaveBar";

export function EditFamilyForm({ initial }: { initial: FamilyIdentity }) {
  const [form, setForm] = useState<FamilyIdentity>(initial);

  function updateField<K extends keyof FamilyIdentity>(
    key: K,
    val: FamilyIdentity[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  async function handleSave() {
    const res = await fetch("/api/customise", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ family: form }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Failed to save family identity.");
    }
    setForm(data.config.family);
  }

  return (
    <div className="pb-24">
      <div className="space-y-6 rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm">
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Site title
            </label>
            <input
              type="text"
              value={form.siteTitle}
              onChange={(e) => updateField("siteTitle", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
            <p className="mt-1 text-[11px] text-ink-500">
              Appears in header, footer, page titles and registration copy.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Surname
            </label>
            <input
              type="text"
              value={form.surname}
              onChange={(e) => updateField("surname", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
            <p className="mt-1 text-[11px] text-ink-500">
              Used in hero eyebrow, tree heading and directory titles.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Origin / hometown
            </label>
            <input
              type="text"
              value={form.origin}
              onChange={(e) => updateField("origin", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Established year (integer)
            </label>
            <input
              type="number"
              step={1}
              value={form.establishedYear}
              onChange={(e) =>
                updateField("establishedYear", parseInt(e.target.value || "0", 10))
              }
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Founders&apos; marriage year (integer)
            </label>
            <input
              type="number"
              step={1}
              value={form.foundersMarriageYear}
              onChange={(e) =>
                updateField(
                  "foundersMarriageYear",
                  parseInt(e.target.value || "0", 10)
                )
              }
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Generations shown (integer)
            </label>
            <input
              type="number"
              step={1}
              value={form.generationsCount}
              onChange={(e) =>
                updateField("generationsCount", parseInt(e.target.value || "1", 10))
              }
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink-800 mb-1">
                Grandchildren
              </label>
              <input
                type="number"
                step={1}
                value={form.grandchildrenCount}
                onChange={(e) =>
                  updateField(
                    "grandchildrenCount",
                    parseInt(e.target.value || "0", 10)
                  )
                }
                className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-800 mb-1">
                Great-grandchildren
              </label>
              <input
                type="number"
                step={1}
                value={form.greatGrandchildrenCount}
                onChange={(e) =>
                  updateField(
                    "greatGrandchildrenCount",
                    parseInt(e.target.value || "0", 10)
                  )
                }
                className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Family motto
            </label>
            <textarea
              rows={2}
              value={form.motto}
              onChange={(e) => updateField("motto", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Hero Portrait */}
        <div className="pt-2">
          <PhotoPicker
            label="Hero portrait (large arched image on home page)"
            value={
              form.heroPortrait === DEFAULT_SITE_CONFIG.family.heroPortrait
                ? ""
                : form.heroPortrait
            }
            defaultPreviewUrl={DEFAULT_SITE_CONFIG.family.heroPortrait}
            onChange={(val) =>
              updateField(
                "heroPortrait",
                val || DEFAULT_SITE_CONFIG.family.heroPortrait
              )
            }
            mode="banner"
            helperText="Upload a portrait from your device, paste an https:// URL, or click Remove to restore /images/patriarch-matriarch.jpg."
          />
        </div>
      </div>

      <StickySaveBar onSave={handleSave} backHref="/" />
    </div>
  );
}
