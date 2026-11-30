"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";

export interface SearchOption {
  value: string;
  /** main line */
  label: string;
  /** smaller line under it (years, generation…) */
  detail?: string;
  /** extra words that should match a search but are not shown */
  keywords?: string;
}

interface Props {
  options: SearchOption[];
  value: string;
  onChange: (value: string) => void;
  /** shown when nothing is chosen */
  placeholder: string;
  /** pinned at the top of the list and always visible, e.g. "Not linked" */
  pinned?: SearchOption[];
  /** clear the field after a pick, for "add another" pickers */
  resetOnPick?: boolean;
  searchPlaceholder?: string;
  className?: string;
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/**
 * A dropdown you can search. The plain <select> it replaces gets unusable once a
 * clan has a hundred people: this filters as you type, on every word, in any order.
 * The list opens in the page flow (not floating), so it is never clipped by a
 * scrolling dialog and works the same on a phone.
 */
export function SearchSelect({
  options,
  value,
  onChange,
  placeholder,
  pinned = [],
  resetOnPick = false,
  searchPlaceholder = "Type a name to search…",
  className = "",
}: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = useMemo(
    () => [...pinned, ...options].find((o) => o.value === value) || null,
    [pinned, options, value]
  );

  const matches = useMemo(() => {
    const words = norm(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return options;
    return options.filter((o) => {
      const hay = norm(`${o.label} ${o.detail || ""} ${o.keywords || ""}`);
      return words.every((w) => hay.includes(w));
    });
  }, [options, query]);

  const rows = useMemo(
    () => (query.trim() ? matches : [...pinned, ...matches]),
    [pinned, matches, query]
  );

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => setActive(0), [query, open]);

  useEffect(() => {
    const el = listRef.current?.children[active] as HTMLElement | undefined;
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function pick(o: SearchOption) {
    onChange(o.value);
    setOpen(false);
    setQuery("");
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (rows[active]) pick(rows[active]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-outline-variant bg-white px-3 py-2 text-left text-xs font-semibold text-primary focus:border-primary focus:outline-none"
      >
        <span className={`min-w-0 truncate ${selected && !resetOnPick ? "" : "text-bark-muted"}`}>
          {selected && !resetOnPick ? selected.label : placeholder}
        </span>
        <span className="material-symbols-outlined shrink-0 text-[16px] text-bark-muted" aria-hidden="true">
          {open ? "expand_less" : "expand_more"}
        </span>
      </button>

      {open ? (
        <div className="mt-1 overflow-hidden rounded-xl border border-outline-variant bg-white shadow-md">
          <div className="border-b border-outline-variant/70 p-2">
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={searchPlaceholder}
              autoComplete="off"
              aria-label="Search the list"
              className="w-full rounded-lg border border-outline-variant px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
            />
            <p className="mt-1 px-0.5 text-[10.5px] text-bark-muted" aria-live="polite">
              {query.trim()
                ? `${matches.length} ${matches.length === 1 ? "match" : "matches"}`
                : `${options.length} in the list`}
            </p>
          </div>
          <ul
            id={`${id}-list`}
            ref={listRef}
            role="listbox"
            className="max-h-56 overflow-y-auto py-1"
          >
            {rows.length === 0 ? (
              <li className="px-3 py-3 text-xs text-bark-muted">
                No one matches “{query.trim()}”.
              </li>
            ) : (
              rows.map((o, i) => (
                <li
                  key={`${o.value}-${i}`}
                  role="option"
                  aria-selected={o.value === value}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={`cursor-pointer px-3 py-1.5 ${
                    i === active ? "bg-surface-container" : ""
                  } ${o.value === value && !resetOnPick ? "font-bold" : ""}`}
                >
                  <span className="block text-xs text-primary">{o.label}</span>
                  {o.detail ? (
                    <span className="block text-[10.5px] text-bark-muted">{o.detail}</span>
                  ) : null}
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
