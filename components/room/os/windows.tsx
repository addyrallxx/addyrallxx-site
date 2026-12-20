"use client";
// Room OS window chrome, Projects list window and offline Meridian Assistant demo window.
// Imported by room-os.tsx.

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { PointerEvent, ReactNode } from "react";
import { WORK } from "../../../lib/content";
import { OS_STRINGS } from "./os-strings";

export type WindowId = "projects" | "terminal" | "assistant";

type StageKey = "planned" | "building" | "review" | "done";

const STAGES: StageKey[] = ["planned", "building", "review", "done"];

// 8-second scripted offline loop; each lane advances through planned, building, review and done.
const DEMO_CYCLE_MS = 8000;
const DEMO_TICK_MS = 250;

// Threshold timestamps (in ms within the 8-second cycle) where each lane enters building, review, and done.
const LANE_TIMELINE: Record<string, [number, number, number]> = {
  claude: [750, 2250, 3500],
  codex: [1750, 3750, 5250],
  gemini: [2500, 4750, 6250],
};

// Subscribes to the user's reduced-motion media preference without setting state inside an effect.
function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

// Reads current reduced-motion preference on the client.
function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Returns false during SSR so initial markup matches default client state.
function getReducedMotionServerSnapshot(): boolean {
  return false;
}

// Computes which stage index (0..3) a lane occupies at a given elapsed millisecond in the cycle.
function getLaneStageIndex(laneId: string, elapsedMs: number): number {
  const [buildAt, reviewAt, doneAt] = LANE_TIMELINE[laneId] ?? [1000, 3000, 5000];
  if (elapsedMs >= doneAt) return 3;
  if (elapsedMs >= reviewAt) return 2;
  if (elapsedMs >= buildAt) return 1;
  return 0;
}

type DesktopWindowProps = {
  id: WindowId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  isActive: boolean;
  onFocus: (id: WindowId) => void;
  onMove: (id: WindowId, x: number, y: number) => void;
  onHide: (id: WindowId) => void;
  children: ReactNode;
};

// Draggable desktop window shell that focuses to front on pointer interaction or keyboard focus.
export function DesktopWindow({
  id,
  title,
  x,
  y,
  width,
  height,
  zIndex,
  isActive,
  onFocus,
  onMove,
  onHide,
  children,
}: DesktopWindowProps) {
  const dragOriginRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Starts dragging on desktop viewports when pressing the title bar (excluding action buttons).
  function handleHeaderPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button")) return;
    if (typeof window !== "undefined" && window.innerWidth <= 767) return;

    onFocus(id);
    event.currentTarget.setPointerCapture(event.pointerId);
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origX: x,
      origY: y,
    };
  }

  // Updates window coordinates while dragging.
  function handleHeaderPointerMove(event: PointerEvent<HTMLDivElement>) {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    onMove(id, drag.origX + dx, drag.origY + dy);
  }

  // Ends dragging when the pointer is released or cancelled.
  function handleHeaderPointerUp(event: PointerEvent<HTMLDivElement>) {
    const drag = dragOriginRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragOriginRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const headingId = `ros-window-title-${id}`;

  return (
    <section
      aria-labelledby={headingId}
      className={isActive ? "ros-window ros-window--active" : "ros-window"}
      style={{ left: x, top: y, width, height, zIndex }}
      onPointerDown={() => onFocus(id)}
      onFocusCapture={() => onFocus(id)}
    >
      <div
        className="ros-window-header"
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
      >
        <h2 id={headingId} className="ros-window-title">
          {title}
        </h2>
        <button
          type="button"
          className="ros-window-hide"
          onClick={() => onHide(id)}
          aria-label={`${OS_STRINGS.windowActions.hide} ${title} ${OS_STRINGS.windowActions.focusSuffix}`}
        >
          {OS_STRINGS.windowActions.hide}
        </button>
      </div>
      <div className="ros-window-body">{children}</div>
    </section>
  );
}

// Projects window: recruiter fast path listing every item in WORK with direct links to /work/<slug>.
export function ProjectsWindowContent({ onOpenLink }: { onOpenLink: () => void }) {
  return (
    <div>
      <div className="ros-projects-meta">
        <p className="ros-projects-subtitle">{OS_STRINGS.projects.subtitle}</p>
        <span className="ros-projects-count">
          {WORK.length} {OS_STRINGS.projects.countLabel}
        </span>
      </div>
      <ul className="ros-project-list">
        {WORK.map((project) => (
          <li key={project.slug}>
            <Link
              href={`/work/${project.slug}`}
              className="ros-project-link"
              onClick={onOpenLink}
            >
              <span className="ros-project-top">
                <span className="ros-project-name">{project.name}</span>
                <span className="ros-project-kind">{project.kind}</span>
              </span>
              <p className="ros-project-line">{project.line}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Meridian Assistant window: scripted offline demo showing Claude, Codex and Gemini lanes over an 8-second loop.
export function AssistantWindowContent() {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  const [elapsedMs, setElapsedMs] = useState(0);

  // Advance the offline demo timer every 250 ms unless the user prefers reduced motion.
  useEffect(() => {
    if (reducedMotion) return;
    const timer = window.setInterval(() => {
      setElapsedMs((prev) => (prev + DEMO_TICK_MS) % DEMO_CYCLE_MS);
    }, DEMO_TICK_MS);
    return () => window.clearInterval(timer);
  }, [reducedMotion]);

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
              reducedMotion || allDone ? "ros-dial-ring ros-dial-ring--still" : "ros-dial-ring"
            }
            cx="34"
            cy="34"
            r="24"
            fill="none"
            stroke="rgba(190, 207, 212, 0.28)"
            strokeWidth="1"
            strokeDasharray="2 6"
          />
          {/* Copper accent slot 2: single Meridian core arc. */}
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
