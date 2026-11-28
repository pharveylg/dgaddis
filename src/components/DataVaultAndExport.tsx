"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArchiveRestore,
  Download,
  FileSpreadsheet,
  History,
  Lock,
  PlusCircle,
  Trash2,
} from "lucide-react";
import type { RestorePointMeta } from "@/lib/db";

interface DataVaultAndExportProps {
  initialRestorePoints: RestorePointMeta[];
  peopleCount: number;
  unionsCount: number;
  householdsCount: number;
}

export function DataVaultAndExport({
  initialRestorePoints,
  peopleCount,
  unionsCount,
  householdsCount,
}: DataVaultAndExportProps) {
  const router = useRouter();
  const [restorePoints, setRestorePoints] =
    useState<RestorePointMeta[]>(initialRestorePoints);

  // Create Restore Point Drawer
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPasscode, setAdminPasscode] = useState("");

  // Active target for Restore or Delete
  const [pendingAction, setPendingAction] = useState<{
    mode: "restore" | "delete";
    point: RestorePointMeta;
  } | null>(null);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    setRestorePoints(initialRestorePoints);
  }, [initialRestorePoints]);

  async function handleCreateRestorePoint(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/restore-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          label: newLabel.trim(),
          email: adminEmail.trim(),
          passcode: adminPasscode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Could not create restore point.",
        });
        return;
      }
      if (Array.isArray(data.restorePoints)) {
        setRestorePoints(data.restorePoints);
      }
      setNewLabel("");
      setAdminPasscode("");
      setShowCreateForm(false);
      setFeedback({
        type: "success",
        text: `Restore point "${data.created?.label || "Snapshot"}" saved.`,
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

  async function handleConfirmPointAction(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingAction) return;
    setBusy(true);
    setFeedback(null);

    try {
      const isRestore = pendingAction.mode === "restore";
      const res = await fetch("/api/restore-points", {
        method: isRestore ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isRestore ? "restore" : undefined,
          id: pendingAction.point.id,
          email: confirmEmail.trim(),
          passcode: confirmPasscode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setFeedback({
          type: "error",
          text:
            data.error ||
            (isRestore
              ? "Could not restore snapshot."
              : "Could not delete restore point."),
        });
        return;
      }

      if (Array.isArray(data.restorePoints)) {
        setRestorePoints(data.restorePoints);
      }
      const label = pendingAction.point.label;
      setPendingAction(null);
      setConfirmPasscode("");
      setFeedback({
        type: "success",
        text: isRestore
          ? `Clan data restored to "${label}". (An automatic safety checkpoint of the previous state was also saved.)`
          : `Deleted restore point "${label}".`,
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

  function formatTimestamp(iso: string) {
    try {
      return new Date(iso).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return iso;
    }
  }

  return (
    <div className="mt-10 space-y-8">
      {/* 1. Extract / Export Clan Data (CSV & JSON) */}
      <section className="rounded-3xl border border-outline-variant/80 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-secondary">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Extract &amp; Export Clan Data
            </span>
            <h2 className="mt-1 font-serif text-2xl font-bold text-primary">
              Download Spreadsheets (CSV) &amp; Backup Archive
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-bark-muted max-w-2xl leading-relaxed">
              Download clean UTF-8 spreadsheets ready for Microsoft Excel,
              Google Sheets, or Apple Numbers — sorted chronologically by
              generation and birth year.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1">
          <a
            href="/api/export?dataset=members&format=csv"
            download
            className="flex flex-col justify-between rounded-2xl border border-surface-variant bg-parchment-canvas/70 p-4 hover:border-primary hover:bg-parchment-subtle transition group"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-0.5 text-[10px] font-bold text-on-primary-fixed">
                CSV Spreadsheet
              </span>
              <h3 className="mt-2.5 font-title-md text-sm font-bold text-primary">
                Family Tree Members
              </h3>
              <p className="mt-1 text-[11px] text-bark-muted leading-snug">
                All {peopleCount} members with First/Middle/Last name,
                generation, branch, birth–death years, parents, spouses &amp;
                children.
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary group-hover:underline">
              <Download className="h-3.5 w-3.5 text-secondary" />
              Download Members CSV
            </span>
          </a>

          <a
            href="/api/export?dataset=households&format=csv"
            download
            className="flex flex-col justify-between rounded-2xl border border-surface-variant bg-parchment-canvas/70 p-4 hover:border-primary hover:bg-parchment-subtle transition group"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-0.5 text-[10px] font-bold text-on-primary-fixed">
                CSV Spreadsheet
              </span>
              <h3 className="mt-2.5 font-title-md text-sm font-bold text-primary">
                Household Directory &amp; RSVPs
              </h3>
              <p className="mt-1 text-[11px] text-bark-muted leading-snug">
                All {householdsCount} registered households, contact emails,
                phones, cities, reunion attendance, party sizes &amp; dietary
                notes.
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary group-hover:underline">
              <Download className="h-3.5 w-3.5 text-secondary" />
              Download Directory CSV
            </span>
          </a>

          <a
            href="/api/export?dataset=unions&format=csv"
            download
            className="flex flex-col justify-between rounded-2xl border border-surface-variant bg-parchment-canvas/70 p-4 hover:border-primary hover:bg-parchment-subtle transition group"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-fixed px-2.5 py-0.5 text-[10px] font-bold text-on-primary-fixed">
                CSV Spreadsheet
              </span>
              <h3 className="mt-2.5 font-title-md text-sm font-bold text-primary">
                Couples &amp; Parent Unions
              </h3>
              <p className="mt-1 text-[11px] text-bark-muted leading-snug">
                All {unionsCount} couples/households on the tree with marriage
                years and linked children lists.
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary group-hover:underline">
              <Download className="h-3.5 w-3.5 text-secondary" />
              Download Unions CSV
            </span>
          </a>

          <a
            href="/api/export?format=json"
            download
            className="flex flex-col justify-between rounded-2xl border border-surface-variant bg-parchment-canvas/70 p-4 hover:border-primary hover:bg-parchment-subtle transition group"
          >
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-0.5 text-[10px] font-bold text-on-secondary-fixed-variant">
                Full JSON Archive
              </span>
              <h3 className="mt-2.5 font-title-md text-sm font-bold text-primary">
                Complete Clan Backup
              </h3>
              <p className="mt-1 text-[11px] text-bark-muted leading-snug">
                Full structured JSON snapshot of family identity, founders,
                tree graph, reunion details &amp; directory records.
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary group-hover:underline">
              <Download className="h-3.5 w-3.5 text-secondary" />
              Download JSON Backup
            </span>
          </a>
        </div>
      </section>

      {/* 2. Restore Points Vault (Protected by Authorized Admin Email + Family Passcode) */}
      <section className="rounded-3xl border-2 border-primary/20 bg-parchment-canvas p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-secondary">
              <History className="h-3.5 w-3.5" />
              Restore Points · Dual-Locked Vault
            </span>
            <h2 className="mt-1 font-serif text-2xl font-bold text-primary">
              Clan Snapshots &amp; Rollback Points
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-bark-muted max-w-2xl leading-relaxed">
              Save named checkpoints of your entire family tree, portraits,
              gallery, and household directory — or roll back to an earlier
              snapshot anytime. Creating, restoring, or deleting a restore point
              requires the authorized administrator email together with the
              family passcode.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setShowCreateForm((v) => !v);
              setPendingAction(null);
              setFeedback(null);
            }}
            className="inline-flex items-center gap-1.5 shrink-0 rounded-full bg-primary px-4 py-2.5 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container transition disabled:opacity-50"
          >
            <PlusCircle className="h-4 w-4" />
            {showCreateForm ? "Close Form" : "+ Create Restore Point"}
          </button>
        </div>

        {/* Create Restore Point Drawer */}
        {showCreateForm && (
          <form
            onSubmit={handleCreateRestorePoint}
            className="rounded-2xl border border-secondary-container bg-white p-4 sm:p-5 space-y-3.5 shadow-xs"
          >
            <div className="flex items-center gap-2 text-xs font-bold text-primary">
              <Lock className="h-4 w-4 text-secondary shrink-0" />
              <span>
                Enter a label for this snapshot plus the authorized email and
                family passcode.
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[10px] font-bold uppercase text-bark-muted mb-1">
                  Snapshot Label (opt.)
                </label>
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="e.g. Before adding 4th Gen cousins"
                  className="w-full rounded-xl border border-outline-variant bg-parchment-subtle px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-bark-muted mb-1">
                  Authorized Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="Authorized email address"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-bark-muted mb-1">
                  Family Passcode *
                </label>
                <input
                  type="password"
                  required
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Enter family passcode"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowCreateForm(false)}
                className="rounded-full border border-outline-variant px-4 py-1.5 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !adminEmail.trim() || !adminPasscode.trim()}
                className="rounded-full bg-primary px-5 py-1.5 text-xs font-bold text-on-primary disabled:opacity-50"
              >
                {busy ? "Saving Snapshot…" : "Save Restore Point"}
              </button>
            </div>
          </form>
        )}

        {/* Restore / Delete Confirmation Drawer */}
        {pendingAction && (
          <form
            onSubmit={handleConfirmPointAction}
            className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 shadow-xs ${
              pendingAction.mode === "restore"
                ? "border-primary/40 bg-white"
                : "border-error/40 bg-error-container/70"
            }`}
          >
            <div className="flex items-start gap-2 text-xs font-bold text-primary">
              <Lock className="h-4 w-4 text-secondary shrink-0 mt-0.5" />
              <div>
                {pendingAction.mode === "restore" ? (
                  <p>
                    Confirm Rollback to{" "}
                    <span className="underline">
                      {pendingAction.point.label}
                    </span>{" "}
                    ({formatTimestamp(pendingAction.point.createdAt)}): Enter the
                    authorized email and family passcode.
                  </p>
                ) : (
                  <p className="text-on-error-container">
                    Delete restore point{" "}
                    <span className="underline">
                      {pendingAction.point.label}
                    </span>
                    : Enter the authorized email and family passcode.
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[10px] font-bold uppercase text-bark-muted mb-1">
                  Authorized Admin Email *
                </label>
                <input
                  type="email"
                  required
                  autoFocus
                  value={confirmEmail}
                  onChange={(e) => setConfirmEmail(e.target.value)}
                  placeholder="Authorized email address"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-bark-muted mb-1">
                  Family Passcode *
                </label>
                <input
                  type="password"
                  required
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  placeholder="Enter family passcode"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3 py-2 text-xs focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setPendingAction(null);
                  setConfirmPasscode("");
                }}
                className="rounded-full bg-white border border-outline-variant px-4 py-1.5 text-xs font-semibold text-on-surface"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  busy || !confirmEmail.trim() || !confirmPasscode.trim()
                }
                className={`rounded-full px-5 py-1.5 text-xs font-bold shadow-xs disabled:opacity-50 ${
                  pendingAction.mode === "restore"
                    ? "bg-primary text-on-primary"
                    : "bg-error text-on-error"
                }`}
              >
                {busy
                  ? "Processing…"
                  : pendingAction.mode === "restore"
                  ? "Confirm & Restore Snapshot"
                  : "Delete Snapshot"}
              </button>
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

        {/* Saved Restore Points List */}
        {restorePoints.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant bg-white/75 p-5 text-xs text-bark-muted">
            No restore points saved for this clan yet. Click{" "}
            <strong className="text-primary">+ Create Restore Point</strong>{" "}
            above to save a full checkpoint (automatic checkpoints are also
            created before any data wipe or rollback).
          </div>
        ) : (
          <div className="space-y-2.5">
            {restorePoints.map((rp) => (
              <div
                key={rp.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-surface-variant bg-white p-4 shadow-2xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-title-md text-sm font-bold text-primary truncate">
                      {rp.label}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        rp.trigger === "manual"
                          ? "bg-primary-fixed text-on-primary-fixed"
                          : "bg-secondary-fixed text-on-secondary-fixed-variant"
                      }`}
                    >
                      {rp.trigger === "manual"
                        ? "Manual Checkpoint"
                        : rp.trigger === "auto-before-wipe"
                        ? "Auto · Pre-Wipe"
                        : "Auto · Pre-Rollback"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-bark-muted">
                    Saved {formatTimestamp(rp.createdAt)} ·{" "}
                    <strong>{rp.peopleCount}</strong> members ·{" "}
                    <strong>{rp.unionsCount}</strong> unions ·{" "}
                    <strong>{rp.householdsCount}</strong> households ·{" "}
                    <strong>{rp.galleryCount}</strong> gallery photos
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setShowCreateForm(false);
                      setFeedback(null);
                      setPendingAction({ mode: "restore", point: rp });
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 text-xs font-bold text-on-primary hover:bg-primary-container transition"
                  >
                    <ArchiveRestore className="h-3.5 w-3.5" />
                    Restore
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Delete restore point ${rp.label}`}
                    onClick={() => {
                      setShowCreateForm(false);
                      setFeedback(null);
                      setPendingAction({ mode: "delete", point: rp });
                    }}
                    className="inline-flex items-center justify-center rounded-full border border-outline-variant p-1.5 text-bark-muted hover:text-error hover:border-error/50 transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
