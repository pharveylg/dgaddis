"use client";

import React from "react";
import Link from "next/link";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[70vh] w-full flex-col items-center justify-center px-4 py-16 text-center">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700">
        <span aria-hidden="true" className="material-symbols-outlined text-[24px]">error</span>
      </span>
      <h2 className="mt-4 text-xl font-bold text-primary">
        Something went wrong
      </h2>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-bark-muted">
        {error?.message || "We ran into an unexpected issue loading this page."}
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary hover:opacity-90 transition"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-xs font-bold text-primary hover:bg-surface-container transition"
        >
          Go to Home
        </Link>
      </div>
    </div>
  );
}
