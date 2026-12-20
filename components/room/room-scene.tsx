"use client";
// The 3D room hero shell: canvas, DOM hotspots, card, back control, overlays, scroll-out and fallbacks.
// Mounted by components/sections/hero.tsx. The imperative engine lives in room-engine.ts (loaded lazily).
// React state changes only on user actions, never per frame.
import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ScrollTrigger } from "gsap/ScrollTrigger";
import { ROOM } from "@/lib/content";
import { ROOM_HOTSPOTS, type RoomHotspotId } from "@/lib/room/manifest";
import type { RoomEngine } from "./room-engine";
import { roomCard, roomLabel } from "./room-content";

import "./room.css";

type Lenis = { stop: () => void; start: () => void };
const loadRoomOS = () => import("./os/room-os").then(module => ({ default: module.RoomOS }));
const RoomOS = lazy(loadRoomOS);
const NotebookOverlay = lazy(() => import("./notebook-overlay").then(module => ({ default: module.NotebookOverlay })));

export function RoomScene({ children }: { children?: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<RoomEngine | null>(null);
  const btns = useRef(new Map<string, HTMLElement>());
  const lastBtn = useRef<HTMLElement | null>(null);
  const cardTimer = useRef(0);
  const [focus, setFocus] = useState<RoomHotspotId | null>(null);
  const [card, setCard] = useState<RoomHotspotId | null>(null);
  const [os, setOs] = useState(false);
  const [nb, setNb] = useState(false);
  const [phone, setPhone] = useState(false);
  // Overlays are portalled to body so they sit above the site chrome (the hero is its own stacking context).
  const client = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [frame, setFrame] = useState<"phone" | "phoneRight">("phone");

  /** Return to the home framing and close everything; safe to call twice. */
  const goHome = useCallback(() => {
    clearTimeout(cardTimer.current);
    setCard(null); setOs(false); setNb(false); setFocus(null);
    engine.current?.flyTo(null);
    lastBtn.current?.focus();
  }, []);

  /** Fly to an object, then open its card or overlay. */
  const activate = useCallback((id: RoomHotspotId, el?: HTMLElement | null) => {
    const eng = engine.current;
    if (!eng) return;
    if (el) lastBtn.current = el;
    const action = ROOM_HOTSPOTS.find(h => h.id === id)!.action;
    if (action === "os") void loadRoomOS().catch(() => {});
    clearTimeout(cardTimer.current);
    setCard(null); setFocus(id);
    if (action === "card") cardTimer.current = window.setTimeout(() => setCard(id), eng.live ? 600 : 0);
    eng.flyTo(id, () => { if (action === "os") setOs(true); else if (action === "notebook") setNb(true); });
  }, []);

  useEffect(() => {
    const el = wrap.current!, cv = canvas.current!;
    let disposed = false;
    let trigger: ScrollTrigger | undefined;
    let visible = false, launched = false, posterDecoded = false, paint = 0, idle = 0, timer = 0;
    const small = matchMedia("(max-width: 719px)");
    const syncPhone = () => setPhone(small.matches);
    syncPhone();
    small.addEventListener("change", syncPhone);
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const lowPower = small.matches || saveData || (memory ?? 4) < 4 || navigator.hardwareConcurrency < 4;
    const staticMode = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const launch = () => {
      if (disposed || launched || !visible || document.hidden) return;
      launched = true;
      performance.mark("room:import");
      void Promise.all([import("./room-engine"), import("gsap/ScrollTrigger"), import("gsap")]).then(async ([m, { ScrollTrigger }, { gsap }]) => {
        if (disposed) return;
        const eng = await m.createRoomEngine({ canvas: cv, hotspots: btns.current, staticMode, lowPower,
          isVisible: () => visible && !disposed, onPick: id => activate(id) });
        if (disposed) { eng.dispose(); return; }
        engine.current = eng;
        // Tilt toward the notebook and fade the UI through the first 0.8 viewport heights.
        const hero = el.closest("section") ?? el;
        gsap.registerPlugin(ScrollTrigger);
        trigger = ScrollTrigger.create({
          trigger: hero, start: "top top", end: () => "+=" + innerHeight * 0.8, scrub: 0.6,
          onUpdate: self => { eng.setScroll(self.progress); el.style.setProperty("--room-fade", String(1 - Math.min(1, self.progress * 1.6))); },
        });
      }).catch(() => { /* The poster remains visible if the engine cannot initialize. */ });
    };
    // Let the browser paint the poster before scheduling any Three.js work.
    const schedule = () => {
      // The opening loader is the buffer: the room loads underneath it while it plays (Adnan 2026-12-20).
      if (disposed || launched || !posterDecoded || !visible || document.hidden) return;
      cancelAnimationFrame(paint); window.cancelIdleCallback?.(idle); clearTimeout(timer);
      paint = requestAnimationFrame(() => {
        paint = requestAnimationFrame(() => {
          if (window.requestIdleCallback) idle = window.requestIdleCallback(launch);
          else timer = window.setTimeout(launch, 0);
        });
      });
    };
    // Render only while the hero is on screen (document.hidden is handled inside the engine, never blur).
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      engine.current?.setVisible(visible);
      schedule();
    });
    io.observe(el);
    void el.querySelector<HTMLImageElement>(".room-poster")!.decode().catch(() => {}).then(() => {
      posterDecoded = true;
      schedule();
    });
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("intro:done", schedule);
    return () => {
      disposed = true; clearTimeout(cardTimer.current); io.disconnect(); small.removeEventListener("change", syncPhone);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("intro:done", schedule);
      cancelAnimationFrame(paint); window.cancelIdleCallback?.(idle); clearTimeout(timer);
      trigger?.kill(); engine.current?.dispose(); engine.current = null;
    };
  }, [activate]);

  // Esc returns home; overlays freeze page scroll while open.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && (focus || card || os || nb)) goHome(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [focus, card, os, nb, goHome]);
  useEffect(() => {
    const lenis = (window as unknown as { __lenis?: Lenis }).__lenis;
    if (os || nb) lenis?.stop(); else lenis?.start();
    return () => lenis?.start();
  }, [os, nb]);

  const data = card ? roomCard(card) : null;
  const pan = (f: "phone" | "phoneRight") => { engine.current?.panTo(f); setFrame(f); };

  return <div className="room-scene" ref={wrap} role="group" aria-label={ROOM.label} data-focus={focus ?? ""}>
    <link rel="preload" as="image" href="/room/poster-800.webp" media="(max-width: 719px)" fetchPriority="high" />
    <link rel="preload" as="image" href="/room/poster.webp" media="(min-width: 720px)" fetchPriority="high" />
    <picture>
      <source media="(max-width: 719px)" srcSet="/room/poster-800.webp" width={800} height={1732} />
      <img className="room-poster" src="/room/poster.webp" width={1600} height={1000} fetchPriority="high" alt="" />
    </picture>
    <canvas ref={canvas} className="room-canvas" />
    <div className="room-hotspots">
      {ROOM_HOTSPOTS.map(h => <button key={h.id} type="button" className="room-hs" aria-label={roomLabel(h.id)}
        ref={n => { if (n) btns.current.set(h.id, n); else btns.current.delete(h.id); }}
        onClick={e => activate(h.id, e.currentTarget)}>
        <span className="room-hs-ring" /><span className="room-hs-core" /><span className="room-hs-label" aria-hidden="true">{roomLabel(h.id)}</span>
      </button>)}
    </div>
    <div className="room-facts" data-hidden={focus ? "" : undefined}>{children}</div>
    {!focus && <p className="room-hint t-label" aria-hidden="true">{ROOM.hint}</p>}
    {/* TODO(copy): pan arrows have no label string in ROOM; they are aria-hidden helpers, every hotspot stays reachable by keyboard. */}
    {phone && !focus && <>
      <button type="button" className="room-pan room-pan-left" aria-hidden="true" tabIndex={-1} hidden={frame === "phone"} onClick={() => pan("phone")}>&lsaquo;</button>
      <button type="button" className="room-pan room-pan-right" aria-hidden="true" tabIndex={-1} hidden={frame === "phoneRight"} onClick={() => pan("phoneRight")}>&rsaquo;</button>
    </>}
    {focus && !os && !nb && <button type="button" className="room-back" onClick={goHome}>{ROOM.back}</button>}
    {data && <aside className="room-card" aria-label={data.title}>
      <p className="t-label">{data.kicker}</p>
      <h2 className="room-card-title">{data.title}</h2>
      <p className="room-card-body t-body">{data.body}</p>
      <div className="room-card-actions">
        {data.href && <a className="room-card-link" href={data.href}>{ROOM.view}</a>}
        <button type="button" className="room-card-close" onClick={goHome}>{ROOM.close}</button>
      </div>
    </aside>}
    {client && createPortal(<>
      {os && <Suspense fallback={null}><RoomOS open onClose={goHome} /></Suspense>}
      {nb && <Suspense fallback={null}><NotebookOverlay open onClose={goHome} /></Suspense>}
    </>, document.body)}
  </div>;
}
