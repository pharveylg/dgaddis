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
  className?: string;
}

const SIZE_MAP = {
  sm: "w-9 h-9 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-14 h-14 text-base",
  xl: "w-20 h-20 text-xl",
};

export function Avatar({
  name,
  photoUrl,
  branch = "root",
  size = "md",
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
    <div
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-serif font-semibold ring-2 ring-white shadow-sm ${SIZE_MAP[size]} ${palette.avatarBg} ${palette.avatarText} ${className}`}
    >
      {showImage ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={name}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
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
    </div>
  );
}
