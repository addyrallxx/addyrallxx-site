/**
 * Dev-only client overlay that renders live agent cursors over edited sections.
 * Mount <SwarmOverlay /> once in app/layout.tsx; polls /api/swarm every 2 s.
 */
"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import { mapFileToTarget } from "./swarm-map";
import "./swarm.css";

const POLL_MS = 2000;
const FADE_MS = 30_000;
const REMOVE_MS = 32_000;
const OUTLINE_MS = 2000;
const MARGIN = 18;

interface Edit { file: string; mtimeMs: number; }
interface Box { left: number; top: number; width: number; height: number; }
interface Cursor {
  agent: string; color: string; fileName: string; mtimeMs: number;
  x: number; y: number; nextPickAt: number; offscreen: boolean;
  angle: number; fading: boolean; outline: Box | null; outlineUntil: number;
}

/** Picks a random visible point inside selector's rect, or clamps to the nearest edge. */
function pickPoint(selector: string) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const el = document.querySelector(selector) ?? document.querySelector("#main") ?? document.body;
  const r = el.getBoundingClientRect();
  const left = Math.max(0, r.left), top = Math.max(0, r.top);
  const right = Math.min(vw, r.right), bottom = Math.min(vh, r.bottom);
  if (right - left > 12 && bottom - top > 12) {
    const px = Math.min(28, (right - left) * 0.15), py = Math.min(24, (bottom - top) * 0.15);
    return {
      x: left + px + Math.random() * Math.max(1, right - left - px * 2),
      y: top + py + Math.random() * Math.max(1, bottom - top - py * 2),
      offscreen: false, angle: 0,
      rect: { left, top, width: right - left, height: bottom - top },
    };
  }
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const x = Math.min(vw - MARGIN, Math.max(MARGIN, cx));
  const y = Math.min(vh - MARGIN, Math.max(MARGIN, cy));
  return { x, y, offscreen: true, angle: Math.atan2(cy - y, cx - x) * (180 / Math.PI), rect: null };
}

/** Active dev-only implementation keeping all React hooks unconditional. */
function SwarmOverlayClient() {
  const [cursors, setCursors] = useState<Cursor[]>([]);
  const mapRef = useRef<Map<string, Cursor>>(new Map());

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    /** Polls /api/swarm and updates state only when edits, hops, outlines, or fades change. */
    async function tick() {
      if (!active || document.hidden) return;
      try {
        const res = await fetch("/api/swarm", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { now: number; edits: Edit[] };
        const now = Date.now();
        const latest = new Map<string, { edit: Edit; selector: string; color: string }>();
        for (const edit of data.edits) {
          const t = mapFileToTarget(edit.file);
          const prev = latest.get(t.agent);
          if (!prev || edit.mtimeMs > prev.edit.mtimeMs) latest.set(t.agent, { edit, selector: t.sectionSelector, color: t.color });
        }
        const next = mapRef.current;
        let changed = false;
        for (const [agent, info] of latest) {
          const age = data.now - info.edit.mtimeMs;
          if (age > REMOVE_MS) continue;
          const prev = next.get(agent);
          const isNew = !prev || info.edit.mtimeMs > prev.mtimeMs;
          const repick = isNew || now >= prev.nextPickAt;
          const fileName = info.edit.file.split("/").pop() ?? info.edit.file;
          const fading = age >= FADE_MS;
          if (!prev || repick || fading !== prev.fading || fileName !== prev.fileName) {
            const pt = repick ? pickPoint(info.selector) : null;
            next.set(agent, {
              agent, color: info.color, fileName, mtimeMs: info.edit.mtimeMs,
              x: pt ? pt.x : prev!.x, y: pt ? pt.y : prev!.y,
              nextPickAt: pt ? now + 4000 + Math.random() * 3000 : prev!.nextPickAt,
              offscreen: pt ? pt.offscreen : prev!.offscreen,
              angle: pt ? pt.angle : prev!.angle, fading,
              outline: isNew ? (pt?.rect ?? null) : (prev && now < prev.outlineUntil ? prev.outline : null),
              outlineUntil: isNew ? now + OUTLINE_MS : (prev?.outlineUntil ?? 0),
            });
            changed = true;
          }
        }
        for (const [agent, c] of next) {
          const age = data.now - c.mtimeMs;
          if (age > REMOVE_MS) { next.delete(agent); changed = true; }
          else if (c.outline && now >= c.outlineUntil) { next.set(agent, { ...c, outline: null }); changed = true; }
          else if (!c.fading && age >= FADE_MS) { next.set(agent, { ...c, fading: true }); changed = true; }
        }
        if (changed && active) setCursors(Array.from(next.values()));
      } catch { /* Ignore transient dev reload fetch errors. */ }
    }

    const schedule = () => {
      window.clearInterval(timer);
      if (!document.hidden) { void tick(); timer = window.setInterval(() => void tick(), POLL_MS); }
    };
    document.addEventListener("visibilitychange", schedule);
    schedule();
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", schedule); };
  }, []);

  if (cursors.length === 0) return null;
  return (
    <div className="swarm-root" aria-hidden="true">
      {cursors.map((c) => (
        <div key={c.agent}>
          {c.outline && (
            <div className="swarm-outline" style={{ "--swarm-color": c.color, ...c.outline } as CSSProperties} />
          )}
          <div
            className="swarm-cursor"
            data-fading={c.fading ? "true" : "false"}
            style={{ "--swarm-color": c.color, transform: `translate3d(${c.x}px, ${c.y}px, 0)` } as CSSProperties}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" className="swarm-arrow">
              <path d="M2 1.5L15.5 7.8L9.1 9.6L7.3 16L2 1.5Z" fill={c.color} stroke="rgba(12,12,14,0.85)" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <span className="swarm-label">
              {c.agent}: {c.fileName}
              {c.offscreen && <span className="swarm-edge-arrow" style={{ transform: `rotate(${c.angle}deg)` }}>&#x279C;</span>}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Renders the live agent cursor overlay only during local development. */
export function SwarmOverlay() {
  if (process.env.NODE_ENV !== "development") return null;
  return <SwarmOverlayClient />;
}
