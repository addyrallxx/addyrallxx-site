"use client";
// Room OS: calm macOS-class Meridian desktop opened from the monitor hotspot.
// Called by components/room/room-scene.tsx. Exports RoomOS({ open, onClose }).

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "next/navigation";
import { ROOM } from "../../../lib/content";
import { DesktopDock } from "./dock";
import { createOsFrameLoop } from "./motion";
import { OS_STRINGS } from "./os-strings";
import { TerminalView } from "./terminal";
import {
  AssistantWindowContent,
  DesktopWindow,
  ProjectsWindowContent,
  type WindowId,
  type WindowRect,
} from "./windows";
import "./room-os.css";

// Calgary blue hour backdrop layers from public/room/backdrop (sharpest skyline over Rockies and sky).
// Phones reuse the 2048 px versions the room has already downloaded. This chunk only ever runs in the browser.
const LAYER_SIZE = typeof window !== "undefined" && window.innerWidth < 720 ? "-sm" : "";
const WALLPAPER_LAYERS = ["sky", "mountains-far", "city"].map(name => `/room/backdrop/${name}${LAYER_SIZE}.webp`);

// Warm the wallpaper images as soon as this chunk loads during the monitor camera fly-in so frame 0 has no black flash.
if (typeof window !== "undefined") {
  for (const src of WALLPAPER_LAYERS) {
    const img = new Image();
    img.decoding = "sync";
    img.src = src;
  }
}

// Selector covering standard keyboard-focusable controls for the modal focus trap.
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Subscribes to the user's reduced-motion preference without calling setState inside an effect.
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

// Matches server render default for reduced motion.
function getReducedMotionServerSnapshot(): boolean {
  return false;
}

// Formats local wall-clock time as HH:mm for the menu bar.
function formatLocalClock(): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

// Computes centred hero placement for Projects and balanced desktop placements for Terminal and Assistant.
function computeInitialRects(): Record<WindowId, WindowRect> {
  const vw = typeof window === "undefined" ? 1440 : window.innerWidth;
  const vh = typeof window === "undefined" ? 900 : window.innerHeight;
  const stageH = Math.max(420, vh - 108);

  const projW = Math.min(1040, Math.max(640, vw - 96));
  const projH = Math.min(680, Math.max(400, stageH - 36));
  const projX = Math.max(16, Math.round((vw - projW) * 0.5));
  const projY = Math.max(12, Math.round((stageH - projH) * 0.5));

  const termW = Math.min(620, Math.max(420, vw - 120));
  const termH = Math.min(420, Math.max(300, stageH - 120));
  const termX = Math.max(24, Math.round((vw - termW) * 0.5) - 48);
  const termY = Math.max(20, Math.round((stageH - termH) * 0.5) + 24);

  const asstW = Math.min(520, Math.max(380, vw - 120));
  const asstH = Math.min(430, Math.max(320, stageH - 120));
  const asstX = Math.max(24, Math.round((vw - asstW) * 0.5) + 56);
  const asstY = Math.max(20, Math.round((stageH - asstH) * 0.5) - 18);

  return {
    projects: { x: projX, y: projY, width: projW, height: projH },
    terminal: { x: termX, y: termY, width: termW, height: termH },
    assistant: { x: asstX, y: asstY, width: asstW, height: asstH },
  };
}

// Mounts the OS only while open so every visit starts fresh on the centred Projects gallery.
export function RoomOS({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <RoomOSInner onClose={onClose} /> : null;
}

// Full-screen Meridian desktop overlay: instant Calgary blue hour wallpaper, 120 ms chrome arrival, spring dock and windows.
function RoomOSInner({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const backButtonRef = useRef<HTMLButtonElement | null>(null);
  const dockCloseRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const dockIconsRef = useRef<Record<WindowId, HTMLButtonElement | null>>({
    projects: null,
    terminal: null,
    assistant: null,
  });

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );

  // Single shared requestAnimationFrame loop for dock springs and window drag momentum.
  const frameLoop = useMemo(() => createOsFrameLoop(), []);
  useEffect(() => () => frameLoop.dispose(), [frameLoop]);

  const [entered, setEntered] = useState(reducedMotion);
  const [clock, setClock] = useState<string>(() => formatLocalClock());
  const [initialRects] = useState<Record<WindowId, WindowRect>>(computeInitialRects);

  // First view: only the hero Projects gallery is open at centre; Terminal and Assistant stay in the dock.
  const [openState, setOpenState] = useState<Record<WindowId, boolean>>({
    projects: true,
    terminal: false,
    assistant: false,
  });
  const [order, setOrder] = useState<WindowId[]>(["assistant", "terminal", "projects"]);

  // Trigger menu bar and dock entrance on the next frame (CSS applies the 120 ms delay so frame 0 is pure wallpaper).
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.requestAnimationFrame(() => {
      setEntered(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [reducedMotion]);

  // Keep the local clock current while the desktop is open.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatLocalClock());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Trap keyboard focus inside the dialog, handle Escape exit and restore focus on close.
  useEffect(() => {
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (backButtonRef.current && backButtonRef.current.offsetParent !== null) {
      backButtonRef.current.focus();
    } else {
      dockCloseRef.current?.focus();
    }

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
      ).filter((el) => el.offsetParent !== null && el.tabIndex >= 0);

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
  }, [onClose]);

  // Registers each dock button element so windows can anchor their transform-origin to their icon.
  const registerIconEl = useCallback((id: WindowId, el: HTMLButtonElement | null) => {
    dockIconsRef.current[id] = el;
  }, []);

  // Computes a window's transform-origin relative to its top-left corner pointing at its dock icon centre.
  const getDockOrigin = useCallback((id: WindowId, winX: number, winY: number) => {
    const icon = dockIconsRef.current[id];
    const stage = stageRef.current;
    if (!icon || !stage) {
      return { ox: 320, oy: 520 };
    }
    const iconRect = icon.getBoundingClientRect();
    const stageRect = stage.getBoundingClientRect();
    const iconCenterX = iconRect.left + iconRect.width * 0.5 - stageRect.left;
    const iconCenterY = iconRect.top + iconRect.height * 0.5 - stageRect.top;
    return {
      ox: iconCenterX - winX,
      oy: iconCenterY - winY,
    };
  }, []);

  // Raises a window to the top of the z-order stack.
  const focusWindow = useCallback((id: WindowId) => {
    setOrder((prev) =>
      prev[prev.length - 1] === id ? prev : [...prev.filter((w) => w !== id), id],
    );
  }, []);

  // Minimises a window back to its dock icon.
  const hideWindow = useCallback((id: WindowId) => {
    setOpenState((prev) => (prev[id] ? { ...prev, [id]: false } : prev));
  }, []);

  // Opens a minimised app, focuses a background app, or minimises the active app (and acts as sheet switcher on phones).
  const handleSelectApp = useCallback(
    (id: WindowId) => {
      const isPhone = typeof window !== "undefined" && window.innerWidth <= 767;
      if (isPhone) {
        setOpenState((prev) => {
          const nextOpen = !prev[id];
          return {
            projects: id === "projects" ? nextOpen : false,
            terminal: id === "terminal" ? nextOpen : false,
            assistant: id === "assistant" ? nextOpen : false,
          };
        });
        focusWindow(id);
        return;
      }

      if (!openState[id]) {
        setOpenState((prev) => ({ ...prev, [id]: true }));
        focusWindow(id);
        return;
      }

      const openOrder = order.filter((w) => openState[w]);
      if (openOrder[openOrder.length - 1] === id) {
        hideWindow(id);
      } else {
        focusWindow(id);
      }
    },
    [focusWindow, hideWindow, openState, order],
  );

  // Navigates to a project route from the terminal and closes the desktop overlay.
  const handleTerminalNavigate = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  const openOrder = order.filter((id) => openState[id]);
  const activeWindow: WindowId | null =
    openOrder.length > 0 ? openOrder[openOrder.length - 1] : null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={OS_STRINGS.dialogLabel}
      className="ros-root"
    >
      {/* Frame 0 wallpaper: Calgary blue hour backdrop from public/room/backdrop, cover, no gradients on top. */}
      <div className="ros-wallpaper" aria-hidden="true">
        <img
          src={WALLPAPER_LAYERS[0]}
          alt=""
          className="ros-wallpaper-layer ros-wallpaper-sky"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
        />
        <img
          src={WALLPAPER_LAYERS[1]}
          alt=""
          className="ros-wallpaper-layer ros-wallpaper-mountains"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
        />
        <img
          src={WALLPAPER_LAYERS[2]}
          alt=""
          className="ros-wallpaper-layer ros-wallpaper-city"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
        />
      </div>

      {/* Thin macOS-class menu bar arriving 120 ms after wallpaper. */}
      <header className="ros-menubar" data-entered={(entered || reducedMotion) ? "true" : "false"}>
        <div className="ros-menubar-left">
          <div className="ros-brand">
            <span className="ros-brand-mark" aria-hidden="true" />
            <span>{OS_STRINGS.brand}</span>
          </div>
          {activeWindow && (
            <span className="ros-active-app">{OS_STRINGS.windows[activeWindow]}</span>
          )}
        </div>

        <div className="ros-menubar-right">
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

      {/* Desktop stage hosting draggable windows on desktop and bottom sheets on phones. */}
      <main
        ref={stageRef}
        className="ros-stage"
        data-entered={(entered || reducedMotion) ? "true" : "false"}
      >
        <DesktopWindow
          id="projects"
          title={OS_STRINGS.windows.projects}
          initialRect={initialRects.projects}
          zIndex={10 + order.indexOf("projects")}
          isOpen={openState.projects}
          isActive={activeWindow === "projects"}
          reducedMotion={reducedMotion}
          frameLoop={frameLoop}
          stageRef={stageRef}
          getDockOrigin={getDockOrigin}
          onFocus={focusWindow}
          onHide={hideWindow}
        >
          <ProjectsWindowContent
            isOpen={openState.projects}
            reducedMotion={reducedMotion}
            onOpenLink={onClose}
          />
        </DesktopWindow>

        <DesktopWindow
          id="terminal"
          title={OS_STRINGS.windows.terminal}
          initialRect={initialRects.terminal}
          zIndex={10 + order.indexOf("terminal")}
          isOpen={openState.terminal}
          isActive={activeWindow === "terminal"}
          reducedMotion={reducedMotion}
          frameLoop={frameLoop}
          stageRef={stageRef}
          getDockOrigin={getDockOrigin}
          onFocus={focusWindow}
          onHide={hideWindow}
        >
          <TerminalView onNavigate={handleTerminalNavigate} />
        </DesktopWindow>

        <DesktopWindow
          id="assistant"
          title={OS_STRINGS.windows.assistant}
          initialRect={initialRects.assistant}
          zIndex={10 + order.indexOf("assistant")}
          isOpen={openState.assistant}
          isActive={activeWindow === "assistant"}
          reducedMotion={reducedMotion}
          frameLoop={frameLoop}
          stageRef={stageRef}
          getDockOrigin={getDockOrigin}
          onFocus={focusWindow}
          onHide={hideWindow}
        >
          <AssistantWindowContent
            isOpen={openState.assistant}
            reducedMotion={reducedMotion}
          />
        </DesktopWindow>
      </main>

      {/* Spring-magnified dock arriving 120 ms after wallpaper; becomes bottom bar on phones. */}
      <DesktopDock
        openState={openState}
        activeWindow={activeWindow}
        reducedMotion={reducedMotion}
        entered={entered || reducedMotion}
        frameLoop={frameLoop}
        onSelectApp={handleSelectApp}
        onClose={onClose}
        closeButtonRef={dockCloseRef}
        registerIconEl={registerIconEl}
      />
    </div>
  );
}
