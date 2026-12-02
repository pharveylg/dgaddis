"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFamilyPasscode } from "@/components/PasscodeProvider";
import { useClanHref } from "@/lib/use-clan-href";

/**
 * ── what a locked clan sees ─────────────────────────────────────────────────
 *
 * The server decides whether a page is locked and renders this INSTEAD of the
 * page's contents. Nothing private is sent to the browser and then hidden with
 * CSS — by the time this component exists, the names were never in the HTML.
 *
 * That distinction is the whole point. The first version of /edit/clan-map
 * returned 200 with another family's pending requests and birth years in the
 * body; a modal over the top would have looked identical and leaked the same.
 */
export function ClanLockedNotice({
  title = "This screen is locked",
  reason = "Confirming and publishing clan details needs the family passcode.",
}: {
  title?: string;
  reason?: string;
}) {
  const href = useClanHref();
  const router = useRouter();
  const { enabled, unlocked, openModal } = useFamilyPasscode();

  // the session unlocked while this was on screen (another tab, say)
  React.useEffect(() => {
    if (enabled && unlocked) router.refresh();
  }, [enabled, unlocked, router]);

  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 text-center">
      <span aria-hidden="true" className="material-symbols-outlined text-[34px] text-secondary">
        lock
      </span>
      <h1 className="mt-3 font-headline-sm text-xl font-bold text-primary">
        {title}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-bark-muted">{reason}</p>
      <p className="mt-1 text-xs leading-relaxed text-bark-muted">
        Nothing from this clan&apos;s tree is shown here until it is unlocked.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => void openModal()}
          className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 font-label-md text-label-md text-on-primary shadow-xs hover:bg-primary-container transition"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]">key</span>
          Enter family passcode
        </button>
        <Link
          href={href("/clan-map")}
          className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 py-2 font-label-md text-label-md text-primary hover:bg-surface-container transition"
        >
          View the public map
        </Link>
      </div>
    </div>
  );
}
