"use client";
// Room OS draggable window shell, seven-tile Projects gallery and offline Meridian Assistant window.
// Imported by room-os.tsx.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { PointerEvent, ReactNode, RefObject } from "react";
import { WORK, type Project } from "../../../lib/content";
import { WORK_MEDIA } from "../../../lib/work-media";
import {
  projectVelocity,
  rubberband,
  stepSpring,
  type OsFrameLoop,
  type SpringState,
} from "./motion";
import { OS_STRINGS } from "./os-strings";

export type WindowId = "projects" | "terminal" | "assistant";

export type WindowRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

type StageKey = "planned" | "building" | "review" | "done";

const STAGES: StageKey[] = ["planned", "building", "review", "done"];

// 8-second scripted offline loop; each lane advances through planned, building, review and done.
const DEMO_CYCLE_MS = 8000;
const DEMO_TICK_MS = 250;

// Threshold timestamps (in ms within the 8-second cycle) where each lane enters building, review and done.
const LANE_TIMELINE: Record<string, [number, number, number]> = {
  claude: [750, 2250, 3500],
  codex: [1750, 3750, 5250],
  gemini: [2500, 4750, 6250],
};

// Computes which stage index (0..3) a lane occupies at a given elapsed millisecond in the cycle.
function getLaneStageIndex(laneId: string, elapsedMs: number): number {
  const [buildAt, reviewAt, doneAt] = LANE_TIMELINE[laneId] ?? [1000, 3000, 5000];
  if (elapsedMs >= doneAt) return 3;
  if (elapsedMs >= reviewAt) return 2;
  if (elapsedMs >= buildAt) return 1;
  return 0;
}

// Clamps a window coordinate to keep the title bar reachable inside the desktop stage.
function clampBounds(
  x: number,
  y: number,
  width: number,
  stageW: number,
  stageH: number,
): { x: number; y: number } {
  const minVisible = 140;
  const minX = Math.min(0, -(width - minVisible));
  const maxX = Math.max(0, stageW - minVisible);
  const minY = 0;
  const maxY = Math.max(0, stageH - 52);
  return {
    x: Math.min(maxX, Math.max(minX, x)),
    y: Math.min(maxY, Math.max(minY, y)),
  };
}

// Applies progressive rubber-banding when dragged past the stage boundaries.
function applySoftBounds(
  rawX: number,
  rawY: number,
  width: number,
  stageW: number,
  stageH: number,
): { x: number; y: number } {
  const minVisible = 140;
  const minX = Math.min(0, -(width - minVisible));
  const maxX = Math.max(0, stageW - minVisible);
  const minY = 0;
  const maxY = Math.max(0, stageH - 52);

  let x = rawX;
  if (rawX < minX) x = minX + rubberband(rawX - minX, stageW, 0.32);
  else if (rawX > maxX) x = maxX + rubberband(rawX - maxX, stageW, 0.32);

  let y = rawY;
  if (rawY < minY) y = minY + rubberband(rawY - minY, stageH, 0.28);
  else if (rawY > maxY) y = maxY + rubberband(rawY - maxY, stageH, 0.28);

  return { x, y };
}

type DesktopWindowProps = {
  id: WindowId;
  title: string;
  initialRect: WindowRect;
  zIndex: number;
  isOpen: boolean;
  isActive: boolean;
  reducedMotion: boolean;
  frameLoop: OsFrameLoop;
  stageRef: RefObject<HTMLDivElement | null>;
  getDockOrigin: (id: WindowId, winX: number, winY: number) => { ox: number; oy: number };
  onFocus: (id: WindowId) => void;
  onHide: (id: WindowId) => void;
  children: ReactNode;
};

type DragSample = { x: number; y: number; t: number };

// Hardware-accelerated window with 1:1 pointer drag, momentum, soft bounds and dock-anchored open/minimise.
export function DesktopWindow({
  id,
  title,
  initialRect,
  zIndex,
  isOpen,
  isActive,
  reducedMotion,
  frameLoop,
  stageRef,
  getDockOrigin,
  onFocus,
  onHide,
  children,
}: DesktopWindowProps) {
  const posElRef = useRef<HTMLDivElement | null>(null);
  const shellElRef = useRef<HTMLElement | null>(null);
  const posRef = useRef<{ x: number; y: number }>({ x: initialRect.x, y: initialRect.y });
  const dragRef = useRef<{
    pointerId: number;
    grabOffsetX: number;
    grabOffsetY: number;
    stageW: number;
    stageH: number;
    samples: DragSample[];
  } | null>(null);

  // Sync transform-origin to this window's dock icon whenever open state changes so it opens/minimises from the dock.
  useEffect(() => {
    const shell = shellElRef.current;
    if (!shell) return;
    const { ox, oy } = getDockOrigin(id, posRef.current.x, posRef.current.y);
    shell.style.transformOrigin = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
  }, [getDockOrigin, id, isOpen]);

  // Cancel any active momentum spring on unmount.
  useEffect(() => {
    return () => {
      frameLoop.cancel(`win-momentum-${id}`);
    };
  }, [frameLoop, id]);

  // Writes window translation directly to the DOM without triggering React renders.
  function applyPosition(x: number, y: number) {
    posRef.current.x = x;
    posRef.current.y = y;
    const el = posElRef.current;
    if (el) {
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  // Starts 1:1 pointer tracking on desktop title-bar press and interrupts any active momentum.
  function handleHeaderPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    if (typeof window !== "undefined" && window.innerWidth <= 767) return;

    onFocus(id);
    frameLoop.cancel(`win-momentum-${id}`);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic pointer events have no active pointer id to capture.
    }

    const stage = stageRef.current;
    const stageW = stage ? stage.clientWidth : window.innerWidth;
    const stageH = stage ? stage.clientHeight : window.innerHeight - 104;
    const now = performance.now();

    dragRef.current = {
      pointerId: event.pointerId,
      grabOffsetX: event.clientX - posRef.current.x,
      grabOffsetY: event.clientY - posRef.current.y,
      stageW,
      stageH,
      samples: [{ x: posRef.current.x, y: posRef.current.y, t: now }],
    };
  }

  // Tracks the pointer 1:1 with soft rubber-band resistance past stage bounds.
  function handleHeaderPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const rawX = event.clientX - drag.grabOffsetX;
    const rawY = event.clientY - drag.grabOffsetY;
    const next = applySoftBounds(rawX, rawY, initialRect.width, drag.stageW, drag.stageH);
    applyPosition(next.x, next.y);

    const now = performance.now();
    drag.samples.push({ x: next.x, y: next.y, t: now });
    // Keep only the last 90 ms of pointer history for release velocity.
    while (drag.samples.length > 2 && now - drag.samples[0].t > 90) {
      drag.samples.shift();
    }
  }

  // Hands off release velocity to an independent X/Y spring toward the projected clamped landing point.
  function handleHeaderPointerUp(event: PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const currX = posRef.current.x;
    const currY = posRef.current.y;

    let vx = 0;
    let vy = 0;
    if (drag.samples.length >= 2) {
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const dtMs = Math.max(8, last.t - first.t);
      vx = Math.max(-2200, Math.min(2200, ((last.x - first.x) / dtMs) * 1000));
      vy = Math.max(-2200, Math.min(2200, ((last.y - first.y) / dtMs) * 1000));
    }

    if (reducedMotion) {
      const clamped = clampBounds(currX, currY, initialRect.width, drag.stageW, drag.stageH);
      applyPosition(Math.round(clamped.x), Math.round(clamped.y));
      return;
    }

    const projectedX = currX + projectVelocity(vx, 0.991);
    const projectedY = currY + projectVelocity(vy, 0.991);
    const target = clampBounds(projectedX, projectedY, initialRect.width, drag.stageW, drag.stageH);

    // Skip scheduling rAF if already resting inside bounds with negligible velocity.
    if (
      Math.abs(target.x - currX) < 0.5 &&
      Math.abs(target.y - currY) < 0.5 &&
      Math.hypot(vx, vy) < 12
    ) {
      applyPosition(Math.round(target.x), Math.round(target.y));
      return;
    }

    const springX: SpringState = { value: currX, velocity: vx };
    const springY: SpringState = { value: currY, velocity: vy };

    frameLoop.schedule(`win-momentum-${id}`, (dtSec) => {
      const mx = stepSpring(springX, target.x, dtSec, 0.34, 0.92);
      const my = stepSpring(springY, target.y, dtSec, 0.34, 0.92);
      const active = mx || my;
      if (active) {
        applyPosition(springX.value, springY.value);
      } else {
        applyPosition(Math.round(target.x), Math.round(target.y));
      }
      return active;
    });
  }

  const headingId = `ros-window-title-${id}`;

  return (
    <div
      ref={posElRef}
      className={isOpen ? "ros-window-pos ros-window-pos--open" : "ros-window-pos"}
      style={{
        width: initialRect.width,
        height: initialRect.height,
        zIndex,
        transform: `translate3d(${initialRect.x}px, ${initialRect.y}px, 0)`,
      }}
    >
      <section
        ref={shellElRef}
        aria-labelledby={headingId}
        aria-hidden={!isOpen}
        data-open={isOpen ? "true" : "false"}
        data-window={id}
        className={isActive ? "ros-window ros-window--active" : "ros-window"}
        onPointerDown={() => {
          if (isOpen) onFocus(id);
        }}
        onFocusCapture={() => {
          if (isOpen) onFocus(id);
        }}
      >
        <div
          className="ros-window-header"
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerUp}
        >
          <div className="ros-window-controls">
            <button
              type="button"
              className="ros-window-min-btn"
              tabIndex={isOpen ? 0 : -1}
              onClick={() => onHide(id)}
              aria-label={`${OS_STRINGS.windowActions.hide} ${title} ${OS_STRINGS.windowActions.focusSuffix}`}
            >
              <span className="ros-window-min-dot" aria-hidden="true" />
            </button>
          </div>
          <h2 id={headingId} className="ros-window-title">
            {title}
          </h2>
          <div className="ros-window-header-spacer" aria-hidden="true" />
        </div>
        <div className="ros-window-body">{children}</div>
      </section>
    </div>
  );
}

type ProjectTileProps = {
  project: Project;
  featured: boolean;
  eager: boolean;
  isOpen: boolean;
  reducedMotion: boolean;
  onOpenLink: () => void;
};

// Single large project tile with lazy poster image and hover-only muted video capture from frame 0.
function ProjectTile({
  project,
  featured,
  eager,
  isOpen,
  reducedMotion,
  onOpenLink,
}: ProjectTileProps) {
  const media = WORK_MEDIA[project.slug];
  // The Handled deck opens on black, which reads as a missing image in a gallery, so its tile shows the title card.
  const posterSrc = project.slug === "handled" ? "/work-media/handled-tile.webp" : media?.poster ?? project.images[0]?.src ?? "";
  const posterAlt = project.images[0]?.alt ?? project.name;
  const videoMp4 = media?.mp4 ?? media?.phone?.mp4;
  const videoWebm = media?.webm ?? media?.phone?.webm;
  const isPortraitVideo = !media?.mp4 && Boolean(media?.phone?.mp4);
  const slides = media?.kind === "slides" ? media.slides : undefined;

  const [hovered, setHovered] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Step through multi-screenshot slides (TotalTex Ops) only while hovered and motion is allowed.
  useEffect(() => {
    if (!hovered || reducedMotion || !slides || slides.length < 2) {
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % slides.length);
    }, 1400);
    return () => window.clearInterval(timer);
  }, [hovered, reducedMotion, slides]);

  // Start muted video playback cleanly from frame 0 whenever mounted on hover.
  useEffect(() => {
    if (!hovered || reducedMotion || !videoMp4) {
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  }, [hovered, reducedMotion, videoMp4]);

  const activePoster = slides && slides.length > 0 && isOpen && hovered && !reducedMotion ? slides[slideIndex] ?? posterSrc : posterSrc;

  return (
    <li className={featured ? "ros-tile-item ros-tile-item--featured" : "ros-tile-item"}>
      <Link
        href={`/work/${project.slug}`}
        className="ros-tile"
        tabIndex={isOpen ? 0 : -1}
        onClick={onOpenLink}
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") setHovered(true);
        }}
        onPointerLeave={() => { setHovered(false); setVideoReady(false); setSlideIndex(0); }}
        onFocus={() => setHovered(true)}
        onBlur={() => { setHovered(false); setVideoReady(false); setSlideIndex(0); }}
      >
        <div className="ros-tile-media">
          <img
            src={activePoster}
            alt={posterAlt}
            width={1280}
            height={800}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className="ros-tile-poster"
          />
          {isOpen && hovered && !reducedMotion && videoMp4 && (
            <video
              ref={videoRef}
              className={
                isPortraitVideo
                  ? `ros-tile-video ros-tile-video--contain${videoReady ? " ros-tile-video--ready" : ""}`
                  : `ros-tile-video${videoReady ? " ros-tile-video--ready" : ""}`
              }
              muted
              playsInline
              loop
              autoPlay
              preload="auto"
              onPlaying={() => setVideoReady(true)}
            >
              {videoWebm && <source src={videoWebm} type="video/webm" />}
              <source src={videoMp4} type="video/mp4" />
            </video>
          )}
        </div>
        <div className="ros-tile-caption">
          <div className="ros-tile-top">
            <span className="ros-tile-name">{project.name}</span>
            <span className="ros-tile-kind">{project.kind}</span>
          </div>
          <div className="ros-tile-bottom">
            <p className="ros-tile-line">{project.line}</p>
            <span className="ros-tile-open" aria-hidden="true">
              {OS_STRINGS.projects.openAction}
            </span>
          </div>
        </div>
      </Link>
    </li>
  );
}

// Hero Projects window: seven large project tiles with real WORK_MEDIA posters and hover-only video playback.
export function ProjectsWindowContent({
  isOpen,
  reducedMotion,
  onOpenLink,
}: {
  isOpen: boolean;
  reducedMotion: boolean;
  onOpenLink: () => void;
}) {
  return (
    <div className="ros-projects">
      <div className="ros-projects-meta">
        <p className="ros-projects-subtitle">{OS_STRINGS.projects.subtitle}</p>
        <span className="ros-projects-count">
          {WORK.length} {OS_STRINGS.projects.countLabel}
        </span>
      </div>
      <ul className="ros-project-grid">
        {WORK.map((project, index) => (
          <ProjectTile
            key={`${project.slug}-${isOpen}-${reducedMotion}`}
            project={project}
            featured={index === 0}
            eager={index < 3}
            isOpen={isOpen}
            reducedMotion={reducedMotion}
            onOpenLink={onOpenLink}
          />
        ))}
      </ul>
    </div>
  );
}

// Meridian Assistant window: scripted offline demo that runs only while open and motion is enabled.
export function AssistantWindowContent({
  isOpen,
  reducedMotion,
}: {
  isOpen: boolean;
  reducedMotion: boolean;
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  // Advance the offline demo timer only while the window is open and motion is allowed.
  useEffect(() => {
    if (!isOpen || reducedMotion) return;
    const timer = window.setInterval(() => {
      setElapsedMs((prev) => (prev + DEMO_TICK_MS) % DEMO_CYCLE_MS);
    }, DEMO_TICK_MS);
    return () => window.clearInterval(timer);
  }, [isOpen, reducedMotion]);

  const effectiveElapsed = reducedMotion ? DEMO_CYCLE_MS - 1 : elapsedMs;
  const allDone = OS_STRINGS.assistant.lanes.every(
    (lane) => getLaneStageIndex(lane.id, effectiveElapsed) === 3,
  );

  const statusText = reducedMotion
    ? OS_STRINGS.assistant.statusReduced
    : allDone
      ? OS_STRINGS.assistant.statusDone
      : OS_STRINGS.assistant.statusWorking;

  return (
    <div className="ros-assistant">
      <div className="ros-assistant-top">
        <svg
          className="ros-dial"
          viewBox="0 0 68 68"
          width="68"
          height="68"
          aria-hidden="true"
        >
          <circle
            cx="34"
            cy="34"
            r="30"
            fill="none"
            stroke="rgba(190, 207, 212, 0.14)"
            strokeWidth="1"
          />
          <circle
            className={
              !isOpen || reducedMotion || allDone
                ? "ros-dial-ring ros-dial-ring--still"
                : "ros-dial-ring"
            }
            cx="34"
            cy="34"
            r="24"
            fill="none"
            stroke="rgba(190, 207, 212, 0.28)"
            strokeWidth="1"
            strokeDasharray="2 6"
          />
          <path
            className="ros-dial-arc"
            d="M 34 6 A 28 28 0 0 1 58.2 20"
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="34"
            cy="34"
            r="14"
            fill="#1e1d22"
            stroke="rgba(190, 207, 212, 0.14)"
            strokeWidth="1"
          />
          <line
            x1="28"
            y1="34"
            x2="40"
            y2="34"
            stroke="#becfd4"
            strokeWidth="1.5"
          />
        </svg>

        <div className="ros-assistant-head">
          <div className="ros-assistant-kicker-row">
            <span className="ros-kicker">{OS_STRINGS.assistant.requestLabel}</span>
            <span className="ros-kicker">{OS_STRINGS.assistant.badge}</span>
          </div>
          <p className="ros-assistant-request">{OS_STRINGS.assistant.requestText}</p>
          <p className="ros-assistant-status">{statusText}</p>
        </div>
      </div>

      <span className="ros-kicker">{OS_STRINGS.assistant.stageHeading}</span>

      <ul className="ros-lanes">
        {OS_STRINGS.assistant.lanes.map((lane) => {
          const activeIndex = getLaneStageIndex(lane.id, effectiveElapsed);
          return (
            <li key={lane.id} className="ros-lane">
              <div className="ros-lane-head">
                <span className="ros-lane-name">{lane.name}</span>
                <span className="ros-lane-role">{lane.role}</span>
              </div>
              <div className="ros-lane-stages">
                {STAGES.map((stage, index) => {
                  const reached = index <= activeIndex;
                  const isCurrent = index === activeIndex;
                  return (
                    <span
                      key={stage}
                      className={
                        isCurrent
                          ? "ros-stage-item ros-stage-item--active"
                          : "ros-stage-item"
                      }
                    >
                      <span
                        className={reached ? `ros-pip ros-pip--${stage}` : "ros-pip"}
                        aria-hidden="true"
                      />
                      <span>{OS_STRINGS.assistant.stages[stage]}</span>
                    </span>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
