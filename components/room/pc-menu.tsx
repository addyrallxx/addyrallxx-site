/*
 * PC RGB lighting control panel ("big mod menu") for the 3D room hero.
 * Mounted by components/room/room-scene.tsx when the user clicks the desktop PC.
 * Calls onChange live (throttled to one call per animation frame) so the Three.js
 * room engine updates shader uniforms smoothly without flooding React or WebGL.
 */

"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ROOM } from "@/lib/content";
import {
  RGB_DEFAULT,
  RGB_MODES,
  RGB_PRESETS,
  type RgbMode,
  type RgbState,
  type RgbZone,
} from "@/lib/room/rgb-state";
import "./pc-menu.css";

const EXIT_MS = 260;

type SheetDragSample = { y: number; t: number };

/** Progressive rubber-band damping when pulling a bottom sheet upward past its open rest. */
function rubberbandUp(overshoot: number, height: number): number {
  const c = 0.22;
  return (overshoot * height * c) / (height + c * Math.abs(overshoot));
}

/** Apple-style exponential velocity projection for swipe-down dismissal. */
function projectSheetVelocity(vyPxPerSec: number, decel = 0.992): number {
  return ((vyPxPerSec / 1000) * decel) / (1 - decel);
}

/** Build a seamless four-stop linear gradient like a diffused COB LED strip. */
function cobGradient(colors: RgbState["colors"]): string {
  return `linear-gradient(90deg, ${colors[0]} 0%, ${colors[1]} 33.33%, ${colors[2]} 66.67%, ${colors[3]} 100%)`;
}

/** Build a doubled seamless loop gradient so translateX(-50%) wraps invisibly. */
function loopGradient(colors: RgbState["colors"]): string {
  return `linear-gradient(90deg, ${colors[0]} 0%, ${colors[1]} 12.5%, ${colors[2]} 25%, ${colors[3]} 37.5%, ${colors[0]} 50%, ${colors[1]} 62.5%, ${colors[2]} 75%, ${colors[3]} 87.5%, ${colors[0]} 100%)`;
}

/** Compute CSS animation duration in seconds from the 0..2 speed setting. */
function modeDuration(mode: RgbMode, speed: number): string {
  if (speed <= 0.01) return "0s";
  const base = mode === "flow" ? 4.2 : mode === "comet" ? 2.6 : mode === "pulse" ? 1.5 : 3.2;
  return `${(base / speed).toFixed(2)}s`;
}

/** Format a 0..2 multiplier value for speed and fan readouts. */
function formatMultiplier(v: number): string {
  return `${v.toFixed(1)}x`;
}

/** Format a 0..1 fraction as an integer percentage. */
function formatPercent(v: number): string {
  return `${Math.round(v * 100)}%`;
}

/** Return the representative colour for a zone in the case line diagram. */
function zoneColor(zone: RgbZone, state: RgbState): string {
  if (!state.on || !state.zones[zone]) return "rgba(190, 207, 212, 0.28)";
  switch (zone) {
    case "fans":
      return state.colors[0];
    case "ram":
      return state.colors[1];
    case "gpu":
      return state.colors[2];
    case "strips":
      return state.colors[0];
    case "case":
      return state.colors[3];
  }
}

/** Interactive PC lighting panel with presets, modes, colour wells, sliders and case zone diagram. */
export function PcMenu(p: {
  state: RgbState;
  onChange: (next: RgbState) => void;
  onClose: () => void;
}) {
  const { state, onChange, onClose } = p;
  const [closing, setClosing] = useState(false);
  const [draggingSlider, setDraggingSlider] = useState<string | null>(null);

  const panelRef = useRef<HTMLElement>(null);
  const modeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onChangeRef = useRef(onChange);
  const onCloseRef = useRef(onClose);
  const latestStateRef = useRef(state);
  const pendingStateRef = useRef<RgbState | null>(null);
  const rafRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const sheetSpringRef = useRef<number | null>(null);
  const sheetDragRef = useRef<{
    pointerId: number;
    startY: number;
    active: boolean;
    currentY: number;
    samples: SheetDragSample[];
  } | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
    onCloseRef.current = onClose;
    latestStateRef.current = state;
  }, [onChange, onClose, state]);

  /** Throttle live onChange emissions to at most once per animation frame. */
  const emit = useCallback((updater: (prev: RgbState) => RgbState) => {
    const base = pendingStateRef.current ?? latestStateRef.current;
    const next = updater(base);
    pendingStateRef.current = next;

    if (rafRef.current === null) {
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const flushed = pendingStateRef.current;
        pendingStateRef.current = null;
        if (flushed) {
          onChangeRef.current(flushed);
        }
      });
    }
  }, []);

  /** Play the 260ms exit transition (or close immediately under reduced motion). */
  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      onCloseRef.current();
      return;
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, EXIT_MS);
  }, [closing]);

  // Move focus into the panel on open and clean up pending timers on unmount.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      if (sheetSpringRef.current !== null) window.cancelAnimationFrame(sheetSpringRef.current);
    };
  }, []);

  /** Begin tracking a downward sheet drag on phones from the grab handle or header. */
  function onSheetPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (window.innerWidth > 719) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (closing) return;

    if (sheetSpringRef.current !== null) {
      window.cancelAnimationFrame(sheetSpringRef.current);
      sheetSpringRef.current = null;
    }

    sheetDragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      active: false,
      currentY: 0,
      samples: [{ y: 0, t: performance.now() }],
    };
  }

  /** Track the phone bottom sheet 1:1 with the finger using direct transform writes. */
  function onSheetPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = sheetDragRef.current;
    const panel = panelRef.current;
    if (!drag || !panel || drag.pointerId !== event.pointerId) return;

    const rawDy = event.clientY - drag.startY;
    if (!drag.active) {
      if (Math.abs(rawDy) < 8) return;
      drag.active = true;
      panel.style.transition = "none";
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events may not carry a capturable pointer id.
      }
    }

    const height = panel.clientHeight || window.innerHeight * 0.58;
    const dy = rawDy < 0 ? rubberbandUp(rawDy, height) : rawDy;
    drag.currentY = dy;
    panel.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;

    const now = performance.now();
    drag.samples.push({ y: dy, t: now });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 90) {
      drag.samples.shift();
    }
  }

  /** Hand off release velocity to dismiss the phone sheet or spring it back smoothly. */
  function onSheetPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = sheetDragRef.current;
    const panel = panelRef.current;
    if (!drag || !panel || drag.pointerId !== event.pointerId) return;
    sheetDragRef.current = null;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!drag.active) return;

    let vy = 0;
    if (drag.samples.length >= 2) {
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const dtMs = Math.max(8, last.t - first.t);
      vy = Math.max(-2400, Math.min(3200, ((last.y - first.y) / dtMs) * 1000));
    }

    const height = panel.clientHeight || window.innerHeight * 0.58;
    const projected = drag.currentY + projectSheetVelocity(vy, 0.992);
    const shouldDismiss = projected > height * 0.28 || vy > 420;

    if (shouldDismiss) {
      setClosing(true);
      const remaining = Math.max(1, height - drag.currentY);
      const speed = Math.max(750, vy);
      const duration = Math.max(130, Math.min(260, Math.round((remaining / speed) * 1000)));
      const anim = panel.animate(
        [
          { transform: `translate3d(0, ${drag.currentY.toFixed(1)}px, 0)`, opacity: 1 },
          { transform: `translate3d(0, ${height}px, 0)`, opacity: 0.92 },
        ],
        { duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
      );
      anim.onfinish = () => {
        onCloseRef.current();
      };
      return;
    }

    let y = drag.currentY;
    let v = vy;
    let lastMs = performance.now();
    const omega = (2 * Math.PI) / 0.34;
    const stiffness = omega * omega;
    const damping = 2 * omega;

    const step = (nowMs: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const accel = -stiffness * y - damping * v;
      v += accel * dt;
      y += v * dt;

      if (Math.abs(y) < 0.5 && Math.abs(v) < 8) {
        sheetSpringRef.current = null;
        panel.style.transform = "";
        panel.style.transition = "";
        return;
      }
      panel.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      sheetSpringRef.current = window.requestAnimationFrame(step);
    };
    sheetSpringRef.current = window.requestAnimationFrame(step);
  }

  // Close on Escape from anywhere while the panel is open.
  useEffect(() => {
    function onKeyDown(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestClose]);

  /** Toggle master lighting power. */
  function togglePower() {
    emit((prev) => ({ ...prev, on: !prev.on }));
  }

  /** Apply a preset template (four colours, mode and default speed). */
  function selectPreset(id: string) {
    const found = RGB_PRESETS.find((item) => item.id === id);
    if (!found) return;
    emit((prev) => ({
      ...prev,
      preset: found.id,
      colors: [...found.colors] as RgbState["colors"],
      mode: found.mode,
      speed: found.speed,
    }));
  }

  /** Select a motion mode. */
  function selectMode(mode: RgbMode) {
    emit((prev) => ({ ...prev, mode }));
  }

  /** Support arrow, Home and End navigation inside the mode segmented control. */
  function onModeKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      nextIndex = (index + 1) % RGB_MODES.length;
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      nextIndex = (index - 1 + RGB_MODES.length) % RGB_MODES.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = RGB_MODES.length - 1;
    }

    if (nextIndex === null) return;
    e.preventDefault();
    selectMode(RGB_MODES[nextIndex]);
    modeRefs.current[nextIndex]?.focus();
  }

  /** Update one of the four colour stops and mark preset as custom. */
  function updateColor(index: number, value: string) {
    emit((prev) => {
      const nextColors = [...prev.colors] as RgbState["colors"];
      nextColors[index] = value;
      return { ...prev, preset: "custom", colors: nextColors };
    });
  }

  /** Toggle a single hardware lighting zone. */
  function toggleZone(zone: RgbZone) {
    emit((prev) => ({
      ...prev,
      zones: { ...prev.zones, [zone]: !prev.zones[zone] },
    }));
  }

  /** Restore the default lighting configuration. */
  function resetAll() {
    emit(() => ({
      ...RGB_DEFAULT,
      colors: [...RGB_DEFAULT.colors] as RgbState["colors"],
      zones: { ...RGB_DEFAULT.zones },
    }));
  }

  const activeModeIndex = Math.max(0, RGB_MODES.indexOf(state.mode));
  const previewOpacity = state.on ? 0.22 + 0.78 * state.brightness : 0.14;
  const previewPaused = !state.on || state.speed <= 0.01;
  const previewBg =
    state.mode === "flow" || state.mode === "comet"
      ? loopGradient(state.colors)
      : cobGradient(state.colors);

  const caseLit = state.on && state.zones.case;
  const fansStroke = zoneColor("fans", state);
  const ramStroke = zoneColor("ram", state);
  const gpuStroke = zoneColor("gpu", state);
  const stripsStroke = zoneColor("strips", state);
  const caseStroke = zoneColor("case", state);

  return (
    <aside
      ref={panelRef}
      className="pc-menu"
      role="dialog"
      aria-modal="false"
      aria-labelledby="pc-menu-title"
      tabIndex={-1}
      data-closing={closing ? "true" : "false"}
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
    >
      <div
        className="pc-menu-drag-zone"
        onPointerDown={onSheetPointerDown}
        onPointerMove={onSheetPointerMove}
        onPointerUp={onSheetPointerEnd}
        onPointerCancel={onSheetPointerEnd}
      >
        <div className="pc-menu-handle" aria-hidden="true" />

        <header className="pc-menu-header">
          <h2 id="pc-menu-title" className="pc-menu-title">
            {ROOM.rgb.title}
          </h2>

          <div className="pc-menu-header-actions">
            <button
              type="button"
              role="switch"
              aria-checked={state.on}
              aria-label={ROOM.rgb.power}
              className="pc-menu-power"
              onClick={togglePower}
            >
              <span>{ROOM.rgb.power}</span>
              <span className="pc-menu-switch-track" aria-hidden="true">
                <span className="pc-menu-switch-thumb" />
              </span>
            </button>

            <button
              type="button"
              className="pc-menu-close"
              aria-label={ROOM.close}
              onClick={requestClose}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              </svg>
            </button>
          </div>
        </header>
      </div>

      <div
        className="pc-menu-scroll"
        data-power={state.on ? "on" : "off"}
        data-lenis-prevent
      >
        {/* Scene presets */}
        <section
          className="pc-menu-section pc-menu-controls-dim"
          style={{ "--stagger": 0 } as React.CSSProperties}
          aria-labelledby="pc-menu-presets-label"
        >
          <div className="pc-menu-label-row">
            <span id="pc-menu-presets-label" className="pc-menu-label">
              {ROOM.rgb.presets}
            </span>
          </div>

          <div className="pc-menu-presets">
            {RGB_PRESETS.map((preset) => {
              const selected = state.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className="pc-menu-preset"
                  aria-pressed={selected}
                  onClick={() => selectPreset(preset.id)}
                >
                  <span
                    className="pc-menu-swatch"
                    style={{ background: cobGradient(preset.colors) }}
                    aria-hidden="true"
                  />
                  <span className="pc-menu-preset-name">{preset.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Motion mode segmented control */}
        <section
          className="pc-menu-section pc-menu-controls-dim"
          style={{ "--stagger": 1 } as React.CSSProperties}
          aria-labelledby="pc-menu-mode-label"
        >
          <div className="pc-menu-label-row">
            <span id="pc-menu-mode-label" className="pc-menu-label">
              {ROOM.rgb.mode}
            </span>
          </div>

          <div
            className="pc-menu-segment"
            role="radiogroup"
            aria-labelledby="pc-menu-mode-label"
          >
            <span
              className="pc-menu-segment-thumb"
              style={{ transform: `translate3d(${activeModeIndex * 100}%, 0, 0)` }}
              aria-hidden="true"
            />
            {RGB_MODES.map((mode, idx) => {
              const checked = state.mode === mode;
              return (
                <button
                  key={mode}
                  ref={(el) => {
                    modeRefs.current[idx] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  tabIndex={checked ? 0 : -1}
                  className="pc-menu-segment-btn"
                  onClick={() => selectMode(mode)}
                  onKeyDown={(e) => onModeKeyDown(e, idx)}
                >
                  {ROOM.rgb.modes[mode]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Live gradient preview bar + four colour wells */}
        <section
          className="pc-menu-section pc-menu-controls-dim"
          style={{ "--stagger": 2 } as React.CSSProperties}
          aria-labelledby="pc-menu-colours-label"
        >
          <div className="pc-menu-label-row">
            <span id="pc-menu-colours-label" className="pc-menu-label">
              {ROOM.rgb.colours}
            </span>
          </div>

          <div className="pc-menu-preview" aria-hidden="true">
            <div
              className="pc-menu-preview-strip"
              data-mode={state.mode}
              data-paused={previewPaused ? "true" : "false"}
              style={{
                background: previewBg,
                opacity: previewOpacity,
                animationDuration: modeDuration(state.mode, state.speed),
              }}
            />
          </div>

          <div className="pc-menu-wells">
            {state.colors.map((hex, i) => (
              <div key={i} className="pc-menu-well-item">
                <div className="pc-menu-well">
                  <span
                    className="pc-menu-well-fill"
                    style={{ backgroundColor: hex }}
                    aria-hidden="true"
                  />
                  <input
                    type="color"
                    className="pc-menu-well-input"
                    value={hex}
                    aria-label={`${ROOM.rgb.colours} ${i + 1}`}
                    onInput={(e) => updateColor(i, e.currentTarget.value)}
                    onChange={(e) => updateColor(i, e.currentTarget.value)}
                  />
                </div>
                <span className="pc-menu-well-hex">{hex}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Sliders: speed, brightness, fan speed */}
        <section
          className="pc-menu-section pc-menu-controls-dim"
          style={{ "--stagger": 3 } as React.CSSProperties}
        >
          <div className="pc-menu-sliders">
            {/* Speed */}
            <div
              className="pc-menu-slider-row"
              data-dragging={draggingSlider === "speed" ? "true" : "false"}
            >
              <div className="pc-menu-slider-head">
                <label htmlFor="pcm-speed" className="pc-menu-slider-label">
                  {ROOM.rgb.speed}
                </label>
                <span className="pc-menu-slider-val">{formatMultiplier(state.speed)}</span>
              </div>
              <div className="pc-menu-range-wrap">
                <div className="pc-menu-range-track" aria-hidden="true">
                  <div
                    className="pc-menu-range-fill"
                    style={{ transform: `scaleX(${state.speed / 2})` }}
                  />
                </div>
                <input
                  id="pcm-speed"
                  type="range"
                  className="pc-menu-range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={state.speed}
                  onPointerDown={() => setDraggingSlider("speed")}
                  onPointerUp={() => setDraggingSlider(null)}
                  onBlur={() => setDraggingSlider(null)}
                  onInput={(e) => {
                    const v = Number(e.currentTarget.value);
                    emit((prev) => ({ ...prev, speed: v }));
                  }}
                  onChange={(e) => {
                    const v = Number(e.currentTarget.value);
                    emit((prev) => ({ ...prev, speed: v }));
                  }}
                />
              </div>
            </div>

            {/* Brightness */}
            <div
              className="pc-menu-slider-row"
              data-dragging={draggingSlider === "brightness" ? "true" : "false"}
            >
              <div className="pc-menu-slider-head">
                <label htmlFor="pcm-brightness" className="pc-menu-slider-label">
                  {ROOM.rgb.brightness}
                </label>
                <span className="pc-menu-slider-val">{formatPercent(state.brightness)}</span>
              </div>
              <div className="pc-menu-range-wrap">
                <div className="pc-menu-range-track" aria-hidden="true">
                  <div
                    className="pc-menu-range-fill"
                    style={{ transform: `scaleX(${state.brightness})` }}
                  />
                </div>
                <input
                  id="pcm-brightness"
                  type="range"
                  className="pc-menu-range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={state.brightness}
                  onPointerDown={() => setDraggingSlider("brightness")}
                  onPointerUp={() => setDraggingSlider(null)}
                  onBlur={() => setDraggingSlider(null)}
                  onInput={(e) => {
                    const v = Number(e.currentTarget.value);
                    emit((prev) => ({ ...prev, brightness: v }));
                  }}
                  onChange={(e) => {
                    const v = Number(e.currentTarget.value);
                    emit((prev) => ({ ...prev, brightness: v }));
                  }}
                />
              </div>
            </div>

            {/* Fan speed */}
            <div
              className="pc-menu-slider-row"
              data-dragging={draggingSlider === "fans" ? "true" : "false"}
            >
              <div className="pc-menu-slider-head">
                <label htmlFor="pcm-fans" className="pc-menu-slider-label">
                  {ROOM.rgb.fans}
                </label>
                <span className="pc-menu-slider-val">{formatMultiplier(state.fanSpeed)}</span>
              </div>
              <div className="pc-menu-range-wrap">
                <div className="pc-menu-range-track" aria-hidden="true">
                  <div
                    className="pc-menu-range-fill"
                    style={{ transform: `scaleX(${state.fanSpeed / 2})` }}
                  />
                </div>
                <input
                  id="pcm-fans"
                  type="range"
                  className="pc-menu-range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={state.fanSpeed}
                  onPointerDown={() => setDraggingSlider("fans")}
                  onPointerUp={() => setDraggingSlider(null)}
                  onBlur={() => setDraggingSlider(null)}
                  onInput={(e) => {
                    const v = Number(e.currentTarget.value);
                    emit((prev) => ({ ...prev, fanSpeed: v }));
                  }}
                  onChange={(e) => {
                    const v = Number(e.currentTarget.value);
                    emit((prev) => ({ ...prev, fanSpeed: v }));
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Interactive PC case line diagram for the 5 lighting zones */}
        <section
          className="pc-menu-section pc-menu-controls-dim"
          style={{ "--stagger": 4 } as React.CSSProperties}
          aria-labelledby="pc-menu-parts-label"
        >
          <div className="pc-menu-label-row">
            <span id="pc-menu-parts-label" className="pc-menu-label">
              {ROOM.rgb.parts}
            </span>
          </div>

          <div
            className="pc-menu-case"
            style={{ borderColor: caseLit ? caseStroke : undefined }}
          >
            {/* Top chassis edge toggle */}
            <button
              type="button"
              className="pc-menu-zone pc-menu-zone-case"
              aria-pressed={state.zones.case}
              style={{ borderColor: caseLit ? caseStroke : undefined }}
              onClick={() => toggleZone("case")}
            >
              <span className="pc-menu-zone-label">{ROOM.rgb.zones.case}</span>
              <svg
                className="pc-menu-zone-svg"
                width="96"
                height="14"
                viewBox="0 0 96 14"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="1"
                  y="2"
                  width="94"
                  height="10"
                  rx="3"
                  stroke={caseStroke}
                  strokeWidth="1.5"
                />
                <line
                  x1="10"
                  y1="7"
                  x2="86"
                  y2="7"
                  stroke={caseStroke}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </button>

            <div className="pc-menu-case-grid">
              <div className="pc-menu-case-left">
                <div className="pc-menu-case-top-row">
                  {/* Memory (RAM) */}
                  <button
                    type="button"
                    className="pc-menu-zone pc-menu-zone-ram"
                    aria-pressed={state.zones.ram}
                    style={{
                      borderColor: state.on && state.zones.ram ? ramStroke : undefined,
                    }}
                    onClick={() => toggleZone("ram")}
                  >
                    <svg
                      className="pc-menu-zone-svg"
                      width="36"
                      height="32"
                      viewBox="0 0 36 32"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect x="2" y="2" width="5" height="28" rx="1.5" stroke={ramStroke} strokeWidth="1.5" />
                      <rect x="11" y="2" width="5" height="28" rx="1.5" stroke={ramStroke} strokeWidth="1.5" />
                      <rect x="20" y="2" width="5" height="28" rx="1.5" stroke={ramStroke} strokeWidth="1.5" />
                      <rect x="29" y="2" width="5" height="28" rx="1.5" stroke={ramStroke} strokeWidth="1.5" />
                    </svg>
                    <span className="pc-menu-zone-label">{ROOM.rgb.zones.ram}</span>
                  </button>

                  {/* Cables and strips */}
                  <button
                    type="button"
                    className="pc-menu-zone pc-menu-zone-strips"
                    aria-pressed={state.zones.strips}
                    style={{
                      borderColor: state.on && state.zones.strips ? stripsStroke : undefined,
                    }}
                    onClick={() => toggleZone("strips")}
                  >
                    <svg
                      className="pc-menu-zone-svg"
                      width="44"
                      height="32"
                      viewBox="0 0 44 32"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="M3 6C16 6 16 14 29 14H41"
                        stroke={stripsStroke}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                      <path
                        d="M3 14C16 14 16 20 29 20H41"
                        stroke={stripsStroke}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                      <path
                        d="M3 22C16 22 16 26 29 26H41"
                        stroke={stripsStroke}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                    <span className="pc-menu-zone-label">{ROOM.rgb.zones.strips}</span>
                  </button>
                </div>

                {/* Graphics card (GPU) */}
                <button
                  type="button"
                  className="pc-menu-zone pc-menu-zone-gpu"
                  aria-pressed={state.zones.gpu}
                  style={{
                    borderColor: state.on && state.zones.gpu ? gpuStroke : undefined,
                  }}
                  onClick={() => toggleZone("gpu")}
                >
                  <span className="pc-menu-zone-label">{ROOM.rgb.zones.gpu}</span>
                  <svg
                    className="pc-menu-zone-svg"
                    width="88"
                    height="30"
                    viewBox="0 0 88 30"
                    fill="none"
                    aria-hidden="true"
                  >
                    <rect x="1.5" y="2" width="85" height="26" rx="4" stroke={gpuStroke} strokeWidth="1.5" />
                    <circle cx="24" cy="15" r="7" stroke={gpuStroke} strokeWidth="1.4" />
                    <circle cx="52" cy="15" r="7" stroke={gpuStroke} strokeWidth="1.4" />
                    <line x1="68" y1="8" x2="80" y2="8" stroke={gpuStroke} strokeWidth="1.6" strokeLinecap="round" />
                    <line x1="68" y1="15" x2="80" y2="15" stroke={gpuStroke} strokeWidth="1.6" strokeLinecap="round" />
                    <line x1="68" y1="22" x2="80" y2="22" stroke={gpuStroke} strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                </button>
              </div>

              {/* Front intake fans column */}
              <button
                type="button"
                className="pc-menu-zone pc-menu-zone-fans"
                aria-pressed={state.zones.fans}
                style={{
                  borderColor: state.on && state.zones.fans ? fansStroke : undefined,
                }}
                onClick={() => toggleZone("fans")}
              >
                <svg
                  className="pc-menu-zone-svg"
                  width="36"
                  height="104"
                  viewBox="0 0 36 104"
                  fill="none"
                  aria-hidden="true"
                >
                  {[18, 52, 86].map((cy) => (
                    <g key={cy}>
                      <circle cx="18" cy={cy} r="13" stroke={fansStroke} strokeWidth="1.5" />
                      <circle cx="18" cy={cy} r="3.5" stroke={fansStroke} strokeWidth="1.4" />
                      <path
                        d={`M18 ${cy - 12}V${cy - 4}M18 ${cy + 4}V${cy + 12}M6 ${cy}H14M22 ${cy}H30`}
                        stroke={fansStroke}
                        strokeWidth="1.2"
                        strokeLinecap="round"
                      />
                    </g>
                  ))}
                </svg>
                <span className="pc-menu-zone-label">{ROOM.rgb.zones.fans}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Reset */}
        <footer
          className="pc-menu-section pc-menu-footer"
          style={{ "--stagger": 5 } as React.CSSProperties}
        >
          <button type="button" className="pc-menu-reset" onClick={resetAll}>
            {ROOM.rgb.reset}
          </button>
        </footer>
      </div>
    </aside>
  );
}
