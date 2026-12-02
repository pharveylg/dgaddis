"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ClanExplodedGraph, GraphPerson } from "@/components/ClanExplodedGraph";
import { useFamilyPasscode } from "@/components/PasscodeProvider";
import { useClanHref } from "@/lib/use-clan-href";

interface ConnectionsLink {
  id: string;
  kind: "shared_member" | "intermarriage";
  status: "pending" | "confirmed" | "declined";
  proposedByYou: boolean;
  yourPerson: { id: string; fullName: string; born: string } | null;
  theirPerson: { id: string; fullName: string; born: string } | null;
}

interface ConnectionsCard {
  slug: string;
  published: boolean;
  displayName: string | null;
  place: string | null;
  memberCount: number | null;
  establishedYear: number | null;
  isYou: boolean;
  root: GraphPerson | null;
  people: GraphPerson[];
  truncated: boolean;
  links: ConnectionsLink[];
}

interface Payload {
  ok: boolean;
  yourClan: { slug: string; published: boolean; displayName: string | null };
  totals: { clans: number; published: number; unpublished: number };
  cards: ConnectionsCard[];
}

const KIND_LABEL: Record<string, string> = {
  shared_member: "Shared member",
  intermarriage: "Intermarriage",
};

const ACCENTS = ["#e09b28", "#7c5cd6", "#3fa165", "#d4568f", "#2a9d8f"];
const accentFor = (slug: string) => {
  let h = 0;
  for (let i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) >>> 0;
  return ACCENTS[h % ACCENTS.length];
};

/**
 * ── the anonymous seal, for a clan that has not published ───────────────────
 *
 * Answering "is this clan published?" with a name would defeat publication, so
 * an unpublished clan is drawn as a question mark. It is not a teaser and it
 * deliberately carries no initial, no accent and no headcount: everything that
 * could be guessed from it is something the family has not agreed to give.
 */
function UnpublishedSeal() {
  return (
    <span
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-dashed border-[#c9c2b4] bg-white text-[15px] font-bold text-[#a8a094]"
      aria-hidden="true"
    >
      ?
    </span>
  );
}

function PublishedSeal({ name, accent }: { name: string; accent: string }) {
  const initial = name.trim().replace(/^the\s+/i, "")[0]?.toUpperCase() || "?";
  return (
    <span
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[15px] font-bold"
      style={{ border: `2px solid ${accent}`, color: accent, background: "#fff" }}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}

function StatusPill({ link }: { link: ConnectionsLink }) {
  const tone =
    link.status === "confirmed"
      ? "bg-[#e8f3ec] text-[#2f6b45]"
      : link.status === "declined"
        ? "bg-surface-container text-bark-muted"
        : link.proposedByYou
          ? "bg-secondary-fixed text-on-secondary-fixed-variant"
          : "bg-[#fdf0e4] text-[#8a5a1e]";
  const label =
    link.status === "confirmed"
      ? "Confirmed"
      : link.status === "declined"
        ? "Declined"
        : link.proposedByYou
          ? "Waiting on them"
          : "Waiting on you";
  return (
    <span className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide ${tone}`}>
      {label}
    </span>
  );
}

export function ClanConnectionsClient({
  initial,
  passcodeRequired,
}: {
  initial: Payload | null;
  passcodeRequired: boolean;
}) {
  const href = useClanHref();
  const { openModal, unlocked } = useFamilyPasscode();
  const [data, setData] = useState<Payload | null>(initial);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/clan-map/connections", { cache: "no-store" });
      const json = (await res.json()) as Payload & { code?: string };
      if (json.ok) setData(json);
    } catch {
      /* leave what we have */
    } finally {
      setLoading(false);
    }
  }, []);

  // unlocking in the header should be enough to make this page work
  useEffect(() => {
    if (unlocked && !data) void load();
  }, [unlocked, data, load]);

  const connected = useMemo(
    () => (data?.cards ?? []).filter((c) => !c.isYou),
    [data]
  );
  const mine = useMemo(
    () => (data?.cards ?? []).find((c) => c.isYou) ?? null,
    [data]
  );

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
        <span aria-hidden="true" className="material-symbols-outlined text-[34px] text-secondary">lock</span>
        <h1 className="mt-3 text-xl font-bold text-primary">Connections are for the family</h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-bark-muted">
          {passcodeRequired
            ? "Enter the family passcode to see who inside this clan links it to other clans."
            : "This view needs the family passcode."}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => void openModal()}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:bg-primary-container transition"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[15px]">key</span>
            Enter family passcode
          </button>
          <Link
            href={href("/clan-map")}
            className="rounded-full border border-outline-variant bg-white px-3.5 py-2 text-xs font-bold text-primary hover:bg-surface-container transition"
          >
            View the public map
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5 px-4 py-6 sm:py-8">
      <header>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-primary">Connected Clans</h1>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-bark-muted">
              The clans this family is linked to, and the people doing the linking. Open a
              published clan to see where its connector sits in that family&apos;s tree.
            </p>
          </div>
          <Link
            href={href("/clan-map")}
            className="shrink-0 rounded-full border border-outline-variant px-3.5 py-2 text-xs font-bold text-primary hover:bg-surface-container transition"
          >
            View the map
          </Link>
        </div>

        {/* the count that belongs on the private tier, not the public map */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-bark-muted">
          <span className="rounded-full bg-surface-container px-2.5 py-1 font-semibold">
            {data.totals.clans} clan{data.totals.clans === 1 ? "" : "s"} in ClanRoots
          </span>
          <span className="rounded-full bg-[#e8f3ec] px-2.5 py-1 font-semibold text-[#2f6b45]">
            {data.totals.published} published
          </span>
          <UnpublishedSeal />
          <span className="rounded-full bg-surface-container px-2.5 py-1 font-semibold">
            {data.totals.unpublished} unpublished
          </span>
        </div>
      </header>

      {/* your own clan first: it is the anchor every connection starts from */}
      {mine && (
        <section className="rounded-2xl border border-secondary-container bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <PublishedSeal name={mine.displayName || "You"} accent={accentFor(mine.slug)} />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-primary">
                  {mine.displayName || "This clan"}
                  <span className="ml-1.5 text-[10px] font-bold uppercase tracking-wide text-bark-muted">
                    you
                  </span>
                </p>
                <p className="text-[11px] text-bark-muted">
                  {mine.published
                    ? "On the Clan Map"
                    : "Not on the Clan Map yet — only your family sees this"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!mine.published && (
                <Link
                  href={href("/edit/clan-map")}
                  className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-bold text-on-primary hover:bg-primary-container transition"
                >
                  Publish this clan
                </Link>
              )}
              {mine.people.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setExpanded((e) => ({ ...e, [mine.slug]: !e[mine.slug] }))
                  }
                  className="rounded-full border border-outline-variant px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-surface-container transition"
                >
                  {expanded[mine.slug] ? "Hide tree" : "Show tree"}
                </button>
              )}
            </div>
          </div>

          {expanded[mine.slug] && (
            <div className="mt-3">
              <ClanExplodedGraph
                clanSlug={mine.slug}
                clanName={mine.displayName || "This clan"}
                root={mine.root}
                people={mine.people}
                truncated={mine.truncated}
                accent={accentFor(mine.slug)}
              />
            </div>
          )}
        </section>
      )}

      {/* other clans — one card each, however many people connect them */}
      {connected.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-low px-4 py-12 text-center">
          <span aria-hidden="true" className="material-symbols-outlined text-[28px] text-bark-muted">
            diversity_2
          </span>
          <p className="mt-2 text-sm font-bold text-primary">No connected clans yet</p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-bark-muted">
            A connection appears when someone in this tree shares a name with a person in
            another clan, or marries into one. The other family has to confirm it before it
            reaches the map.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {connected.map((card) => {
            const accent = accentFor(card.slug);
            const isOpen = Boolean(expanded[card.slug]);
            const name = card.published
              ? card.displayName || "A published clan"
              : "Unpublished clan";
            return (
              <section
                key={card.slug}
                className={`rounded-2xl border bg-white p-4 ${
                  card.published ? "border-secondary-container" : "border-dashed border-[#d8d2c6]"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {card.published ? (
                      <PublishedSeal name={name} accent={accent} />
                    ) : (
                      <UnpublishedSeal />
                    )}
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-primary">
                        <span className="truncate">{name}</span>
                        {card.published ? (
                          <span className="rounded-full bg-[#e8f3ec] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[#2f6b45]">
                            Published
                          </span>
                        ) : (
                          <span className="rounded-full bg-surface-container px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-bark-muted">
                            Not on the map
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-bark-muted">
                        {card.published ? (
                          <>
                            {[
                              card.place,
                              card.memberCount !== null ? `${card.memberCount} members` : null,
                              card.establishedYear ? `est. ${card.establishedYear}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </>
                        ) : (
                          <>
                            Linked to this family, but its details are private. Ask them to
                            publish if you want to see the tree.
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {card.published && card.people.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((e) => ({ ...e, [card.slug]: !e[card.slug] }))
                      }
                      className="shrink-0 rounded-full border border-outline-variant px-3 py-1.5 text-[11px] font-bold text-primary hover:bg-surface-container transition"
                    >
                      {isOpen ? "Hide tree" : "Show tree"}
                    </button>
                  )}
                </div>

                {/* who, exactly */}
                <ul className="mt-3 space-y-1.5 border-t border-surface-variant/70 pt-2.5">
                  {card.links.map((l, i) => (
                    <li
                      key={`${l.id}-${i}`}
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px]"
                    >
                      <span className="font-bold text-on-surface">
                        {l.yourPerson?.fullName || "Someone in your clan"}
                      </span>
                      <span className="text-bark-muted">↔</span>
                      <span className="font-bold text-on-surface">
                        {l.theirPerson?.fullName || (
                          <span className="italic text-bark-muted">
                            someone in that clan
                          </span>
                        )}
                      </span>
                      <span className="rounded-full bg-secondary-fixed/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-on-secondary-fixed-variant">
                        {KIND_LABEL[l.kind] || l.kind}
                      </span>
                      <StatusPill link={l} />
                    </li>
                  ))}
                </ul>

                {isOpen && (
                  <div className="mt-3">
                    <ClanExplodedGraph
                      clanSlug={card.slug}
                      clanName={name}
                      root={card.root}
                      people={card.people}
                      truncated={card.truncated}
                      accent={accent}
                    />
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <p className="pb-4 text-center text-[10.5px] leading-relaxed text-bark-muted">
        Connections are confirmed by the other family before they appear on the public map.
        {loading ? " Refreshing…" : ""}
      </p>
    </div>
  );
}
