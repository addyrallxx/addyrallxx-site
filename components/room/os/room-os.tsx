"use client";
// Room OS: full-screen Meridian desktop interface opened from the monitor hotspot (docs/ROOM.md section 5).
// Called by components/room/room-scene.tsx.

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ROOM } from "../../../lib/content";
import { OS_STRINGS } from "./os-strings";
import { TerminalView } from "./terminal";
import {
  AssistantWindowContent,
  DesktopWindow,
  ProjectsWindowContent,
  type WindowId,
} from "./windows";
import "./room-os.css";

type WindowRect = { x: number; y: number; width: number; height: number };

// Tiled starting layout for the current viewport: projects on the left, assistant over terminal on the right.
// Windows stay draggable and can overlap afterwards. Phones ignore these (CSS stacks them).
function initialRects(): Record<WindowId, WindowRect> {
  const w = typeof window === "undefined" ? 1440 : window.innerWidth;
  const h = (typeof window === "undefined" ? 900 : window.innerHeight) - 56;
  const gap = 20;
  const pw = Math.min(560, Math.round(w * 0.4));
  const rx = 24 + pw + gap;
  const rw = Math.min(560, Math.max(320, w - rx - 24));
  const ah = Math.min(330, Math.round(h * 0.45));
  return {
    projects: { x: 24, y: 20, width: pw, height: Math.max(360, h - 40) },
    assistant: { x: rx, y: 20, width: rw, height: ah },
    terminal: { x: rx, y: 20 + ah + gap, width: rw, height: Math.max(240, h - ah - 20 - gap - 20) },
  };
}

const WINDOW_IDS: WindowId[] = ["projects", "terminal", "assistant"];

// Selector covering standard keyboard-focusable controls for the modal focus trap.
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Formats local wall-clock time as HH:mm for the top bar.
function formatLocalClock(): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

// Clamps a dragged window position so its title bar always remains reachable inside the stage.
function clampWindowPosition(
  x: number,
  y: number,
  width: number,
  stageWidth: number,
  stageHeight: number,
): { x: number; y: number } {
  const minVisible = 120;
  const maxX = Math.max(0, stageWidth - minVisible);
  const minX = Math.min(0, -(width - minVisible));
  const maxY = Math.max(0, stageHeight - 48);
  return {
    x: Math.min(maxX, Math.max(minX, Math.round(x))),
    y: Math.min(maxY, Math.max(0, Math.round(y))),
  };
}

// Mounts the OS only while open so every visit starts fresh (clock, layout, window state).
export function RoomOS({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <RoomOSInner onClose={onClose} /> : null;
}

// Full-screen Meridian OS overlay with focus trapping, Escape exit, draggable windows and phone stack fallback.
function RoomOSInner({ onClose }: { onClose: () => void }) {
  const open = true;
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const backButtonRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const [clock, setClock] = useState<string>(() => formatLocalClock());
  const [rects, setRects] = useState<Record<WindowId, WindowRect>>(initialRects);
  // Projects sits on top by default as the recruiter fast path.
  const [order, setOrder] = useState<WindowId[]>(["assistant", "terminal", "projects"]);
  const [visible, setVisible] = useState<Record<WindowId, boolean>>({
    projects: true,
    terminal: true,
    assistant: true,
  });

  // Refresh the local clock while the OS is open.
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => {
      setClock(formatLocalClock());
    }, 15000);
    return () => window.clearInterval(timer);
  }, [open]);

  // Trap focus inside the dialog while open, handle Escape, and restore focus on close.
  useEffect(() => {
    if (!open) return;

    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Move initial focus to the Back to the room control so keyboard users have an immediate exit.
    backButtonRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab") return;
      const root = dialogRef.current;
      if (!root) return;

      const focusables = Array.from(
        root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !root.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      returnFocusRef.current?.focus();
    };
  }, [open, onClose]);

  // Brings a window to the front of the z-index stack.
  const focusWindow = useCallback((id: WindowId) => {
    setOrder((prev) => (prev[prev.length - 1] === id ? prev : [...prev.filter((w) => w !== id), id]));
  }, []);

  // Moves a dragged window within the stage bounds.
  const moveWindow = useCallback((id: WindowId, nextX: number, nextY: number) => {
    const stage = stageRef.current;
    const stageWidth = stage ? stage.clientWidth : window.innerWidth;
    const stageHeight = stage ? stage.clientHeight : window.innerHeight - 56;

    setRects((prev) => {
      const current = prev[id];
      const clamped = clampWindowPosition(nextX, nextY, current.width, stageWidth, stageHeight);
      if (clamped.x === current.x && clamped.y === current.y) return prev;
      return { ...prev, [id]: { ...current, x: clamped.x, y: clamped.y } };
    });
  }, []);

  // Hides a window on desktop; users can reopen it from the top bar.
  const hideWindow = useCallback((id: WindowId) => {
    setVisible((prev) => ({ ...prev, [id]: false }));
  }, []);

  // Toggles a window from the top bar, bringing it to front when shown.
  function handleTaskbarClick(id: WindowId) {
    if (!visible[id]) {
      setVisible((prev) => ({ ...prev, [id]: true }));
      focusWindow(id);
      return;
    }
    if (order[order.length - 1] === id) {
      hideWindow(id);
    } else {
      focusWindow(id);
    }
  }

  // Navigates to a project route from the terminal and closes the overlay.
  const handleTerminalNavigate = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  const activeWindow = order[order.length - 1];

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={OS_STRINGS.dialogLabel}
      className="ros-root"
    >
      <header className="ros-topbar">
        <div className="ros-brand">
          <span className="ros-brand-mark" aria-hidden="true" />
          <span>{OS_STRINGS.brand}</span>
        </div>

        <nav className="ros-taskbar" aria-label={OS_STRINGS.taskbarLabel}>
          {WINDOW_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className="ros-task-btn"
              aria-pressed={visible[id]}
              onClick={() => handleTaskbarClick(id)}
            >
              {OS_STRINGS.windows[id]}
            </button>
          ))}
        </nav>

        <div className="ros-topbar-right">
          <time className="ros-clock" aria-label={OS_STRINGS.clockLabel}>
            {clock}
          </time>
          <button
            ref={backButtonRef}
            type="button"
            className="ros-back-btn"
            onClick={onClose}
          >
            {ROOM.back}
          </button>
        </div>
      </header>

      <main ref={stageRef} className="ros-stage">
        {visible.projects && (
          <DesktopWindow
            id="projects"
            title={OS_STRINGS.windows.projects}
            x={rects.projects.x}
            y={rects.projects.y}
            width={rects.projects.width}
            height={rects.projects.height}
            zIndex={10 + order.indexOf("projects")}
            isActive={activeWindow === "projects"}
            onFocus={focusWindow}
            onMove={moveWindow}
            onHide={hideWindow}
          >
            <ProjectsWindowContent onOpenLink={onClose} />
          </DesktopWindow>
        )}

        {visible.assistant && (
          <DesktopWindow
            id="assistant"
            title={OS_STRINGS.windows.assistant}
            x={rects.assistant.x}
            y={rects.assistant.y}
            width={rects.assistant.width}
            height={rects.assistant.height}
            zIndex={10 + order.indexOf("assistant")}
            isActive={activeWindow === "assistant"}
            onFocus={focusWindow}
            onMove={moveWindow}
            onHide={hideWindow}
          >
            <AssistantWindowContent />
          </DesktopWindow>
        )}

        {visible.terminal && (
          <DesktopWindow
            id="terminal"
            title={OS_STRINGS.windows.terminal}
            x={rects.terminal.x}
            y={rects.terminal.y}
            width={rects.terminal.width}
            height={rects.terminal.height}
            zIndex={10 + order.indexOf("terminal")}
            isActive={activeWindow === "terminal"}
            onFocus={focusWindow}
            onMove={moveWindow}
            onHide={hideWindow}
          >
            <TerminalView onNavigate={handleTerminalNavigate} />
          </DesktopWindow>
        )}
      </main>
    </div>
  );
}
