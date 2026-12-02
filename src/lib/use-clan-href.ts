"use client";

import { usePathname } from "next/navigation";

/**
 * ── staying inside a clan ───────────────────────────────────────────────────
 *
 * Clans are addressed by path: `/c/<slug>/tree` is the clan tree, `/tree`
 * is the home space's. Every link inside a clan page therefore has to carry the
 * prefix, or a click quietly drops the visitor back into the sample data —
 * which, for the family whose site this is, looks like their tree vanished.
 *
 * This is the rule in one place. `useClanHref()` returns a prefixer:
 *
 *   const href = useClanHref();
 *   <Link href={href("/tree")}>      → /c/<slug>/tree  (inside a clan)
 *                                    → /tree             (on the home space)
 *
 * The home space has no prefix on purpose: its address is the bare root, which is
 * what a first-time visitor should see. One definition, used by every
 * component that renders a link — see clanHref() in lib/clan-routing for the
 * server-side twin.
 *
 * THE BUG THIS EXISTS TO PREVENT: `usePathname()` in a page rendered for
 * /c/<slug> returns "/" (the middleware rewrote it). Reading the prefix from
 * the browser's location instead is the whole trick — the address bar is the
 * only place that still knows the clan is there.
 */
export function useClanHref(): (path: string) => string {
  const pathname = usePathname();

  // Primary: the address bar. Client-side navigations within a clan keep the
  // prefix, so this stays correct for as long as the visitor stays in the clan.
  let prefix = "";
  if (typeof window !== "undefined") {
    const m = /^\/c\/([^/?#]+)/.exec(window.location.pathname || "");
    if (m) prefix = `/c/${m[1]}`;
  }

  // Fallback for the moment the two disagree (a hard navigation mid-render):
  // trust the router. It is right about "/c/x" even when the bar is stale.
  if (!prefix) {
    const m = /^\/c\/([^/?#]+)/.exec(pathname || "");
    if (m) prefix = `/c/${m[1]}`;
  }

  return (path: string) => {
    if (!prefix) return path || "/";
    if (!path || path === "/") return prefix;
    return path.startsWith("/") ? `${prefix}${path}` : `${prefix}/${path}`;
  };
}

/**
 * The clan's public slug, or null on the home space. For links that need it as a
 * value rather than a prefix — a share link, a "send this to your cousin" box.
 */
export function useClanSlug(): string | null {
  const href = useClanHref();
  const root = href("/");
  return root === "/" ? null : root.replace(/^\/c\//, "");
}
