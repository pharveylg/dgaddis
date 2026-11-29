import React from "react";
import Link from "next/link";
import { getSiteConfig, clanHrefForRequest } from "@/lib/db";
import { formatClanName, getSampleImageLabel } from "@/lib/family";
import { SiteChrome } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export default async function ReunionPage() {
  const config = await getSiteConfig();
  const { family, reunion } = config;
  const isConfirmed = reunion.status === "confirmed";
  const coverSample = getSampleImageLabel(reunion.coverPhoto);

  const editReunionHref = await clanHrefForRequest("/edit/reunion");
  return (
    <SiteChrome config={config}>
      {/* Reunion Hero */}
      <section className="relative overflow-hidden bg-primary text-on-primary">
        {reunion.coverPhoto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={reunion.coverPhoto}
            alt="Clan Reunion Venue"
            className="absolute inset-0 h-full w-full object-cover opacity-30"
          />
        )}
        <div className="relative z-10 mx-auto max-w-7xl px-margin lg:px-margin-desktop py-12 sm:py-16 lg:py-20">
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={editReunionHref}
              title="Click to edit reunion status"
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider ${
                isConfirmed
                  ? "bg-primary-fixed text-on-primary-fixed"
                  : "bg-secondary-fixed text-on-secondary-fixed-variant"
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {isConfirmed ? "check_circle" : "schedule"}
              </span>
              {isConfirmed
                ? "Details confirmed"
                : "Details to be announced (TBA)"}
              <span className="material-symbols-outlined text-[14px]">
                edit
              </span>
            </Link>

            {reunion.editionLabel && (
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-primary-fixed">
                {reunion.editionLabel}
              </span>
            )}
            {coverSample && (
              <span className="rounded-full bg-black/65 border border-bronze-burnished/60 px-2.5 py-0.5 text-[10px] font-bold text-[#ffddae]">
                cover: {coverSample}
              </span>
            )}
          </div>

          <h1 className="mt-4 font-headline-lg text-headline-lg sm:text-display-hero text-white tracking-tight">
            {formatClanName(family.surname)} Reunion
          </h1>

          {reunion.theme && (
            <p className="mt-1.5 font-headline-sm text-headline-sm italic text-secondary-fixed">
              “{reunion.theme}”
            </p>
          )}

          <Link
            href={editReunionHref}
            title="Click to edit announcement text"
            className="mt-4 block max-w-3xl font-body-lg text-body-lg text-primary-fixed/95 hover:text-white leading-relaxed"
          >
            {reunion.announcement}{" "}
            <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-white/15 px-2 py-0.5 text-xs font-semibold text-secondary-fixed">
              <span className="material-symbols-outlined text-[13px]">
                edit
              </span>
              Edit announcement
            </span>
          </Link>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href={await clanHrefForRequest("/register")}
              className="inline-flex items-center gap-2 rounded-full bg-secondary-fixed px-5 py-2.5 font-label-lg text-label-lg text-on-secondary-fixed shadow-md hover:bg-secondary-container transition"
            >
              <span className="material-symbols-outlined text-[18px]">
                person_add
              </span>
              Register your household
            </Link>
            <Link
              href={editReunionHref}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 font-label-lg text-label-lg text-white hover:bg-white/20 transition"
            >
              <span className="material-symbols-outlined text-[17px] text-secondary-fixed">
                edit
              </span>
              Edit reunion details
            </Link>
          </div>
        </div>
      </section>

      {/* Four Headline Answers */}
      <section className="mx-auto max-w-7xl w-full px-margin lg:px-margin-desktop pt-8 lg:pt-10">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-headline-md text-headline-md text-primary">
            Gathering At a Glance
          </h2>
          <Link
            href={editReunionHref}
            className="font-label-md text-label-md text-secondary hover:underline"
          >
            Tap any card to update →
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {reunion.headlines.map((card) => (
            <Link
              key={card.key}
              href={editReunionHref}
              title={`Click to edit ${card.label}`}
              className="group flex flex-col justify-between rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 shadow-sm hover:border-secondary hover:shadow-md transition"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                    {card.label}
                  </span>
                  <span className="material-symbols-outlined text-[15px] text-bark-muted group-hover:text-secondary">
                    edit
                  </span>
                </div>
                <p className="mt-1.5 font-headline-sm text-headline-sm text-primary">
                  {card.value}
                </p>
              </div>
              <p className="mt-2 font-body-sm text-body-sm text-bark-muted">
                {card.note}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Planned Activities + Venue & Coordinator */}
      <section className="mx-auto max-w-7xl w-full px-margin lg:px-margin-desktop pt-8">
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7 rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 sm:p-7 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-label-sm text-label-sm uppercase tracking-wider text-secondary">
                  Intended Weekend Shape
                </span>
                <h2 className="mt-0.5 font-headline-md text-headline-md text-primary">
                  What We Are Planning
                </h2>
              </div>
              <Link
                href={editReunionHref}
                className="inline-flex items-center gap-1 rounded-full bg-parchment-canvas border border-branch-connector px-3 py-1 font-label-md text-label-md text-primary hover:bg-secondary-fixed/50 transition"
              >
                <span className="material-symbols-outlined text-[14px] text-secondary">
                  edit
                </span>
                Edit list
              </Link>
            </div>

            <ol className="mt-4 space-y-3">
              {reunion.plannedActivities.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-xl bg-parchment-canvas p-3.5"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary font-label-md text-label-md text-on-primary">
                    {idx + 1}
                  </span>
                  <p className="font-body-md text-body-md text-on-surface">
                    {item}
                  </p>
                </li>
              ))}
            </ol>

            {reunion.registrationNote && (
              <div className="mt-5 rounded-xl border border-secondary-container bg-secondary-fixed/30 p-3.5 font-body-sm text-body-sm text-on-secondary-fixed">
                <strong className="font-bold text-on-secondary-fixed-variant">
                  Note:{" "}
                </strong>
                {reunion.registrationNote}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-headline-sm text-primary">
                  Dates &amp; Heritage Venue
                </h3>
                <Link
                  href={editReunionHref}
                  className="font-label-md text-label-md text-secondary hover:underline"
                >
                  Edit
                </Link>
              </div>
              <div className="mt-3 space-y-3 font-body-sm text-body-sm">
                <div>
                  <span className="block font-label-sm text-label-sm uppercase text-bark-muted">
                    Dates
                  </span>
                  <span className="font-semibold text-on-surface">
                    {reunion.dates}
                  </span>
                </div>
                <div>
                  <span className="block font-label-sm text-label-sm uppercase text-bark-muted">
                    Venue &amp; Region
                  </span>
                  <span className="font-semibold text-on-surface">
                    {reunion.venueName} · {reunion.venueCity}
                  </span>
                  <span className="block text-bark-muted mt-0.5">
                    {reunion.streetAddress}
                  </span>
                </div>
              </div>
              {reunion.hostLabel && (
                <p className="mt-3 pt-2.5 border-t border-surface-container text-xs text-bark-muted">
                  {reunion.hostLabel}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-surface-variant bg-surface-container-lowest p-5 sm:p-6 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="font-headline-sm text-headline-sm text-primary">
                  Clan Reunion Coordinator
                </h3>
                <Link
                  href={editReunionHref}
                  className="inline-flex items-center gap-1 font-label-md text-label-md text-secondary hover:underline"
                >
                  <span className="material-symbols-outlined text-[14px]">
                    edit
                  </span>
                  Edit
                </Link>
              </div>
              <div className="mt-2">
                <Link
                  href={editReunionHref}
                  className="font-title-md text-title-md text-primary font-bold underline decoration-bronze-burnished decoration-dotted underline-offset-4"
                >
                  {reunion.coordinatorName}
                </Link>
                <p className="text-xs text-bark-muted">
                  {reunion.coordinatorRole}
                </p>
              </div>
              <div className="mt-3 space-y-1.5 text-xs text-on-surface-variant">
                <p>
                  Email:{" "}
                  <a
                    href={`mailto:${reunion.coordinatorEmail}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {reunion.coordinatorEmail}
                  </a>
                </p>
                {reunion.coordinatorPhone && (
                  <p>Phone / Viber: {reunion.coordinatorPhone}</p>
                )}
                {reunion.reunionEmail && (
                  <p className="pt-1.5 border-t border-surface-container text-bark-muted">
                    Reunion Desk:{" "}
                    <a
                      href={`mailto:${reunion.reunionEmail}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {reunion.reunionEmail}
                    </a>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </SiteChrome>
  );
}
