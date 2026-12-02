import React from "react";
import Link from "next/link";
import { getSiteConfig } from "@/lib/db";
import { SiteChrome } from "@/components/SiteChrome";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "How ClanRoots works",
  description:
    "What a ClanRoots clan gives your family, how to set one up in five steps, and exactly what stays private.",
};

const FEATURES: Array<{ icon: string; title: string; text: string }> = [
  {
    icon: "account_tree",
    title: "A chart you can read",
    text: "Every branch of the family on one chart. Blood lines are red, marriages are a gold diamond, and tapping a person lights up their line back to the founders.",
  },
  {
    icon: "badge",
    title: "Profiles and a directory",
    text: "A card for every relative with a photo, nickname, years, and notes. Search the whole family by name.",
  },
  {
    icon: "photo_library",
    title: "A shared gallery",
    text: "Portraits, heirlooms, reunions and the old homestead, all in one album the whole family can add to.",
  },
  {
    icon: "event",
    title: "A reunion page",
    text: "Date, place, and RSVPs, kept where everyone already looks.",
  },
  {
    icon: "public",
    title: "Clan Map (optional)",
    text: "See how your clan connects to others when you both choose to share, and meet cousins you did not know you had.",
  },
  {
    icon: "install_mobile",
    title: "Works on a phone",
    text: "Add it to your home screen and use it like an app, with the same chart and the same search.",
  },
];

const STEPS: Array<{ title: string; text: string }> = [
  {
    title: "Start a clan",
    text: "Choose a name and a family passcode, then enter the founding couple, the earliest ancestors you know. Your clan gets its own link.",
  },
  {
    title: "Add your people",
    text: "Add relatives one at a time and link their parents and spouse. Search the list first, so nobody is added twice. If you do not know how someone connects, leave them unlinked and connect them later.",
  },
  {
    title: "Share it",
    text: "Send the clan link to relatives. The family passcode is what lets someone change things, so give it only to people you trust to edit.",
  },
  {
    title: "Grow it together",
    text: "Add photos, set up the reunion, and let relatives add themselves. Branches appear on their own as you link people to the founders.",
  },
  {
    title: "Come back anytime",
    text: "Use View my clan on the home page. It remembers clans you have opened on this device, or finds yours by owner email or clan code.",
  },
];

const PRIVACY: Array<{ lead: string; text: string }> = [
  {
    lead: "Private by default.",
    text: "A new clan is not listed anywhere. It lives at its own link, and only the family passcode can edit it.",
  },
  {
    lead: "Publishing is your choice.",
    text: "If you publish a clan to the public Clan Map, anyone can see its name, place, founding year, member count and founders (names and photos). They can also see every member's first name or nickname and how members connect to each other. That includes living relatives and children. Surnames, birth and death years, notes, contact details, social handles, and gallery photos are not shown. You can unpublish at any time.",
  },
  {
    lead: "Think before you publish.",
    text: "Only publish if you are comfortable with first names and family connections being public, and be especially careful if the tree includes children or living relatives who would not want to be listed.",
  },
  {
    lead: "Connections need both clans.",
    text: "Two clans are linked only when both confirm that a person is the same. Until then nothing joins them, and a shared person is shown once, with a badge for each clan.",
  },
  {
    lead: "Your passcode is protected.",
    text: "Passcodes are stored in a hashed form rather than as plain text, repeated wrong guesses are slowed down, and sessions are signed.",
  },
  {
    lead: "Your family's details are yours.",
    text: "Personal details you add, such as dates, notes and contact information, are for people with access to your clan. Add only what you are comfortable sharing with them.",
  },
];

export default async function HowItWorksPage() {
  const config = await getSiteConfig();

  return (
    <SiteChrome config={config}>
      <main className="mx-auto w-full max-w-3xl space-y-10 px-4 py-8 sm:py-12">
        <header className="space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-1 text-xs font-semibold text-primary">
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              eco
            </span>
            How ClanRoots works
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-primary sm:text-4xl">
            A private home for your family&apos;s story
          </h1>
          <p className="text-sm leading-relaxed text-bark-muted sm:text-base">
            ClanRoots gives your family one place for its lineage, photos and reunions. Here is what
            you get, how to set it up in about five steps, and exactly what stays private.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link
              href="/?action=create-clan"
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-xs transition hover:bg-primary-container"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                add_circle
              </span>
              Start a new clan
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-5 py-2.5 text-sm font-bold text-primary transition hover:bg-surface-container"
            >
              View my clan
            </Link>
          </div>
        </header>

        <section aria-labelledby="what-you-get" className="space-y-4">
          <h2 id="what-you-get" className="text-xl font-bold text-primary">
            What you get
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="flex gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-4"
              >
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    {f.icon}
                  </span>
                </span>
                <div>
                  <h3 className="text-sm font-bold text-primary">{f.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-bark-muted">{f.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="how-to" className="space-y-4">
          <h2 id="how-to" className="text-xl font-bold text-primary">
            How to do it
          </h2>
          <ol className="space-y-3">
            {STEPS.map((s, i) => (
              <li
                key={s.title}
                className="flex gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-4"
              >
                <span
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-on-primary"
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-primary">{s.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-bark-muted">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="privacy" className="space-y-4">
          <h2 id="privacy" className="text-xl font-bold text-primary">
            Privacy, plainly
          </h2>
          <ul className="space-y-2.5">
            {PRIVACY.map((p) => (
              <li
                key={p.lead}
                className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 text-xs leading-relaxed text-bark-muted"
              >
                <strong className="text-primary">{p.lead}</strong> {p.text}
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="example"
          className="space-y-3 rounded-2xl border border-secondary-container bg-secondary-fixed/30 p-5"
        >
          <h2 id="example" className="text-lg font-bold text-primary">
            Two cousins find a shared great-grandmother
          </h2>
          <p className="text-xs leading-relaxed text-bark-muted sm:text-sm">
            Maria keeps one clan and her cousin Paulo keeps another. Both publish to the Clan Map. Maria
            sees that a person in Paulo&apos;s tree has the same name and birth year as her
            great-grandmother and proposes a link. Paulo confirms. From then on she appears once on the
            Clan Map, linked to both clans, and each family can follow the connection to the other
            clan&apos;s public page.
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-6">
          <p className="text-sm font-semibold text-primary">Ready to start your clan?</p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/?action=create-clan"
              className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-xs transition hover:bg-primary-container"
            >
              Start a new clan
            </Link>
            <Link
              href="/clan-map"
              className="rounded-full border border-outline-variant px-5 py-2.5 text-sm font-bold text-primary transition hover:bg-surface-container"
            >
              Explore the Clan Map
            </Link>
          </div>
        </div>
      </main>
    </SiteChrome>
  );
}
