"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";

interface PasscodeContextValue {
  enabled: boolean;
  unlocked: boolean;
  openModal: () => Promise<boolean>;
  lockSession: () => Promise<void>;
  refreshPasscodeStatus: () => Promise<void>;
}

const PasscodeContext = createContext<PasscodeContextValue>({
  enabled: true,
  unlocked: false,
  openModal: async () => false,
  lockSession: async () => {},
  refreshPasscodeStatus: async () => {},
});

export function useFamilyPasscode() {
  return useContext(PasscodeContext);
}

export function PasscodeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [enabled, setEnabled] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const pendingResolversRef = useRef<Array<(ok: boolean) => void>>([]);
  const openModalRef = useRef<() => Promise<boolean>>(async () => false);

  const resolveAllWaiters = useCallback((ok: boolean) => {
    const waiters = pendingResolversRef.current;
    pendingResolversRef.current = [];
    for (const resolve of waiters) {
      resolve(ok);
    }
  }, []);

  const openModal = useCallback((): Promise<boolean> => {
    setErrorText(null);
    setPasscodeInput("");
    setModalOpen(true);
    return new Promise<boolean>((resolve) => {
      pendingResolversRef.current.push(resolve);
    });
  }, []);

  openModalRef.current = openModal;

  const lockSession = useCallback(async () => {
    try {
      await fetch("/api/auth/passcode", { method: "DELETE" });
      setUnlocked(false);
    } catch {
      // ignore
    }
  }, []);

  const refreshPasscodeStatus = useCallback(async () => {
    try {
      const r = await fetch("/api/auth/passcode", { cache: "no-store" });
      const data = await r.json();
      if (data?.ok) {
        setEnabled(Boolean(data.enabled));
        setUnlocked(Boolean(data.unlocked));
      }
    } catch {
      // ignore
    }
  }, []);

  // Unlock state belongs to the clan in the URL. The provider lives in the root
  // layout and survives client-side navigation, so without re-checking on every
  // route change a clan switch kept showing the PREVIOUS clan's lock state.
  useEffect(() => {
    refreshPasscodeStatus();
  }, [refreshPasscodeStatus, pathname]);

  // Automatically intercept 401 PASSCODE_REQUIRED on any mutating /api/* fetch and retry seamlessly once unlocked
  useEffect(() => {
    const originalFetch = window.fetch.bind(window);

    window.fetch = async (
      input: RequestInfo | URL,
      init?: RequestInit
    ): Promise<Response> => {
      const urlStr =
        typeof input === "string"
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;

      // Never intercept the passcode verification endpoint itself
      if (urlStr.includes("/api/auth/passcode")) {
        return originalFetch(input, init);
      }

      const method = (
        init?.method ||
        (input instanceof Request ? input.method : "GET")
      ).toUpperCase();

      const isWriteApi =
        urlStr.includes("/api/") &&
        (method === "POST" ||
          method === "PUT" ||
          method === "PATCH" ||
          method === "DELETE");

      // Clone Request if needed so body can be replayed
      const requestClone = input instanceof Request ? input.clone() : null;

      const firstRes = await originalFetch(input, init);
      if (!isWriteApi || firstRes.status !== 401) {
        return firstRes;
      }

      // Inspect JSON clone to verify it is specifically PASSCODE_REQUIRED
      let isPasscodeError = false;
      try {
        const clonedJson = await firstRes.clone().json();
        isPasscodeError = clonedJson?.code === "PASSCODE_REQUIRED";
      } catch {
        isPasscodeError = false;
      }

      if (!isPasscodeError) {
        return firstRes;
      }

      setUnlocked(false);
      const didUnlock = await openModalRef.current();
      if (!didUnlock) {
        return firstRes;
      }

      // Replay original request now that HTTP-only unlock cookie is set
      if (requestClone) {
        return originalFetch(requestClone);
      }
      return originalFetch(input, init);
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, []);

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passcodeInput.trim()) {
      setErrorText("Please enter the family passcode.");
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const res = await fetch("/api/auth/passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(
          data.error ||
            "Incorrect passcode. Check with your family coordinator."
        );
        return;
      }
      setUnlocked(true);
      setModalOpen(false);
      setPasscodeInput("");
      resolveAllWaiters(true);
    } catch {
      setErrorText("Network error verifying passcode. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const backdropPressedRef = useRef(false);

  function handleCancelModal() {
    setModalOpen(false);
    setPasscodeInput("");
    setErrorText(null);
    resolveAllWaiters(false);
  }

  return (
    <PasscodeContext.Provider
      value={{
        enabled,
        unlocked,
        openModal,
        lockSession,
        refreshPasscodeStatus,
      }}
    >
      {children}

      {modalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onPointerDown={(e) => {
            backdropPressedRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (backdropPressedRef.current && e.target === e.currentTarget) {
              handleCancelModal();
            }
            backdropPressedRef.current = false;
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Enter Family Passcode"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-secondary-container bg-background p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-bronze-burnished shadow-xs">
                  <span aria-hidden="true" className="material-symbols-outlined text-[21px]">
                    lock
                  </span>
                </div>
                <div>
                  <span className="font-label-sm text-[10px] uppercase tracking-widest text-secondary font-bold">
                    Clan Member Verification
                  </span>
                  <h2 className="font-headline-sm text-lg font-bold text-primary leading-tight">
                    Enter Family Passcode
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={handleCancelModal}
                className="h-8 w-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <p className="text-xs text-bark-muted leading-relaxed">
              Anyone with the link can browse our lineage, tree, and gallery.
              Enter the shared <strong>Family Passcode</strong> once to unlock
              editing profiles, uploading gallery photos, and registering
              households on this device for 30 days.
            </p>

            {errorText && (
              <div className="flex items-center gap-2 rounded-xl border border-error/30 bg-error-container px-3 py-2 text-xs font-semibold text-on-error-container">
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">
                  error
                </span>
                <span>{errorText}</span>
              </div>
            )}

            <form onSubmit={handleUnlockSubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-bark-muted mb-1">
                  Family Passcode
                </label>
                <input
                  type="password"
                  autoFocus
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Enter shared family passcode…"
                  className="w-full rounded-xl border border-outline-variant bg-white px-3.5 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCancelModal}
                  className="rounded-full border border-outline-variant bg-white px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-bold text-on-primary shadow-sm hover:bg-primary-container disabled:opacity-60"
                >
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px] text-bronze-burnished">
                    lock_open
                  </span>
                  {submitting ? "Unlocking…" : "Unlock Family Edits"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PasscodeContext.Provider>
  );
}
