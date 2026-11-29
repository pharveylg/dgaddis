"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, RotateCcw, Trash2 } from "lucide-react";

export function DemoDataManager({ hasSampleData }: { hasSampleData: boolean }) {
  const router = useRouter();
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  async function runAction(mode: "wipe" | "restore", e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = passcode.trim();
    if (!trimmed) {
      setFeedback({
        type: "error",
        text: "Please enter the clan passcode to confirm this action.",
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const url =
        mode === "wipe" ? "/api/customise?mode=wipe" : "/api/customise";
      const res = await fetch(url, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: trimmed }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        // The demo clan is read-only. Rather than print "forbidden" and stop,
        // send the visitor somewhere useful — this is the moment they were
        // actively trying to start their own clan.
        if (data.code === "DEMO_READ_ONLY") {
          router.push("/register");
          return;
        }
        setFeedback({
          type: "error",
          text: data.error || "Action could not be completed.",
        });
        return;
      }
      setPasscode("");
      setConfirmWipe(false);
      setConfirmRestore(false);
      setFeedback({
        type: "success",
        text:
          mode === "wipe"
            ? "All demo people, sample_### photos, gallery items, and demo households wiped! Branches are ready for your 1st Gen children."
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
            Data Management · Passcode Protected
          </span>
          <h2 className="mt-1 font-serif text-2xl font-bold text-primary">
            Wipe Demo Data &amp; Start Your Real Clan
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-bark-muted max-w-2xl leading-relaxed">
            Built-in demo portraits are tagged <code>sample_001</code> through{" "}
            <code>sample_006</code>. Click <strong>Wipe Demo Data</strong> and
            enter your clan passcode when you are ready to clear all sample
            relatives, sample photos, gallery items, and demo households.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmWipe((v) => !v);
              setConfirmRestore(false);
              setPasscode("");
              setFeedback(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-error px-4 py-2 text-xs font-bold text-on-error shadow-sm hover:opacity-90 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Wipe Demo Data
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmRestore((v) => !v);
              setConfirmWipe(false);
              setPasscode("");
              setFeedback(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant bg-white px-4 py-2 text-xs font-semibold text-primary hover:bg-surface-container disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5 text-secondary" />
            {hasSampleData ? "Reset to Demo Defaults" : "Restore Sample Demo"}
          </button>
        </div>
      </div>

      {/* Explicit Passcode Confirmation Drawer for Wipe */}
      {confirmWipe && (
        <form
          onSubmit={(e) => runAction("wipe", e)}
          className="rounded-2xl border border-error/40 bg-error-container/80 p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-on-error-container">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Passcode required: Enter this clan’s passcode to permanently wipe
              current tree members, gallery photos, and household records.
            </span>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="password"
              required
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter clan passcode to confirm wipe…"
              className="flex-1 rounded-xl border border-error/40 bg-white px-3.5 py-2 text-sm text-on-surface focus:border-error focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy || !passcode.trim()}
                className="rounded-full bg-error px-4 py-2 text-xs font-bold text-on-error shadow-xs disabled:opacity-50"
              >
                {busy ? "Wiping…" : "Confirm & Wipe Clean"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmWipe(false);
                  setPasscode("");
                }}
                className="rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Explicit Passcode Confirmation Drawer for Restore */}
      {confirmRestore && (
        <form
          onSubmit={(e) => runAction("restore", e)}
          className="rounded-2xl border border-secondary-container bg-white p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-bold text-primary">
            <Lock className="h-4 w-4 shrink-0 text-secondary" />
            <span>
              Passcode required: Enter this clan’s passcode to reset/restore
              data.
            </span>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="password"
              required
              autoFocus
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter clan passcode to confirm…"
              className="flex-1 rounded-xl border border-outline-variant bg-parchment-subtle px-3.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy || !passcode.trim()}
                className="rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary shadow-xs disabled:opacity-50"
              >
                {busy ? "Restoring…" : "Confirm"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirmRestore(false);
                  setPasscode("");
                }}
                className="rounded-full border border-outline-variant px-3.5 py-2 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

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
