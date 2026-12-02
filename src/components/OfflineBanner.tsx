"use client";

import React, { useEffect, useState } from "react";

export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex w-full items-center justify-center gap-2 bg-amber-900 px-4 py-2 text-xs font-semibold text-white shadow-sm"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[15px]">wifi_off</span>
      <span>
        You&apos;re offline. Changes won&apos;t save until your connection returns.
      </span>
    </div>
  );
}
