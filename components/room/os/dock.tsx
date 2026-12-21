"use client";
// Room OS dock with crisp SVG app icons and pointer-tracking spring magnification.
// Imported by room-os.tsx.

import { useEffect, useRef, useState } from "react";
import type { PointerEvent, RefObject } from "react";
import { ROOM } from "../../../lib/content";
import { stepSpring, type OsFrameLoop, type SpringState } from "./motion";
import { OS_STRINGS } from "./os-strings";
import type { WindowId } from "./windows";

export const DOCK_APPS: WindowId[] = ["projects", "terminal", "assistant"];

// Maximum icon scale under the pointer and horizontal influence radius in px.
const MAX_MAGNIFY = 1.32;
const INFLUENCE_RADIUS = 112;
const LIFT_PX = 14;

type DockProps = {
  openState: Record<WindowId, boolean>;
  activeWindow: WindowId | null;
  reducedMotion: boolean;
  entered: boolean;
  frameLoop: OsFrameLoop;
  onSelectApp: (id: WindowId) => void;
  onClose: () => void;
  closeButtonRef?: RefObject<HTMLButtonElement | null>;
  registerIconEl: (id: WindowId, el: HTMLButtonElement | null) => void;
};

// Renders crisp custom SVG icons for each app defined in OS_STRINGS.windows.
function AppIconSvg({ id }: { id: WindowId }) {
  if (id === "projects") {
    return (
      <svg className="ros-dock-svg" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
        <rect x="2" y="2" width="44" height="44" rx="11" fill="#2d2c34" stroke="rgba(230,236,238,0.18)" strokeWidth="1" />
        <rect x="9" y="10" width="30" height="12" rx="3" fill="#becfd4" fillOpacity="0.9" />
        <rect x="9" y="25" width="13.5" height="13" rx="3" fill="#becfd4" fillOpacity="0.45" />
        <rect x="25.5" y="25" width="13.5" height="13" rx="3" fill="#df855d" fillOpacity="0.92" />
      </svg>
    );
  }

  if (id === "terminal") {
    return (
      <svg className="ros-dock-svg" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
        <rect x="2" y="2" width="44" height="44" rx="11" fill="#1b1a20" stroke="rgba(230,236,238,0.18)" strokeWidth="1" />
        <path
          d="M13 18.5L20 24L13 29.5"
          fill="none"
          stroke="#e6ecee"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="23"
          y1="29.5"
          x2="34"
          y2="29.5"
          stroke="#becfd4"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg className="ros-dock-svg" viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
      <rect x="2" y="2" width="44" height="44" rx="11" fill="#26252d" stroke="rgba(230,236,238,0.18)" strokeWidth="1" />
      <circle cx="24" cy="24" r="14" fill="none" stroke="rgba(190,207,212,0.28)" strokeWidth="1.2" />
      <circle cx="24" cy="24" r="9.5" fill="none" stroke="rgba(190,207,212,0.45)" strokeWidth="1.2" strokeDasharray="2 3.5" />
      <path
        d="M24 10 A14 14 0 0 1 36.1 17"
        fill="none"
        stroke="#df855d"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="24" cy="24" r="4" fill="#e6ecee" />
    </svg>
  );
}

// macOS-class dock on desktop (spring magnification on hover, transforms only) and bottom bar on phones.
export function DesktopDock({
  openState,
  activeWindow,
  reducedMotion,
  entered,
  frameLoop,
  onSelectApp,
  onClose,
  closeButtonRef,
  registerIconEl,
}: DockProps) {
  const iconRefs = useRef<Record<WindowId, HTMLButtonElement | null>>({
    projects: null,
    terminal: null,
    assistant: null,
  });
  const glyphRefs = useRef<Record<WindowId, HTMLSpanElement | null>>({
    projects: null,
    terminal: null,
    assistant: null,
  });
  const springsRef = useRef<Record<WindowId, SpringState>>({
    projects: { value: 1, velocity: 0 },
    terminal: { value: 1, velocity: 0 },
    assistant: { value: 1, velocity: 0 },
  });
  const pointerXRef = useRef<number | null>(null);
  const centersRef = useRef<Record<WindowId, number>>({
    projects: 0,
    terminal: 0,
    assistant: 0,
  });
  const [hoveredId, setHoveredId] = useState<WindowId | null>(null);

  // Measure icon horizontal centres once on pointer enter so pointermove never forces layout reads.
  function measureCenters() {
    for (const id of DOCK_APPS) {
      const el = iconRefs.current[id];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      centersRef.current[id] = rect.left + rect.width * 0.5;
    }
  }

  // Schedules the shared rAF loop to drive all dock icon springs until settled.
  function kickDockSprings() {
    if (reducedMotion) return;
    frameLoop.schedule("dock-mag", (dtSec) => {
      const px = pointerXRef.current;
      let anyActive = false;

      for (const id of DOCK_APPS) {
        let target = 1;
        if (px !== null) {
          const dist = Math.abs(px - centersRef.current[id]);
          if (dist < INFLUENCE_RADIUS) {
            const norm = dist / INFLUENCE_RADIUS;
            const falloff = 0.5 * (1 + Math.cos(Math.PI * norm));
            target = 1 + (MAX_MAGNIFY - 1) * falloff;
          }
        }

        const spring = springsRef.current[id];
        const moving = stepSpring(spring, target, dtSec, 0.22, 0.92);
        if (moving) anyActive = true;

        const glyph = glyphRefs.current[id];
        if (glyph) {
          const s = spring.value;
          if (Math.abs(s - 1) < 0.001 && !moving) {
            glyph.style.transform = "";
          } else {
            const lift = -((s - 1) / (MAX_MAGNIFY - 1)) * LIFT_PX;
            glyph.style.transform = `translate3d(0, ${lift.toFixed(2)}px, 0) scale(${s.toFixed(4)})`;
          }
        }
      }

      return anyActive;
    });
  }

  // Cancel dock spring task on unmount or if reduced motion turns on.
  useEffect(() => {
    if (!reducedMotion) return;
    frameLoop.cancel("dock-mag");
    for (const id of DOCK_APPS) {
      springsRef.current[id] = { value: 1, velocity: 0 };
      const glyph = glyphRefs.current[id];
      if (glyph) glyph.style.transform = "";
    }
  }, [frameLoop, reducedMotion]);

  function handleDockPointerEnter(event: PointerEvent<HTMLElement>) {
    if (reducedMotion || event.pointerType !== "mouse") return;
    if (typeof window !== "undefined" && window.innerWidth <= 767) return;
    measureCenters();
    pointerXRef.current = event.clientX;
    kickDockSprings();
  }

  function handleDockPointerMove(event: PointerEvent<HTMLElement>) {
    if (reducedMotion || event.pointerType !== "mouse") return;
    if (typeof window !== "undefined" && window.innerWidth <= 767) return;
    pointerXRef.current = event.clientX;
    kickDockSprings();
  }

  function handleDockPointerLeave() {
    pointerXRef.current = null;
    setHoveredId(null);
    kickDockSprings();
  }

  return (
    <div className="ros-dock-wrap" data-entered={entered ? "true" : "false"}>
      <nav
        className="ros-dock"
        aria-label={OS_STRINGS.taskbarLabel}
        onPointerEnter={handleDockPointerEnter}
        onPointerMove={handleDockPointerMove}
        onPointerLeave={handleDockPointerLeave}
      >
        {DOCK_APPS.map((id) => {
          const isOpen = openState[id];
          const isActive = isOpen && activeWindow === id;
          const title = OS_STRINGS.windows[id];
          const actionVerb = isOpen ? OS_STRINGS.windowActions.hide : OS_STRINGS.windowActions.show;
          const ariaLabel = isActive
            ? `${actionVerb} ${title} ${OS_STRINGS.windowActions.focusSuffix}`
            : `${OS_STRINGS.windowActions.show} ${title} ${OS_STRINGS.windowActions.focusSuffix}`;

          return (
            <button
              key={id}
              ref={(el) => {
                iconRefs.current[id] = el;
                registerIconEl(id, el);
              }}
              type="button"
              className={isActive ? "ros-dock-item ros-dock-item--active" : "ros-dock-item"}
              aria-pressed={isOpen}
              aria-label={ariaLabel}
              onClick={() => onSelectApp(id)}
              onPointerEnter={() => setHoveredId(id)}
              onFocus={() => setHoveredId(id)}
              onBlur={() => setHoveredId((prev) => (prev === id ? null : prev))}
            >
              <span
                className={
                  hoveredId === id ? "ros-dock-tooltip ros-dock-tooltip--visible" : "ros-dock-tooltip"
                }
                aria-hidden="true"
              >
                {title}
              </span>
              <span
                ref={(el) => {
                  glyphRefs.current[id] = el;
                }}
                className="ros-dock-glyph"
              >
                <AppIconSvg id={id} />
              </span>
              <span className="ros-dock-label">{title}</span>
              <span
                className={isOpen ? "ros-dock-dot ros-dock-dot--open" : "ros-dock-dot"}
                aria-hidden="true"
              />
            </button>
          );
        })}
        {/* Thumb-reachable close button shown only on phones (< 720px) inside the safe-area bottom bar. */}
        <button
          ref={closeButtonRef}
          type="button"
          className="ros-dock-item ros-dock-close"
          aria-label={ROOM.back}
          onClick={onClose}
        >
          <span className="ros-dock-glyph" aria-hidden="true">
            <svg className="ros-dock-svg" viewBox="0 0 48 48" width="48" height="48">
              <rect x="2" y="2" width="44" height="44" rx="11" fill="#242329" stroke="#df855d" strokeWidth="1.5" />
              <path d="M17 17L31 31M31 17L17 31" stroke="#e6ecee" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="ros-dock-label">{ROOM.close}</span>
        </button>
      </nav>
    </div>
  );
}
