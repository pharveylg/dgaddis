"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ClanLink, ClanStub, CLAN_LINK_KIND_LABEL } from "@/lib/family";

/**
 * ── the publish switch ──────────────────────────────────────────────────────
 *
 * Everything here is owner-facing. Two things are deliberate:
 *
 *   · publishing is OFF until someone turns it on, and turning it off is one
 *     click with no confirmation dialog — a privacy switch should never argue;
 *   · the preview is built from the SAME fields the public stub is built from,
 *     so "what others will see" is not a mock-up of the real thing, it is the
 *     real thing.
 */

interface Props {
  clanSlug: string;
  initialPublished: boolean;
  initialDisplayName: string;
  initialPlace: string;
  surname: string;
  memberCount: number;
  establishedYear: number;
  accent: string;
  initial: string;
  /** the owner's own founders, previewed as they will appear on the map */
  progenitors?: ClanStub["progenitors"];
  pendingLinks: Array<{ link: ClanLink; otherName: string }>;
  confirmedLinks: Array<{ link: ClanLink; otherName: string }>;
  otherClanNames: Record<string, string>;
}

const INK = "#3b3733";
const INK_DIM = "#8a8378";

export function ClanMapPublishPanel(props: Props) {
  const [published, setPublished] = useState(props.initialPublished);
  const [displayName, setDisplayName] = useState(props.initialDisplayName);
  const [place, setPlace] = useState(props.initialPlace);
  const [busy, setBusy] = useState<"save" | string | null>(null);
  const [note, setNote] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pending, setPending] = useState(props.pendingLinks);
  const [confirmed, setConfirmed] = useState(props.confirmedLinks);
  const [recentClan, setRecentClan] = useState<{ slug: string; name: string } | null>(null);

  useEffect(() => {
    if (props.clanSlug !== "default") return;
    try {
      const raw = localStorage.getItem("clanroots_recent_clans_v1");
      const parsed = raw ? (JSON.parse(raw) as Array<{ slug: string; name: string }>) : [];
      const first = parsed.find((c) => c.slug && c.slug !== "default");
      if (first) setRecentClan(first);
    } catch {
      // ignore
    }
  }, [props.clanSlug]);

  const stub: ClanStub = useMemo(
    () => ({
      slug: props.clanSlug,
      displayName: displayName.trim() || "Your clan's public name",
      surname: props.surname,
      place: place.trim(),
      establishedYear: props.establishedYear,
      memberCount: props.memberCount,
      accent: props.accent,
      emblem: "seal",
      initial: (displayName.trim().replace(/^the\s+/i, "")[0] || props.initial).toUpperCase(),
      publishedAt: "",
      // The live preview below is the owner's own clan, so their own founders
      // are theirs to see before publishing — this is the whole point of the
      // preview: it shows exactly what becomes public.
      progenitors: props.progenitors || [],
    }),
    [displayName, place, props]
  );

  const save = async (nextPublished: boolean) => {
    setBusy("save");
    setNote(null);
    try {
      const res = await fetch("/api/clan-map/publication", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          published: nextPublished,
          displayName: displayName.trim(),
          place: place.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setNote({ kind: "err", text: data.error || "Could not save." });
        return;
      }
      setPublished(nextPublished);
      setNote({
        kind: "ok",
        text: nextPublished
          ? "Your clan is on the Clan Map."
          : "Your clan is off the Clan Map. Nothing of it is reachable now.",
      });
    } finally {
      setBusy(null);
    }
  };

  const answer = async (link: ClanLink, accept: boolean) => {
    setBusy(link.id);
    setNote(null);
    try {
      const res = await fetch("/api/clan-map/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: link.id, accept }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setNote({ kind: "err", text: data.error || "Could not answer." });
        return;
      }
      setPending((p) => p.filter((x) => x.link.id !== link.id));
      if (accept) {
        setConfirmed((c) => [
          ...c,
          { link: { ...link, status: "confirmed" }, otherName: "" },
        ]);
        setNote({ kind: "ok", text: "Confirmed. The line is on the map." });
      } else {
        setNote({ kind: "ok", text: "Declined. Nothing is drawn." });
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── the switch ───────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold" style={{ color: INK }}>
              Clan Map
            </h2>
            <p className="mt-1 max-w-xl text-[13px] leading-relaxed" style={{ color: INK_DIM }}>
              Publish this clan so other families can see it on the Clan Map, and
              so connections with them can be confirmed. Off by default — a clan
              that has never opened this stays invisible.
            </p>
            {props.clanSlug === "default" && (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <span>
                  You are on the ClanRoots home space, which has no clan to publish. Switch to your own clan to publish.
                </span>
                {recentClan && (
                  <Link
                    href={`/c/${recentClan.slug}/edit/clan-map`}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-900 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-800 transition"
                  >
                    Switch to {recentClan.name} →
                  </Link>
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => save(!published)}
            disabled={busy === "save" || props.clanSlug === "default"}
            aria-pressed={published}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
              published ? "bg-primary" : "bg-surface-variant"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                published ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-4">
          <label className="space-y-1">
            <dt className="text-[11px] font-bold uppercase tracking-wider" style={{ color: INK_DIM }}>
              Public name
            </dt>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={`The ${props.surname || "Family"} Clan`}
              className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm"
              style={{ color: INK }}
            />
          </label>
          <label className="space-y-1">
            <dt className="text-[11px] font-bold uppercase tracking-wider" style={{ color: INK_DIM }}>
              Place
            </dt>
            <input
              value={place}
              onChange={(e) => setPlace(e.target.value)}
              placeholder="Town, province"
              className="w-full rounded-lg border border-outline-variant bg-white px-3 py-2 text-sm"
              style={{ color: INK }}
            />
          </label>
        </dl>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => save(published)}
            disabled={busy === "save"}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary disabled:opacity-50"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[15px]">save</span>
            Save details
          </button>
          <span className="text-[11.5px]" style={{ color: INK_DIM }}>
            {published ? "Currently published." : "Currently private."}
          </span>
        </div>

        {note ? (
          <p
            className="mt-3 rounded-lg px-3 py-2 text-[12px] font-semibold"
            style={{
              color: note.kind === "ok" ? "#2a6b4f" : "#a33",
              background: note.kind === "ok" ? "#eaf5ef" : "#fdecec",
            }}
          >
            {note.text}
          </p>
        ) : null}
      </section>

      {/* ── the preview ──────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
        <h3 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: INK_DIM }}>
          What other clans will see
        </h3>
        <div className="mt-4 flex items-center justify-center rounded-xl py-8" style={{ background: "#f7f5f0" }}>
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <span
                className="absolute inset-0 -m-2.5 rounded-full opacity-10"
                style={{ background: stub.accent }}
              />
              <span
                className="relative flex h-16 w-16 items-center justify-center rounded-full border-[3px] bg-white text-2xl font-bold"
                style={{ borderColor: stub.accent, color: stub.accent }}
              >
                {stub.initial}
              </span>
            </div>
            <p className="mt-2 text-[13px] font-semibold" style={{ color: INK }}>
              {stub.displayName}
            </p>
            <p className="text-[10.5px]" style={{ color: INK_DIM }}>
              {[stub.place, `${stub.memberCount} members`].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        <p className="mt-3 text-[11.5px] leading-relaxed" style={{ color: INK_DIM }}>
          The public Clan Map shows this clan&apos;s name, place, headcount and
          founders (names and photos), plus every member&apos;s first name or
          nickname and how members connect. That includes living relatives and
          children. Surnames, birth and death years, notes, contact details and
          gallery photos are not shown.{" "}
          <a href="/how-it-works#privacy" className="font-semibold underline">
            Read the privacy details
          </a>
          .
        </p>
      </section>

      {/* ── link requests ────────────────────────────────────────────── */}
      <section className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-5">
        <h3 className="text-[11px] font-bold uppercase tracking-wider" style={{ color: INK_DIM }}>
          Connection requests
        </h3>

        {pending.length === 0 ? (
          <p className="mt-3 text-[12.5px]" style={{ color: INK_DIM }}>
            Nothing waiting on you. A connection is only drawn once both clans
            have accepted it.
          </p>
        ) : (
          <ul className="mt-3 space-y-3">
            {pending.map(({ link, otherName }) => (
              <li key={link.id} className="rounded-xl border border-outline-variant p-3.5">
                <p className="text-[13px] font-semibold" style={{ color: INK }}>
                  {otherName || props.otherClanNames[link.clanA === props.clanSlug ? link.clanB : link.clanA] || "Another clan"}
                </p>
                <p className="mt-0.5 text-[11.5px]" style={{ color: INK_DIM }}>
                  {CLAN_LINK_KIND_LABEL[link.kind]} ·{" "}
                  {link.evidence.map((e) => `${e.aFullName} / ${e.bFullName}`).join("; ")}
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => answer(link, true)}
                    disabled={busy === link.id}
                    className="rounded-full bg-primary px-3.5 py-1.5 text-[11.5px] font-bold text-on-primary disabled:opacity-50"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => answer(link, false)}
                    disabled={busy === link.id}
                    className="rounded-full border border-outline-variant px-3.5 py-1.5 text-[11.5px] font-bold disabled:opacity-50"
                    style={{ color: INK_DIM }}
                  >
                    Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {confirmed.length > 0 ? (
          <div className="mt-4 border-t border-outline-variant pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: INK_DIM }}>
              Shown on the map
            </p>
            <ul className="mt-1.5 space-y-1">
              {confirmed.map(({ link }) => (
                <li key={link.id} className="text-[12px]" style={{ color: INK }}>
                  {CLAN_LINK_KIND_LABEL[link.kind]} ·{" "}
                  {props.otherClanNames[link.clanA === props.clanSlug ? link.clanB : link.clanA] ||
                    "another clan"}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
