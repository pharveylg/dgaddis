"use client";

import { useEffect } from "react";

/**
 * Many forms render a <label> next to a field without tying the two together,
 * so the field has no accessible name (screen readers fall back to the
 * placeholder, or say nothing for a <select>) and clicking the label does not
 * focus it.
 *
 * This watches the document and links every unassociated label to the field
 * that follows it inside the same block, by giving the field an id and the
 * label a matching `for`. It never overrides a label that is already wired up,
 * and it waits until hydration has settled before touching the DOM.
 */
const CONTROL = "input:not([type=hidden]),select,textarea";
let counter = 0;

function link(root: ParentNode) {
  root.querySelectorAll<HTMLLabelElement>("label:not([for])").forEach((label) => {
    if (label.control || label.querySelector(CONTROL)) return;
    // The field is normally the next sibling, or sits in the next sibling's
    // subtree (a wrapper around the input and its icon).
    let sib = label.nextElementSibling;
    let target: HTMLElement | null = null;
    while (sib && !target) {
      if (sib.tagName === "LABEL") break;
      target = sib.matches(CONTROL) ? (sib as HTMLElement) : sib.querySelector<HTMLElement>(CONTROL);
      sib = sib.nextElementSibling;
    }
    if (!target || target.getAttribute("aria-label") || target.getAttribute("aria-labelledby")) return;
    if (!target.id) target.id = `fa11y-${++counter}`;
    label.htmlFor = target.id;
  });
}

export function FormA11y() {
  useEffect(() => {
    let frame = 0;
    const run = () => {
      frame = 0;
      link(document);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(run);
    };
    const start = window.setTimeout(() => {
      schedule();
      observer.observe(document.body, { childList: true, subtree: true });
    }, 400);
    const observer = new MutationObserver(schedule);
    return () => {
      window.clearTimeout(start);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
