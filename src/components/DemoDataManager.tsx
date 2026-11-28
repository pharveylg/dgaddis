"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, Trash2 } from "lucide-react";

export function DemoDataManager({ hasSampleData }: { hasSampleData: boolean }) {
  const router = useRouter();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function runAction(mode: "wipe" | "restore") {
    setBusy(true);
    setFeedback(null);
    try {
      const url =
        mode === "wipe" ? "/api/customise?mode=wipe" : "/api/customise";
      const res = await fetch(url, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Action could not be completed.",
        });
        return;
      }
      setConfirmWipe(false);
      setConfirmRestore(false);
      setFeedback({
        type: "success",
        text:
          mode === "wipe"
            ? "All demo people, sample_### photos, gallery items, and demo households wiped! Branches are set to 'Not yet linked' until you add 1st Gen children."
            : "Sample Dela Cruz demo family & sample_001–sample_006 photos restored.",
      });
      router.refresh();
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-10 rounded-3xl border-2 border-secondary-container bg-parchment-canvas p-6 shadow-sm space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-secondary">
            Data Management · Demo &amp; Clean Slate
          </span>
          <h2 className="mt-1 font-serif text-2xl font-bold text-primary">
            Wipe Demo Data &amp; Start Your Real Clan
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-bark-muted max-w-2xl leading-relaxed">
            Built-in demo portraits are tagged <code>sample_001</code> through{" "}
            <code>sample_006</code>. Click <strong>Wipe Demo Data</strong> when
            you are ready to clear all sample relatives, sample photos, gallery
            items, and demo households. All four 1st Gen branches will show{" "}
            <em>Not yet linked</em> and automatically name themselves as soon as
            you fill in your 1st Gen children on the tree.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!confirmWipe ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmWipe(true);
                setConfirmRestore(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-error px-4 py-2 text-xs font-bold text-on-error shadow-sm hover:opacity-90 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Wipe Demo Data
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-error/40 bg-error-container px-3 py-2">
              <span className="text-xs font-bold text-on-error-container">
                Clear all demo data &amp; photos?
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("wipe")}
                className="rounded-full bg-error px-3 py-1 text-xs font-bold text-on-error"
              >
                {busy ? "Wiping…" : "Yes, Wipe Clean"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmWipe(false)}
                className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
            </div>
          )}

          {!confirmRestore ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirmRestore(true);
                setConfirmWipe(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-white px-4 py-2 text-xs font-semibold text-primary hover:bg-surface-container disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5 text-secondary" />
              {hasSampleData ? "Reset to Demo Defaults" : "Restore Sample Demo"}
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl border border-secondary-container bg-white px-3 py-2">
              <span className="text-xs font-bold text-primary">
                Restore sample demo data?
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction("restore")}
                className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-on-primary"
              >
                {busy ? "Restoring…" : "Confirm"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmRestore(false)}
                className="rounded-full border border-outline-variant px-2.5 py-1 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-primary/20 bg-primary-fixed/60 text-on-primary-fixed"
              : "border-error/30 bg-error-container text-on-error-container"
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
