"use client";

import { useEffect } from "react";

/**
 * Keyboard behaviour shared by every modal dialog (role="dialog" aria-modal="true").
 *
 * The dialogs are rendered by many components, each owning its own open state,
 * so this watches the document instead of being wired into each one:
 *
 *  - when a dialog appears, focus moves into it (the dialog itself, so a screen
 *    reader announces its label) and the previously focused element is remembered;
 *  - Escape closes the top dialog by activating its own Close / Cancel button,
 *    so each component's cleanup still runs;
 *  - Tab and Shift+Tab stay inside the dialog;
 *  - when the dialog goes away, focus returns to where it came from.
 */
const DIALOG = '[role="dialog"][aria-modal="true"]';
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
const CLOSE_LABEL = /^(close|cancel|dismiss|skip|not now|go back)/i;

function topDialog(): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(DIALOG);
  return all.length ? all[all.length - 1] : null;
}

function visibleFocusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
}

function findCloseControl(dialog: HTMLElement): HTMLElement | null {
  const controls = Array.from(dialog.querySelectorAll<HTMLElement>("button, [role=button]"));
  return (
    controls.find((c) => CLOSE_LABEL.test((c.getAttribute("aria-label") || "").trim())) ||
    controls.find((c) => CLOSE_LABEL.test((c.textContent || "").replace(/^[a-z_]+\s*(?=Close)/i, "").trim())) ||
    null
  );
}

export function DialogA11y() {
  useEffect(() => {
    let current: HTMLElement | null = null;
    let returnTo: HTMLElement | null = null;
    let frame = 0;

    const sync = () => {
      frame = 0;
      const dialog = topDialog();
      if (dialog === current) return;

      if (!dialog) {
        const target = returnTo;
        current = null;
        returnTo = null;
        if (target && document.contains(target)) target.focus({ preventScroll: true });
        return;
      }

      if (!current) {
        const active = document.activeElement as HTMLElement | null;
        returnTo = active && active !== document.body ? active : null;
      }
      current = dialog;
      if (!dialog.hasAttribute("tabindex")) dialog.setAttribute("tabindex", "-1");
      if (!dialog.contains(document.activeElement)) {
        dialog.focus({ preventScroll: true });
      }
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };

    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();

    const onKeyDown = (e: KeyboardEvent) => {
      const dialog = topDialog();
      if (!dialog) return;

      if (e.key === "Escape") {
        const close = findCloseControl(dialog);
        if (close) {
          e.preventDefault();
          e.stopPropagation();
          close.click();
        }
        return;
      }

      if (e.key === "Tab") {
        const items = visibleFocusables(dialog);
        if (!items.length) {
          e.preventDefault();
          dialog.focus();
          return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (!active || !dialog.contains(active) || active === dialog) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        } else if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && active === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", onKeyDown, true);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
