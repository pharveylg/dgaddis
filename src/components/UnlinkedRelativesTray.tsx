"use client";

import React from "react";
import {
  formatPersonYears,
  getDisplayNickname,
  isPersonDeceased,
  TreePerson,
} from "@/lib/family";
import { Avatar, MourningRibbonSvg } from "./Avatar";

interface UnlinkedRelativesTrayProps {
  unlinkedPeople: TreePerson[];
  onInspectPerson: (personId: string) => void;
  onLinkPerson: (personId: string) => void;
  onAddNewPerson?: () => void;
}

export function UnlinkedRelativesTray({
  unlinkedPeople,
  onInspectPerson,
  onLinkPerson,
  onAddNewPerson,
}: UnlinkedRelativesTrayProps) {
  if (unlinkedPeople.length === 0) return null;

  return (
    <div className="rounded-2xl border-2 border-dashed border-secondary-container bg-parchment-canvas/90 p-4 sm:p-5 space-y-3.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-secondary-fixed text-on-secondary-fixed-variant">
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
              link_off
            </span>
          </span>
          <div>
            <h3 className="font-headline-sm text-sm sm:text-base font-bold text-primary leading-tight">
              Unlinked Relatives ({unlinkedPeople.length}) · Awaiting Connection
            </h3>
            <p className="text-xs text-bark-muted">
              These family members were added with Parents/Spouse left{" "}
              <em>Not linked</em>. Click <strong>Link Connections</strong> on
              anyone to connect their parents, spouse, or children so they move
              onto the main tree automatically.
            </p>
          </div>
        </div>

        {onAddNewPerson && (
          <button
            type="button"
            onClick={onAddNewPerson}
            className="rounded-full bg-surface-container-lowest border border-outline-variant px-3.5 py-1.5 text-xs font-bold text-primary hover:bg-surface-container transition"
          >
            + Add Another Relative
          </button>
        )}
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {unlinkedPeople.map((person) => {
          const years = formatPersonYears(person.born, person.died);
          const deceased = isPersonDeceased(person);
          return (
            <div
              key={person.id}
              className={`flex items-center justify-between gap-2.5 rounded-xl border p-3 shadow-xs ${
                deceased
                  ? "border-[#5a473a]/50 bg-gradient-to-r from-[#f7f2e8] to-[#efe7d8]"
                  : "border-branch-connector/80 bg-surface-container-lowest"
              }`}
            >
              <button
                type="button"
                onClick={() => onInspectPerson(person.id)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left hover:opacity-85"
              >
                <Avatar
                  name={person.fullName}
                  photoUrl={person.photoUrl}
                  branch={person.branch}
                  size="sm"
                  deceased={deceased}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate font-title-md text-xs font-bold text-primary">
                      {person.fullName}
                    </p>
                    {deceased && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#1b1817] px-1.5 py-0.2 text-[8px] font-bold text-[#ffddae] ring-1 ring-[#D4AF37]/60 shrink-0">
                        <MourningRibbonSvg className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-bark-muted">
                    “{getDisplayNickname(person)}” · {years.text}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onLinkPerson(person.id)}
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-1 text-[11px] font-bold text-on-secondary-fixed-variant hover:bg-secondary-container transition"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[13px]">
                  add_link
                </span>
                Link Connections
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
