"use client";

import React, { useState } from "react";
import type { ClanMapPayload } from "@/lib/family";
import type { PublishedMemberGraphPayload } from "@/lib/clan-map";
import { ClanMapGraph } from "./ClanMapGraph";
import { ClanMapObsidianGraph } from "./ClanMapObsidianGraph";

interface Props {
  payload: ClanMapPayload;
  memberGraph: PublishedMemberGraphPayload;
  homeSlug?: string;
}

export function ClanMapTabsClient({ payload, memberGraph, homeSlug }: Props) {
  const [view, setView] = useState<"obsidian" | "clans">("obsidian");

  if (payload.clans.length === 0) {
    return <ClanMapGraph payload={payload} homeSlug={homeSlug} />;
  }

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-full border border-outline-variant bg-surface-container-lowest p-1 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setView("obsidian")}
          className={`rounded-full px-3.5 py-1.5 transition ${
            view === "obsidian"
              ? "bg-primary text-on-primary shadow-xs"
              : "text-bark-muted hover:text-primary"
          }`}
        >
          Member Network ({memberGraph.nodes.length})
        </button>
        <button
          type="button"
          onClick={() => setView("clans")}
          className={`rounded-full px-3.5 py-1.5 transition ${
            view === "clans"
              ? "bg-primary text-on-primary shadow-xs"
              : "text-bark-muted hover:text-primary"
          }`}
        >
          Clan Overview ({payload.clans.length})
        </button>
      </div>

      {view === "obsidian" ? (
        <ClanMapObsidianGraph graph={memberGraph} homeSlug={homeSlug} />
      ) : (
        <ClanMapGraph payload={payload} homeSlug={homeSlug} />
      )}
    </div>
  );
}
