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
import { onWarm } from "@/lib/warm";
import { RGB_DEFAULT, type RgbState } from "@/lib/room/rgb-state";
import { NotebookOverlay, type CoverRect } from "./notebook-overlay";

import "./room.css";

type Lenis = { stop: () => void; start: () => void };
const loadRoomOS = () => import("./os/room-os").then(module => ({ default: module.RoomOS }));
const RoomOS = lazy(loadRoomOS);
const loadPcMenu = () => import("./pc-menu").then(module => ({ default: module.PcMenu }));
const PcMenu = lazy(loadPcMenu);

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
  const [nbFrom, setNbFrom] = useState<CoverRect | null>(null);
  const [nbMounted, setNbMounted] = useState(false);
  const [lights, setLights] = useState(false);
  const [rgb, setRgb] = useState<RgbState>(RGB_DEFAULT);
  const [failed, setFailed] = useState(false);
  const [late, setLate] = useState(false);
  const [epoch, setEpoch] = useState(0); // bumped when the GPU context is lost, to rebuild on a fresh canvas
  const [phone, setPhone] = useState(false);
  // Overlays are portalled to body so they sit above the site chrome (the hero is its own stacking context).
  const client = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [frame, setFrame] = useState<"phone" | "phoneRight">("phone");

  /** Return to the home framing and close everything; safe to call twice. */
  const goHome = useCallback(() => {
    clearTimeout(cardTimer.current);
    setCard(null); setOs(false); setNb(false); setLights(false); setFocus(null);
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
    setCard(null); setLights(false); setFocus(id);
    if (action === "notebook") setNbMounted(true);
    if (action === "lights") cardTimer.current = window.setTimeout(() => setLights(true), eng.live ? 700 : 0);
    if (action === "card") cardTimer.current = window.setTimeout(() => setCard(id), eng.live ? 600 : 0);
    eng.flyTo(id, () => { if (action === "os") setOs(true); else if (action === "notebook") { setNbFrom(eng.notebookRect()); setNb(true); } });
  }, []);

  useEffect(() => {
    const el = wrap.current!, cv = canvas.current!;
    let disposed = false;
    const life = new AbortController();
    let trigger: ScrollTrigger | undefined;
    let visible = false, launched = false, paint = 0;
    const small = matchMedia("(max-width: 719px)");
    const syncPhone = () => setPhone(small.matches);
    syncPhone();
    small.addEventListener("change", syncPhone);
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const lowPower = saveData || (memory ?? 4) < 4 || navigator.hardwareConcurrency < 4;
    const staticMode = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const launch = () => {
      if (disposed || launched || !visible || document.hidden) return;
      launched = true;
      performance.mark("room:import");
      void Promise.all([import("./room-engine"), import("gsap/ScrollTrigger"), import("gsap")]).then(async ([m, { ScrollTrigger }, { gsap }]) => {
        if (disposed) return;
        const eng = await m.createRoomEngine({ canvas: cv, hotspots: btns.current, staticMode, lowPower, small: small.matches,
          isVisible: () => visible && !disposed, onPick: id => activate(id), onHome: goHome, signal: life.signal, onLost: () => setEpoch(n => n + 1) });
        if (disposed) { eng.dispose(); return; }
        engine.current = eng;
        // Tilt toward the notebook and fade the UI through the first 0.8 viewport heights.
        const hero = el.closest("section") ?? el;
        gsap.registerPlugin(ScrollTrigger);
        let lastFade = -1;
        trigger = ScrollTrigger.create({
          trigger: hero, start: "top top", end: () => "+=" + innerHeight * 0.8, scrub: 0.6,
          onUpdate: self => {
            eng.setScroll(self.progress);
            const fade = +(1 - Math.min(1, self.progress * 1.6)).toFixed(3);
            if (Math.abs(fade - lastFade) > 0.004) { lastFade = fade; el.style.setProperty("--room-fade", String(fade)); }
          },
        });
      }).catch(() => { if (disposed) return; setFailed(true); el.dataset.failed = ""; window.dispatchEvent(new Event("room:failed")); });
    };
    // Two frames let the opening paint first; the room then builds underneath it.
    const schedule = () => {
      if (disposed || launched || !visible || document.hidden) return;
      cancelAnimationFrame(paint);
      paint = requestAnimationFrame(() => { paint = requestAnimationFrame(launch); });
    };
    // Render only near the viewport (document.hidden is handled inside the engine, never blur). The margin wakes the room
    // before it is visible, so scrolling back up always meets a fresh frame.
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      engine.current?.setVisible(visible);
      schedule();
    }, { rootMargin: "50% 0px" });
    io.observe(el);
    // The desktop, lighting panel and flipbook all load behind the opening, never under a scroll. On phones the flipbook's
    // 27 pages wait for a tap: the camera dive is long enough to fetch the first one, and the cover holds until then.
    const cancelWarm = onWarm(() => { if (!small.matches) setNbMounted(true); return Promise.all([loadRoomOS(), loadPcMenu()]); });
    const onFail = () => setFailed(true);
    const onOpen = () => { if (!el.hasAttribute("data-ready")) setLate(true); };
    window.addEventListener("intro:exit", onOpen);
    // By nine seconds a normal connection has the room. If it does not, fetch the still now, while the opening still covers it.
    const lateTimer = window.setTimeout(onOpen, 9000);
    window.addEventListener("room:failed", onFail);
    document.addEventListener("visibilitychange", schedule);
    return () => {
      disposed = true; life.abort(); clearTimeout(cardTimer.current); io.disconnect(); small.removeEventListener("change", syncPhone);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("room:failed", onFail); window.removeEventListener("intro:exit", onOpen); clearTimeout(lateTimer);
      cancelAnimationFrame(paint); cancelWarm();
      trigger?.kill(); engine.current?.dispose(); engine.current = null;
    };
  }, [activate, goHome, epoch]);

  // Esc returns home; overlays freeze page scroll while open.
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && (focus || card || os || lights) && !nb) goHome(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [focus, card, os, nb, lights, goHome]);
  useEffect(() => { engine.current?.setRgb(rgb); }, [rgb]);
  useEffect(() => {
    if (!os && !nb) return;
    const lenis = (window as unknown as { __lenis?: Lenis }).__lenis;
    lenis?.stop();
    return () => lenis?.start();
  }, [os, nb]);

  const data = card ? roomCard(card) : null;
  const pan = (f: "phone" | "phoneRight") => { engine.current?.panTo(f); setFrame(f); };

  return <div className="room-scene" ref={wrap} role="group" aria-label={ROOM.label} data-focus={focus ?? ""}>
    {/* A still of this same room, for browsers that cannot run it and for connections too slow to have it ready when the
        opening ends. It is never requested otherwise, and the live room dissolves in over it. */}
    {(failed || late) && <picture>
      <source media="(max-width: 719px)" srcSet="/room/poster-phone.webp" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="room-poster" src="/room/poster.webp" width={1600} height={1000} alt="" fetchPriority="high" />
    </picture>}
    <canvas key={epoch} ref={canvas} className="room-canvas" />
    <div className="room-hotspots" role="group" aria-label={ROOM.label}>
      {ROOM_HOTSPOTS.map(h => <button key={h.id} type="button" className="room-hs" aria-label={roomLabel(h.id)}
        ref={n => { if (n) btns.current.set(h.id, n); else btns.current.delete(h.id); }}
        onClick={e => activate(h.id, e.currentTarget)}>
        {roomLabel(h.id)}
      </button>)}
    </div>
    <div className="room-facts" data-hidden={focus ? "" : undefined}>{children}</div>
    {/* TODO(copy): pan arrows have no label string in ROOM; they are aria-hidden helpers, every hotspot stays reachable by keyboard. */}
    {phone && !focus && <>
      <button type="button" className="room-pan room-pan-left" aria-hidden="true" tabIndex={-1} hidden={frame === "phone"} onClick={() => pan("phone")}>&lsaquo;</button>
      <button type="button" className="room-pan room-pan-right" aria-hidden="true" tabIndex={-1} hidden={frame === "phoneRight"} onClick={() => pan("phoneRight")}>&rsaquo;</button>
    </>}
    {focus && !os && !nb && !lights && <button type="button" className="room-back" onClick={goHome}>{ROOM.back}</button>}
    {data && <aside className="room-card" aria-label={data.title}>
            <h2 className="room-card-title">{data.title}</h2>
      <p className="room-card-body t-body">{data.body}</p>
      <div className="room-card-actions">
        {data.href && <a className="room-card-link" href={data.href}>{ROOM.view}</a>}
        <button type="button" className="room-card-close" onClick={goHome}>{ROOM.close}</button>
      </div>
    </aside>}
    {client && createPortal(<>
      {os && <Suspense fallback={null}><div className="room-os-in"><RoomOS open onClose={goHome} /></div></Suspense>}
      {nbMounted && <NotebookOverlay open={nb} from={nbFrom} onClose={goHome} />}
      {lights && <Suspense fallback={null}><PcMenu state={rgb} onChange={setRgb} onClose={goHome} /></Suspense>}
    </>, document.body)}
  </div>;
}
