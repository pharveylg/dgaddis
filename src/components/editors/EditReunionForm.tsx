"use client";

import React, { useState } from "react";
import {
  DEFAULT_SITE_CONFIG,
  ReunionConfig,
  ReunionHeadlineCard,
} from "@/lib/family";
import { PhotoPicker } from "@/components/PhotoPicker";
import { StickySaveBar } from "@/components/StickySaveBar";

export function EditReunionForm({ initial }: { initial: ReunionConfig }) {
  const [reunion, setReunion] = useState<ReunionConfig>(initial);

  function updateField<K extends keyof ReunionConfig>(
    key: K,
    val: ReunionConfig[K]
  ) {
    setReunion((prev) => ({ ...prev, [key]: val }));
  }

  function updateHeadline(
    idx: number,
    patch: Partial<ReunionHeadlineCard>
  ) {
    setReunion((prev) => ({
      ...prev,
      headlines: prev.headlines.map((card, i) =>
        i === idx ? { ...card, ...patch } : card
      ),
    }));
  }

  function updatePlannedItem(idx: number, text: string) {
    setReunion((prev) => ({
      ...prev,
      plannedActivities: prev.plannedActivities.map((item, i) =>
        i === idx ? text : item
      ),
    }));
  }

  async function handleSave() {
    const res = await fetch("/api/customise", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reunion }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || "Failed to save reunion details.");
    }
    setReunion(data.config.reunion);
  }

  return (
    <div className="pb-24 space-y-8">
      {/* 7.1 Announcement Panel */}
      <section className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="border-b border-parchment-200 pb-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
            Section 1 · Status &amp; Announcement
          </span>
          <h2 className="font-serif text-2xl font-bold text-ink-900">
            Announcement Panel
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Status
            </label>
            <select
              value={reunion.status}
              onChange={(e) =>
                updateField(
                  "status",
                  e.target.value as "tba" | "confirmed"
                )
              }
              className="w-full rounded-xl border border-parchment-300 bg-white px-3.5 py-2.5 text-sm font-medium focus:border-gold-500 focus:outline-none"
            >
              <option value="tba">Details to be announced (TBA)</option>
              <option value="confirmed">Details confirmed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Edition / label
            </label>
            <input
              type="text"
              value={reunion.editionLabel}
              onChange={(e) => updateField("editionLabel", e.target.value)}
              placeholder="e.g. next or 2027"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Theme (optional phrase)
            </label>
            <input
              type="text"
              value={reunion.theme}
              onChange={(e) => updateField("theme", e.target.value)}
              placeholder="e.g. Rooted in Love, Branching Forward"
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Announcement line
            </label>
            <textarea
              rows={3}
              value={reunion.announcement}
              onChange={(e) => updateField("announcement", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* 7.2 Four Headline Answers */}
      <section className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="border-b border-parchment-200 pb-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
            Section 2 · Headline Cards
          </span>
          <h2 className="font-serif text-2xl font-bold text-ink-900">
            The Four Headline Answers (When · Where · Programme · Cost)
          </h2>
          <p className="text-xs text-ink-500">
            Shown on both the home page reunion strip and the main{" "}
            <code>/reunion</code> page.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {reunion.headlines.map((card, idx) => (
            <div
              key={card.key}
              className="rounded-2xl border border-parchment-200 bg-parchment-50/50 p-4 space-y-3"
            >
              <div>
                <label className="block text-[11px] font-semibold uppercase text-ink-500 mb-1">
                  Card Label
                </label>
                <input
                  type="text"
                  value={card.label}
                  onChange={(e) =>
                    updateHeadline(idx, { label: e.target.value })
                  }
                  className="w-full rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs font-semibold focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-ink-500 mb-1">
                  Headline Value
                </label>
                <input
                  type="text"
                  value={card.value}
                  onChange={(e) =>
                    updateHeadline(idx, { value: e.target.value })
                  }
                  placeholder="e.g. To be announced"
                  className="w-full rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-sm font-medium focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase text-ink-500 mb-1">
                  Supporting Note
                </label>
                <input
                  type="text"
                  value={card.note}
                  onChange={(e) =>
                    updateHeadline(idx, { note: e.target.value })
                  }
                  className="w-full rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs focus:border-gold-500 focus:outline-none"
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 7.3 What we are planning */}
      <section className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm space-y-4">
        <div className="border-b border-parchment-200 pb-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
            Section 3 · Intended Activities
          </span>
          <h2 className="font-serif text-2xl font-bold text-ink-900">
            What We Are Planning
          </h2>
          <p className="text-xs text-ink-500">
            Numbered list of intended weekend activities (fixed to the built-in
            rows per Option A).
          </p>
        </div>

        <div className="space-y-3">
          {reunion.plannedActivities.map((item, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-parchment-200 font-serif text-xs font-bold text-ink-800">
                {idx + 1}
              </span>
              <input
                type="text"
                value={item}
                onChange={(e) => updatePlannedItem(idx, e.target.value)}
                className="w-full rounded-xl border border-parchment-300 px-3.5 py-2 text-sm focus:border-gold-500 focus:outline-none"
              />
            </div>
          ))}
        </div>
      </section>

      {/* 7.4 Venue, Contact and Photo */}
      <section className="rounded-3xl border border-parchment-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
        <div className="border-b border-parchment-200 pb-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-gold-700">
            Section 4 · Logistics &amp; Cover
          </span>
          <h2 className="font-serif text-2xl font-bold text-ink-900">
            Venue, Coordinator &amp; Cover Photo
          </h2>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Dates
            </label>
            <input
              type="text"
              value={reunion.dates}
              onChange={(e) => updateField("dates", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Host label
            </label>
            <input
              type="text"
              value={reunion.hostLabel}
              onChange={(e) => updateField("hostLabel", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Venue name
            </label>
            <input
              type="text"
              value={reunion.venueName}
              onChange={(e) => updateField("venueName", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Venue city / region
            </label>
            <input
              type="text"
              value={reunion.venueCity}
              onChange={(e) => updateField("venueCity", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Street address
            </label>
            <input
              type="text"
              value={reunion.streetAddress}
              onChange={(e) => updateField("streetAddress", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Registration note
            </label>
            <textarea
              rows={2}
              value={reunion.registrationNote}
              onChange={(e) => updateField("registrationNote", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Coordinator name
            </label>
            <input
              type="text"
              value={reunion.coordinatorName}
              onChange={(e) => updateField("coordinatorName", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Coordinator role
            </label>
            <input
              type="text"
              value={reunion.coordinatorRole}
              onChange={(e) => updateField("coordinatorRole", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Coordinator email
            </label>
            <input
              type="email"
              value={reunion.coordinatorEmail}
              onChange={(e) => updateField("coordinatorEmail", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              Coordinator phone
            </label>
            <input
              type="text"
              value={reunion.coordinatorPhone}
              onChange={(e) => updateField("coordinatorPhone", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-ink-800 mb-1">
              General reunion email
            </label>
            <input
              type="email"
              value={reunion.reunionEmail}
              onChange={(e) => updateField("reunionEmail", e.target.value)}
              className="w-full rounded-xl border border-parchment-300 px-3.5 py-2.5 text-sm focus:border-gold-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="pt-2">
          <PhotoPicker
            label="Reunion cover photo"
            value={
              reunion.coverPhoto === DEFAULT_SITE_CONFIG.reunion.coverPhoto
                ? ""
                : reunion.coverPhoto
            }
            defaultPreviewUrl={DEFAULT_SITE_CONFIG.reunion.coverPhoto}
            onChange={(val) =>
              updateField(
                "coverPhoto",
                val || DEFAULT_SITE_CONFIG.reunion.coverPhoto
              )
            }
            mode="banner"
            helperText="Used behind the reunion hero and home page reunion strip. Click Remove to restore /images/reunion-lodge.jpg."
          />
        </div>
      </section>

      <StickySaveBar onSave={handleSave} backHref="/reunion" />
    </div>
  );
}
