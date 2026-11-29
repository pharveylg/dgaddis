"use client";

import React from "react";
import Link from "next/link";
import { useFamilyPasscode } from "@/components/PasscodeProvider";
import { useClanHref } from "@/lib/use-clan-href";

/**
 * ── the sample-data wall ────────────────────────────────────────────────────
 *
 * Shown wherever somebody tries to change the demo clan. It is not a lock
 * screen: there is no passcode that opens it, because the Dela Cruz family is
 * an example, not a tenant. So instead of asking for credentials it asks a
 * question the visitor can actually answer — make your own, or open one you
 * already have.
 */
export function DemoReadOnlyNotice({
  title = "This is sample data",
  reason = "The Dela Cruz family is here to show you what a ClanRoots site looks like. It cannot be edited — but your own clan can be.",
}: {
  title?: string;
  reason?: string;
}) {
  const href = useClanHref();
  const { openModal } = useFamilyPasscode();

  return (
    <div className="mx-auto w-full max-w-md px-4 py-14 text-center">
      <span className="material-symbols-outlined text-[34px] text-secondary">
        visibility
      </span>
      <h1 className="mt-3 font-headline-sm text-xl font-bold text-primary">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-bark-muted">{reason}</p>

      <div className="mt-6 flex flex-col gap-2">
        <Link
          href={href("/register")}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2.5 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition"
        >
          <span className="material-symbols-outlined text-[16px]">add_circle</span>
          Create a new clan
        </Link>
        <button
          type="button"
          onClick={() => void openModal()}
          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2.5 font-label-md text-label-md text-primary hover:bg-surface-container transition"
        >
          <span className="material-symbols-outlined text-[16px]">swap_horiz</span>
          Switch to a clan I already have
        </button>
        <Link
          href={href("/clan-map")}
          className="mt-1 text-[11.5px] font-semibold text-bark-muted hover:text-primary transition"
        >
          Or keep looking around the sample site
        </Link>
      </div>
    </div>
  );
}
