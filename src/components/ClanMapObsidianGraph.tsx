"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import type {
  PublishedMemberEdge,
  PublishedMemberGraphPayload,
  PublishedMemberNode,
} from "@/lib/clan-map";

interface Props {
  graph: PublishedMemberGraphPayload;
  homeSlug?: string;
}

interface SimNode extends PublishedMemberNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

export function ClanMapObsidianGraph({ graph, homeSlug }: Props) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 960, h: 560 });
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [transform, setTransform] = useState({ x: 0, y: 0, k: 1 });

  const panRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r && r.width > 0 && r.height > 0) {
        setSize({ w: Math.round(r.width), h: Math.round(r.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isFullscreen]);

  // Deterministic force-directed layout (Obsidian-style)
  const { simNodes, simEdges, neighbors, parentsOf, childrenOf, fitTransform } = useMemo(() => {
    const W = size.w;
    const H = size.h;
    const clanSlugs = Array.from(new Set(graph.nodes.map((n) => n.clanSlug)));
    const clusterCenter = new Map<string, { cx: number; cy: number }>();
    clanSlugs.forEach((slug, i) => {
      const angle = (i / Math.max(1, clanSlugs.length)) * Math.PI * 2;
      const spread = clanSlugs.length === 1 ? 0 : Math.min(W, H) * 0.16;
      clusterCenter.set(slug, {
        cx: W / 2 + Math.cos(angle) * spread,
        cy: H / 2 + Math.sin(angle) * spread,
      });
    });

    const nodes: SimNode[] = graph.nodes.map((n, idx) => {
      const c = clusterCenter.get(n.clanSlug) || { cx: W / 2, cy: H / 2 };
      const angle = (idx * 2.39996) % (Math.PI * 2);
      const dist = n.isFounder ? 16 : 30 + ((idx * 13) % 95);
      return {
        ...n,
        x: c.cx + Math.cos(angle) * dist,
        y: c.cy + Math.sin(angle) * dist,
        vx: 0,
        vy: 0,
        r: n.isFounder ? 22 : n.isBridge ? 17 : 10,
      };
    });

    const byId = new Map(nodes.map((n) => [n.id, n]));
    const edges = graph.edges.filter(
      (e) => byId.has(e.source) && byId.has(e.target)
    );

    const adj = new Map<string, Set<string>>();
    const pMap = new Map<string, Set<string>>();
    const cMap = new Map<string, Set<string>>();
    for (const n of nodes) {
      adj.set(n.id, new Set());
      pMap.set(n.id, new Set());
      cMap.set(n.id, new Set());
    }
    for (const e of edges) {
      adj.get(e.source)?.add(e.target);
      adj.get(e.target)?.add(e.source);
      if (e.kind === "blood") {
        pMap.get(e.target)?.add(e.source);
        cMap.get(e.source)?.add(e.target);
      }
    }

    // Run 140 iterations of force simulation
    const iters = nodes.length > 180 ? 90 : 140;
    for (let step = 0; step < iters; step++) {
      // Repulsion
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = b.x - a.x || 0.1;
          const dy = b.y - a.y || 0.1;
          const d2 = dx * dx + dy * dy + 25;
          const rep = (a.isFounder || b.isFounder ? 700 : 320) / d2;
          const fx = dx * rep;
          const fy = dy * rep;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }

      // Springs
      for (const e of edges) {
        const a = byId.get(e.source)!;
        const b = byId.get(e.target)!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const target = e.kind === "marriage" ? 36 : e.kind === "bridge" ? 130 : 54;
        const k = e.kind === "marriage" ? 0.08 : e.kind === "bridge" ? 0.02 : 0.05;
        const f = ((dist - target) / dist) * k;
        a.vx += dx * f;
        a.vy += dy * f;
        b.vx -= dx * f;
        b.vy -= dy * f;
      }

      // Gentle pull toward clan cluster center (bridge nodes pull toward the center between clans)
      for (const n of nodes) {
        const c = n.isBridge
          ? { cx: W / 2, cy: H / 2 }
          : clusterCenter.get(n.clanSlug)!;
        n.vx += (c.cx - n.x) * 0.03;
        n.vy += (c.cy - n.y) * 0.03;
        n.vx *= 0.82;
        n.vy *= 0.82;
        n.x += n.vx;
        n.y += n.vy;
      }
    }

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const n of nodes) {
      const pad = n.r + 22;
      if (n.x - pad < minX) minX = n.x - pad;
      if (n.x + pad > maxX) maxX = n.x + pad;
      if (n.y - pad < minY) minY = n.y - pad;
      if (n.y + pad > maxY) maxY = n.y + pad;
    }
    const gw = Math.max(1, maxX - minX);
    const gh = Math.max(1, maxY - minY);
    const k = Math.min(1.25, Math.max(0.05, Math.min((W - 80) / gw, (H - 96) / gh)));
    const tx = W / 2 - ((minX + maxX) / 2) * k;
    const ty = H / 2 - ((minY + maxY) / 2) * k;

    return {
      simNodes: nodes,
      simEdges: edges,
      neighbors: adj,
      parentsOf: pMap,
      childrenOf: cMap,
      fitTransform: { x: tx, y: ty, k },
    };
  }, [graph, size.w, size.h]);

  useEffect(() => {
    setTransform(fitTransform);
  }, [fitTransform]);

  const byId = useMemo(
    () => new Map(simNodes.map((n) => [n.id, n])),
    [simNodes]
  );

  const focusId = selectedId ?? hoveredId;
  const focusNeighbors = focusId ? neighbors.get(focusId) : null;
  const focusNode = focusId ? byId.get(focusId) : null;

  const q = searchQuery.trim().toLowerCase();
  const hasSearchMatches = useMemo(() => {
    if (!q) return true;
    return simNodes.some(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        n.clanName.toLowerCase().includes(q)
    );
  }, [q, simNodes]);

  const { lineageNodes, lineageEdges } = useMemo(() => {
    const lNodes = new Set<string>();
    const lEdges = new Set<string>();
    if (!focusId) return { lineageNodes: lNodes, lineageEdges: lEdges };
    lNodes.add(focusId);

    // Walk upward to root ancestors
    const upQueue = [focusId];
    const seenUp = new Set<string>([focusId]);
    while (upQueue.length > 0) {
      const cur = upQueue.shift()!;
      for (const p of parentsOf.get(cur) || []) {
        lEdges.add(`${p}->${cur}`);
        lNodes.add(p);
        if (!seenUp.has(p)) {
          seenUp.add(p);
          upQueue.push(p);
        }
      }
    }

    // Walk downward to all descendants
    const downQueue = [focusId];
    const seenDown = new Set<string>([focusId]);
    while (downQueue.length > 0) {
      const cur = downQueue.shift()!;
      for (const c of childrenOf.get(cur) || []) {
        lEdges.add(`${cur}->${c}`);
        lNodes.add(c);
        if (!seenDown.has(c)) {
          seenDown.add(c);
          downQueue.push(c);
        }
      }
    }

    return { lineageNodes: lNodes, lineageEdges: lEdges };
  }, [focusId, parentsOf, childrenOf]);

  return (
    <div
      ref={wrapRef}
      className={
        isFullscreen
          ? "fixed inset-0 z-50 overflow-hidden bg-[#0f1411]"
          : "relative w-full rounded-2xl border border-[#263029] overflow-hidden bg-[#0f1411]"
      }
      style={{ height: isFullscreen ? "100vh" : 560 }}
      onWheel={(e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.1 : 0.91;
        setTransform((t) => ({
          ...t,
          k: Math.max(0.35, Math.min(3.5, t.k * factor)),
        }));
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        panRef.current = {
          active: true,
          startX: e.clientX,
          startY: e.clientY,
          origX: transform.x,
          origY: transform.y,
        };
      }}
      onPointerMove={(e) => {
        if (!panRef.current.active) return;
        setTransform((t) => ({
          ...t,
          x: panRef.current.origX + (e.clientX - panRef.current.startX),
          y: panRef.current.origY + (e.clientY - panRef.current.startY),
        }));
      }}
      onPointerUp={() => {
        panRef.current.active = false;
      }}
    >
      {/* Top-left search */}
      <div className="absolute left-3 top-3 z-20">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Find member..."
          className="w-36 sm:w-44 rounded-full border border-[#2d3a31] bg-[#17201a]/90 px-3 py-1.5 text-xs text-[#e8efe9] placeholder:text-[#7f9184] focus:border-[#38a17e] focus:outline-none"
        />
      </div>

      {/* Top-right controls */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() =>
            setTransform((t) => ({ ...t, k: Math.min(3.5, t.k * 1.25) }))
          }
          aria-label="Zoom in"
          className="rounded-full border border-[#2d3a31] bg-[#17201a]/90 px-2.5 py-1.5 text-xs font-bold text-[#d6e2d9] hover:bg-[#1f2b23] transition"
        >
          +
        </button>
        <button
          type="button"
          onClick={() =>
            setTransform((t) => ({ ...t, k: Math.max(0.05, t.k * 0.8) }))
          }
          aria-label="Zoom out"
          className="rounded-full border border-[#2d3a31] bg-[#17201a]/90 px-2.5 py-1.5 text-xs font-bold text-[#d6e2d9] hover:bg-[#1f2b23] transition"
        >
          −
        </button>
        <button
          type="button"
          onClick={() => setTransform(fitTransform)}
          className="rounded-full border border-[#2d3a31] bg-[#17201a]/90 px-3 py-1.5 text-xs font-semibold text-[#d6e2d9] hover:bg-[#1f2b23] transition"
        >
          Reset view
        </button>
        <button
          type="button"
          onClick={() => setIsFullscreen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#2d3a31] bg-[#17201a]/90 px-3 py-1.5 text-xs font-semibold text-[#d6e2d9] hover:bg-[#1f2b23] transition"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[15px]">
            {isFullscreen ? "close_fullscreen" : "open_in_full"}
          </span>
          {isFullscreen ? "Exit Fullscreen" : "Expand"}
        </button>
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute left-3 bottom-3 z-20 flex flex-wrap items-center gap-3 rounded-xl border border-[#263029] bg-[#141b16]/90 px-3 py-2 text-[11px] text-[#b8c7bc]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#38a17e]" />
          Blood link
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#d4a44a]" />
          Marriage
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#e06c75]" />
          Cross-clan bridge
        </span>
        <span className="text-[#7f9184]">· Scroll to zoom · Drag to pan</span>
      </div>

      {/* Zero Search Results */}
      {q && !hasSearchMatches && (
        <div className="absolute left-1/2 top-16 z-20 -translate-x-1/2 flex items-center gap-3 rounded-xl border border-[#2d3a31] bg-[#17201a]/95 px-4 py-2.5 text-xs text-[#e8efe9] shadow-lg">
          <span>No matching members for &ldquo;{searchQuery.trim()}&rdquo;</span>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="rounded-full bg-[#38a17e] px-2.5 py-1 text-[11px] font-bold text-[#0f1411] hover:bg-[#46b891] transition"
          >
            Clear
          </button>
        </div>
      )}

      {/* Selected / hovered info */}
      {focusNode && (
        <div className="pointer-events-none absolute left-3 top-3 z-20 rounded-xl border border-[#2d3a31] bg-[#17201a]/95 px-3 py-2 text-xs text-[#e8efe9] shadow-lg">
          <p className="font-bold">
            {focusNode.label} {focusNode.isFounder ? "· Founder" : ""}
          </p>
          <p className="text-[11px] text-[#9ab0a0]">
            {focusNode.clanName} · {focusNeighbors?.size || 0} direct links
          </p>
          {focusNode.isBridge ? (
            <p
              className={`mt-1 max-w-[16rem] text-[11px] font-semibold ${
                focusNode.matchState === "confirmed"
                  ? "text-[#e9a0a7]"
                  : "text-[#d4a44a]"
              }`}
            >
              {focusNode.matchState === "confirmed"
                ? `Shared member — confirmed link between ${focusNode.clans.map((c) => c.name).join(" and ")}`
                : `Possible shared member — same full name and birth year in ${focusNode.clans.map((c) => c.name).join(" and ")}. Not yet confirmed by both families.`}
            </p>
          ) : null}
        </div>
      )}

      <svg className="w-full h-full block cursor-grab active:cursor-grabbing">
        <defs>
          {simNodes
            .filter((n) => (n.isFounder || n.isBridge) && n.photoUrl)
            .map((n) => (
              <clipPath id={`obs-clip-${n.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`} key={n.id}>
                <circle r={n.r - 2} />
              </clipPath>
            ))}
        </defs>

        <g transform={`translate(${transform.x} ${transform.y}) scale(${transform.k})`}>
          {/* Edges */}
          {simEdges.map((e, i) => {
            const a = byId.get(e.source);
            const b = byId.get(e.target);
            if (!a || !b) return null;
            const isLineageEdge =
              e.kind === "blood" && lineageEdges.has(`${e.source}->${e.target}`);
            const active =
              !focusId ||
              isLineageEdge ||
              e.source === focusId ||
              e.target === focusId;
            const stroke =
              e.kind === "bridge"
                ? "#e06c75"
                : e.kind === "marriage"
                ? "#d4a44a"
                : "#38a17e";
            return (
              <line
                key={i}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={stroke}
                strokeWidth={e.kind === "bridge" ? 2.6 : 1.8}
                strokeOpacity={active ? (e.kind === "bridge" ? 0.95 : 0.78) : 0.14}
              />
            );
          })}

          {/* Nodes */}
          {simNodes.map((n) => {
            const q = searchQuery.trim().toLowerCase();
            const matchesSearch = q
              ? n.label.toLowerCase().includes(q) ||
                n.clanName.toLowerCase().includes(q)
              : false;
            const isFocus = n.id === focusId;
            const isNeighbor = focusNeighbors?.has(n.id);
            const isAncestor = lineageNodes.has(n.id);
            const active = q
              ? matchesSearch
              : !focusId || isFocus || isNeighbor || isAncestor;
            const isHome = n.clanSlug === homeSlug;
            const clipId = `obs-clip-${n.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

            return (
              <g
                key={n.id}
                transform={`translate(${n.x} ${n.y})`}
                opacity={active ? 1 : 0.18}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(n.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedId((prev) => (prev === n.id ? null : n.id));
                }}
              >
                {n.isFounder || n.isBridge ? (
                  <>
                    <circle
                      r={n.r + 3}
                      fill="none"
                      stroke={
                        n.isBridge && !n.isFounder
                          ? "#e06c75"
                          : isHome
                          ? "#38a17e"
                          : n.accent || "#d4a44a"
                      }
                      strokeWidth={2}
                      strokeOpacity={0.9}
                      strokeDasharray={
                        n.isBridge && !n.isFounder && n.matchState === "possible"
                          ? "3 2.5"
                          : undefined
                      }
                    />
                    {/* a shared member sits in two clans, so it wears a second ring */}
                    {n.isBridge && !n.isFounder ? (
                      <circle
                        r={n.r + 7}
                        fill="none"
                        stroke="#e06c75"
                        strokeWidth={1}
                        strokeOpacity={0.45}
                      />
                    ) : null}
                    <circle r={n.r} fill="#18221b" />
                    {n.photoUrl ? (
                      <image
                        href={n.photoUrl}
                        x={-(n.r - 2)}
                        y={-(n.r - 2)}
                        width={(n.r - 2) * 2}
                        height={(n.r - 2) * 2}
                        clipPath={`url(#${clipId})`}
                        preserveAspectRatio="xMidYMid slice"
                      />
                    ) : (
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={n.isFounder ? 12 : 10}
                        fontWeight="700"
                        fill="#e8efe9"
                      >
                        {n.initial}
                      </text>
                    )}
                  </>
                ) : (
                  <circle
                    r={n.r}
                    fill={isHome ? "#38a17e" : n.accent || "#8fb39b"}
                    stroke="#0f1411"
                    strokeWidth={1.5}
                  />
                )}

                {(n.isFounder || n.isBridge || matchesSearch || isFocus || isNeighbor || isAncestor || transform.k > 1.35) && (
                  <text
                    y={n.r + 12}
                    textAnchor="middle"
                    fontSize={n.isFounder || n.isBridge ? 11 : 9.5}
                    fontWeight={n.isFounder || n.isBridge ? "700" : "500"}
                    fill="#dce7df"
                  >
                    {n.label}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
