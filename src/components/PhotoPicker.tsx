"use client";

import React, { useRef, useState } from "react";
import { Camera, Link2, Trash2, Upload } from "lucide-react";
import { Avatar } from "./Avatar";
import { PersonBranch } from "@/lib/family";

export async function resizeImageFile(
  file: File,
  mode: "avatar" | "banner"
): Promise<string> {
  const allowed = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/gif",
  ];
  if (!allowed.includes(file.type.toLowerCase())) {
    throw new Error(
      "Accepted uploads: JPG, JPEG, PNG, WebP or GIF. SVG is blocked."
    );
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image data."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Browser canvas is unavailable."));
          return;
        }

        if (mode === "avatar") {
          // Centre-crop to 320 x 320, JPEG ~84% quality
          const size = 320;
          canvas.width = size;
          canvas.height = size;
          const minSide = Math.min(img.width, img.height);
          const sx = (img.width - minSide) / 2;
          const sy = (img.height - minSide) / 2;
          ctx.fillStyle = "#F7F3EA";
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        } else {
          // Banner: scale to max width 1200 px, JPEG ~84% quality
          const maxWidth = 1200;
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          canvas.width = targetW;
          canvas.height = targetH;
          ctx.fillStyle = "#F7F3EA";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface PhotoPickerProps {
  label: string;
  value: string;
  onChange: (nextValue: string) => void;
  mode?: "avatar" | "banner";
  fallbackName?: string;
  branch?: PersonBranch;
  defaultPreviewUrl?: string;
  helperText?: string;
}

export function PhotoPicker({
  label,
  value,
  onChange,
  mode = "avatar",
  fallbackName = "Family",
  branch = "root",
  defaultPreviewUrl,
  helperText,
}: PhotoPickerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showUrlBox, setShowUrlBox] = useState(
    Boolean(value && !value.startsWith("data:"))
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const effectivePreview = value || defaultPreviewUrl || "";

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await resizeImageFile(file, mode);
      onChange(dataUrl);
      setShowUrlBox(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to process image.");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="rounded-xl border border-parchment-300 bg-parchment-50/80 p-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          {mode === "avatar" ? (
            <Avatar
              name={fallbackName}
              photoUrl={effectivePreview}
              branch={branch}
              size="lg"
            />
          ) : (
            <div className="h-20 w-32 overflow-hidden rounded-lg border border-parchment-300 bg-parchment-200 shrink-0">
              {effectivePreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={effectivePreview}
                  alt={label}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-xs text-ink-400">
                  No cover
                </div>
              )}
            </div>
          )}

          <div>
            <p className="text-sm font-semibold text-ink-900">{label}</p>
            <p className="mt-0.5 text-xs text-ink-500">
              {helperText ||
                (mode === "avatar"
                  ? "Auto centre-cropped to 320×320 JPEG, or paste an https:// URL."
                  : "Scaled up to 1200px wide JPEG, or paste an https:// / /images/... URL.")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={handleFileSelect}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-800 shadow-sm hover:bg-parchment-100 transition"
          >
            {mode === "avatar" ? (
              <Camera className="h-3.5 w-3.5 text-gold-600" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-gold-600" />
            )}
            {busy ? "Processing…" : "Upload photo"}
          </button>

          <button
            type="button"
            onClick={() => setShowUrlBox((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-3 py-1.5 text-xs font-medium text-ink-800 shadow-sm hover:bg-parchment-100 transition"
          >
            <Link2 className="h-3.5 w-3.5 text-ink-500" />
            Paste image URL
          </button>

          {value && (
            <button
              type="button"
              onClick={() => {
                onChange("");
                setError(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          )}
        </div>
      </div>

      {showUrlBox && (
        <div className="mt-3">
          <input
            type="text"
            value={value.startsWith("data:") ? "" : value}
            onChange={(e) => {
              setError(null);
              onChange(e.target.value);
            }}
            placeholder={
              mode === "banner"
                ? "https://example.com/photo.jpg or /images/patriarch-matriarch.jpg"
                : "https://example.com/portrait.jpg"
            }
            className="w-full rounded-lg border border-parchment-300 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400 focus:border-gold-500 focus:outline-none focus:ring-2 focus:ring-gold-200"
          />
        </div>
      )}

      {value.startsWith("data:") && (
        <p className="mt-2 text-xs text-forest-700">
          Uploaded device photo ready ({Math.round(value.length / 1024)} KB
          encoded).
        </p>
      )}

      {error && (
        <p className="mt-2 text-xs font-medium text-rose-700">{error}</p>
      )}
    </div>
  );
}
