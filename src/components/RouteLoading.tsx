import React from "react";

/**
 * The one loading look, shared by the route `loading.tsx` files and the
 * click-triggered overlay, so a heavy page never flashes a different spinner
 * depending on how you got there.
 */
export function RouteLoading({
  title = "Loading clan space…",
  subtitle = "Fetching lineage, branches, and connections",
  fullScreen = false,
}: {
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={
        fullScreen
          ? "fixed inset-0 z-[200] flex flex-col items-center justify-center bg-background px-4 text-center"
          : "flex min-h-[70vh] w-full flex-col items-center justify-center px-4 py-16 text-center"
      }
    >
      <div className="relative flex h-14 w-14 items-center justify-center">
        <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
        <span className="relative flex h-12 w-12 items-center justify-center rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
        <span aria-hidden="true" className="material-symbols-outlined absolute text-[20px] text-primary">
          eco
        </span>
      </div>
      <p className="mt-5 text-sm font-bold tracking-tight text-primary">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-bark-muted">{subtitle}</p>
    </div>
  );
}
