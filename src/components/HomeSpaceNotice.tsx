"use client";

import React from "react";
import Link from "next/link";
import { useFamilyPasscode } from "@/components/PasscodeProvider";
import { useClanHref } from "@/lib/use-clan-href";
import { requestCreateClan } from "@/lib/ui-events";

/**
 * ── the sample-data wall ────────────────────────────────────────────────────
 *
 * Shown wherever somebody tries to change the home space. It is not a lock
 * screen: there is no passcode that opens it, because the home space is
 * an example, not a tenant. So instead of asking for credentials it asks a
 * question the visitor can actually answer — make your own, or open one you
 * already have.
 */
export function HomeSpaceNotice({
  title = "Nothing to edit here",
  reason = "This is the ClanRoots home space, which has no family of its own. Create your own clan, or open one you already have, to make changes.",
}: {
  title?: string;
  reason?: string;
}) {
  const href = useClanHref();
  const { openModal } = useFamilyPasscode();

  return (
    <div className="mx-auto w-full max-w-md px-4 py-14 text-center">
      <span aria-hidden="true" className="material-symbols-outlined text-[34px] text-secondary">
        visibility
      </span>
      <h1 className="mt-3 font-headline-sm text-xl font-bold text-primary">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-bark-muted">{reason}</p>

      <div className="mt-6 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => requestCreateClan()}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]">add_circle</span>
          Create a new clan
        </button>
        <button
          type="button"
          onClick={() => void openModal()}
          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2.5 font-label-md text-label-md text-primary hover:bg-surface-container transition"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]">swap_horiz</span>
          Switch to a clan I already have
        </button>
        <Link
          href={href("/clan-map")}
          className="mt-1 text-[11.5px] font-semibold text-bark-muted hover:text-primary transition"
        >
          Or explore the Clan Map
        </Link>
      </div>
    </div>
  );
}
