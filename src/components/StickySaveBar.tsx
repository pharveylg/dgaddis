"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useClanHref } from "@/lib/use-clan-href";
import { ArrowLeft, CheckCircle2, RotateCcw, Save, AlertCircle } from "lucide-react";

interface StickySaveBarProps {
  onSave: () => Promise<void>;
  backHref?: string;
  backLabel?: string;
  onResetComplete?: () => void;
}

export function StickySaveBar({
  onSave,
  backHref = "/",
  backLabel = "Back to page",
  onResetComplete,
}: StickySaveBarProps) {
  const router = useRouter();
  const href = useClanHref();
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setSavedMessage(null);
    setErrorMessage(null);
    try {
      await onSave();
      setSavedMessage("Changes saved — all pages updated.");
      router.refresh();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not save changes."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleResetAll() {
    setResetting(true);
    setSavedMessage(null);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/customise", { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Reset failed.");
      }
      setConfirmReset(false);
      setSavedMessage("All customisations cleared — built-in defaults restored.");
      router.refresh();
      if (onResetComplete) {
        onResetComplete();
      } else {
        window.location.reload();
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to reset defaults."
      );
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-parchment-300 bg-white/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(28,26,23,0.08)]">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {/* Live regions so screen readers hear the result of a save. */}
          {savedMessage && (
            <span role="status" className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              {savedMessage}
            </span>
          )}
          {errorMessage && (
            <span role="alert" className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-medium text-rose-800">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              {errorMessage}
            </span>
          )}
          {!savedMessage && !errorMessage && (
            <span className="text-xs text-ink-500">
              Option A Editor · Saving updates only this section and refreshes the site.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-parchment-50 px-3 py-2 text-xs font-medium text-ink-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800 transition"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset all site defaults
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs">
              <span className="font-medium text-rose-900">Clear ALL edits?</span>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetAll}
                className="rounded bg-rose-700 px-2 py-0.5 font-semibold text-white hover:bg-rose-800"
              >
                {resetting ? "Resetting…" : "Yes, reset"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded px-1.5 py-0.5 text-ink-600 hover:text-ink-900"
              >
                Cancel
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              router.push(href(backHref));
              router.refresh();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-parchment-300 bg-white px-3.5 py-2 text-xs font-semibold text-ink-800 hover:bg-parchment-100 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {backLabel}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-lg bg-forest-700 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-forest-800 disabled:opacity-60 transition"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? "Saving…" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
