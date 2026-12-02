"use client";

import { useEffect } from "react";

/**
 * Two site-wide fixes for the Material Symbols icons, which are rendered as
 * text (the icon's name) that a font turns into a glyph:
 *
 *  1. Screen readers read that text ("homeHome", "add_circle"). Icons are
 *     decoration — every icon button already has its own label — so each icon
 *     is marked aria-hidden, including ones added later.
 *  2. If the icon font is slow or fails, the name would show. Until the font is
 *     usable the CSS hides the text (html:not(.icons-ready)), and this adds
 *     the `icons-ready` class once it has loaded.
 */
const ICON_SELECTOR = ".material-symbols-outlined";

function hideIcons(root: ParentNode) {
  root.querySelectorAll<HTMLElement>(ICON_SELECTOR).forEach((el) => {
    if (el.getAttribute("aria-hidden") !== "true") el.setAttribute("aria-hidden", "true");
  });
}

export function IconA11y() {
  useEffect(() => {
    hideIcons(document);

    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        hideIcons(document);
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const root = document.documentElement;
    let cancelled = false;
    const fonts = document.fonts;
    if (fonts && typeof fonts.load === "function") {
      fonts
        .load('24px "Material Symbols Outlined"', "home")
        .then(() => {
          if (!cancelled) root.classList.add("icons-ready");
        })
        .catch(() => undefined);
    } else {
      root.classList.add("icons-ready");
    }

    return () => {
      cancelled = true;
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  return null;
}
