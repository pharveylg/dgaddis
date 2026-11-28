import React from "react";

export default function GlobalLoading() {
  return (
    <div className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-[#00251c] text-white px-6 text-center select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/icons/logo-128.png?v=3"
        alt="ClanRoots"
        className="w-24 h-24 rounded-3xl shadow-2xl ring-2 ring-[#D4AF37]/50 animate-pulse"
      />
      <h1 className="mt-5 font-headline-md text-2xl font-bold tracking-tight text-[#ffddae]">
        ClanRoots
      </h1>
      <p className="mt-1 text-xs italic text-[#a9cfc0]">
        Connected by roots, united by history.
      </p>
      <div className="mt-6 inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 text-xs font-semibold tracking-wide text-white">
        <span className="h-2 w-2 rounded-full bg-[#D4AF37] animate-ping" />
        Loading family lineage…
      </div>
    </div>
  );
}
