"use client";

import React, { useEffect, useState } from "react";
import {
  BRANCH_PALETTES,
  getInitials,
  getSampleImageLabel,
  PersonBranch,
} from "@/lib/family";

interface AvatarProps {
  name: string;
  photoUrl?: string;
  branch?: PersonBranch;
  size?: "sm" | "md" | "lg" | "xl";
  deceased?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-14 h-14 text-base",
  xl: "w-20 h-20 text-xl",
};

const RIBBON_BADGE_MAP = {
  sm: "h-4 w-4 -bottom-0.5 -right-0.5 p-[2px]",
  md: "h-4.5 w-4.5 -bottom-0.5 -right-0.5 p-[2px]",
  lg: "h-5 w-5 -bottom-0.5 -right-0.5 p-[2.5px]",
  xl: "h-6 w-6 bottom-0 right-0 p-[3px]",
};

export function MourningRibbonSvg({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Classic crossed mourning loop ribbon */}
      <path
        d="M7.2 21.2L14.9 9.6C16.1 7.8 15.8 5.1 14 3.8C13.3 3.3 12.6 3.1 12 3.1C11.4 3.1 10.7 3.3 10 3.8C8.2 5.1 7.9 7.8 9.1 9.6L16.8 21.2"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9.6 13.8L14.4 13.8"
        stroke="#D4AF37"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.85"
      />
    </svg>
  );
}

export function Avatar({
  name,
  photoUrl,
  branch = "root",
  size = "md",
  deceased = false,
  className = "",
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const palette = BRANCH_PALETTES[branch] || BRANCH_PALETTES.root;
  const initials = getInitials(name);
  const showImage = Boolean(photoUrl && photoUrl.trim() && !imgFailed);
  const sampleTag = showImage ? getSampleImageLabel(photoUrl) : null;

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-serif font-semibold shadow-sm ${
          SIZE_MAP[size]
        } ${
          deceased
            ? "ring-2 ring-[#241f1c]/80 bg-[#e9e3d8] text-[#2c2520]"
            : `ring-2 ring-white ${palette.avatarBg} ${palette.avatarText}`
        } ${className}`}
      >
        {showImage ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt={name}
              onError={() => setImgFailed(true)}
              className={`h-full w-full object-cover transition ${
                deceased ? "sepia-[.24] saturate-[.78] contrast-[1.03]" : ""
              }`}
            />
            {sampleTag && (
              <span
                title={`Demo image (${sampleTag})`}
                className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/75 py-[1px] text-center font-sans text-[7px] font-bold tracking-tight text-[#ffddae] leading-tight"
              >
                {sampleTag}
              </span>
            )}
          </>
        ) : (
          <span>{initials}</span>
        )}

        {/* Corner Mourning Sash across upper-right corner of portrait */}
        {deceased && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-3 top-1.5 w-10 rotate-45 bg-[#1b1817]/90 border-y border-[#D4AF37]/70 h-[5px] shadow-xs"
          />
        )}
      </div>

      {/* In Memoriam Black & Gold Ribbon Pin */}
      {deceased && (
        <span
          title="In Loving Memory"
          className={`pointer-events-none absolute z-10 inline-flex items-center justify-center rounded-full bg-[#1b1817] text-[#f7ebd2] ring-1 ring-[#D4AF37]/80 shadow-sm ${RIBBON_BADGE_MAP[size]}`}
        >
          <MourningRibbonSvg className="h-full w-full" />
        </span>
      )}
    </div>
  );
}
