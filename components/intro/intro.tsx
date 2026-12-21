"use client";

/*
 * The opening: Adnan's name embroidered under the Rockies and the Calgary skyline while the whole site warms up
 * behind it. Always plays (Adnan 2026-12-20), long and slow on purpose (2026-12-21).
 * Rendered by app/layout.tsx. The drawing runs in a worker (stitch-worker.ts) so loading work on the main thread
 * cannot make it stutter; the exit is two compositor animations.
 * It opens only when the room has drawn its first real frame and every onWarm() task (lib/warm.ts) has settled, so
 * nothing loads, resizes or swaps after the visitor can see the page.
 * Contract kept for other components: documentElement.dataset.intro running / exiting / done, window.__introDone,
 * the "intro:done" event, sessionStorage "intro-seen".
 */
import { useEffect, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { INTRO, SITE } from "@/lib/content";
import { runWarm } from "@/lib/warm";
import { tour } from "./tour";
import { startStitch, type StitchInit } from "./stitch";
import "./intro.css";

declare global { interface Window { __introDone?: boolean } }

const HOME_S = 8.4; // seconds of stitching on the home page
const PHONE_S = 7.2; // the name is shorter to sew on a phone
const PAGE_S = 3.6; // shorter on inner pages, which have no room to load
const CAP_MS = 20000; // never hold a visitor longer than this
const EXIT_MS = 1500;

/** Draw the name in the page font and return its pixels, for the stitch renderer to trace. */
async function nameMask(host: HTMLElement, w: number, h: number, dpr: number) {
  const family = getComputedStyle(document.body).getPropertyValue("--font-display").trim() || "sans-serif";
  const phone = w < 720;
  const lines = phone ? SITE.name.toUpperCase().split(" ") : [SITE.name.toUpperCase()];
  const size = phone ? w * 0.2 : Math.min(148, w * 0.094);
  await Promise.race([document.fonts.load(`800 ${size}px ${family}`, lines.join("")), new Promise(r => setTimeout(r, 1200))]).catch(() => {});
  const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true })!;
  const font = `800 ${size * dpr}px ${family}`;
  x.font = font;
  const width = Math.ceil(Math.max(...lines.map(l => x.measureText(l).width)) + size * dpr * 0.1), lead = size * dpr * 1.0;
  c.width = width; c.height = Math.ceil(lead * lines.length);
  x.font = font; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#fff";
  lines.forEach((l, i) => x.fillText(l, width / 2, lead * (i + 0.54)));
  const top = phone ? h * 0.53 : h * 0.61;
  return { mask: x.getImageData(0, 0, c.width, c.height), x: (w - width / dpr) / 2, y: top, fontSize: size };
}

/** Resolves when the room has painted or failed for good. Pages and hash links that do not open on the room skip it. */
function roomReady(signal: AbortSignal) {
  const room = document.querySelector(".room-scene");
  if (!room || location.hash || room.hasAttribute("data-ready") || room.hasAttribute("data-failed")) return Promise.resolve();
  return new Promise<void>(resolve => {
    for (const name of ["room:ready", "room:failed"]) window.addEventListener(name, () => resolve(), { once: true, signal });
  });
}
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** The opening overlay. */
export function Intro() {
  const overlay = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const el = overlay.current, host = stage.current;
    if (!el || !host) return;
    const root = document.documentElement;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false, worker: Worker | undefined, piece: ReturnType<typeof startStitch> | undefined;
    let stitched: () => void = () => {};
    const sewn = new Promise<void>(r => { stitched = r; });
    root.dataset.intro = "running";

    // Hold the page still while the opening covers it.
    const block = (e: Event) => { if (e.cancelable) e.preventDefault(); };
    const keys = (e: KeyboardEvent) => { if ([" ", "PageDown", "PageUp", "End", "Home", "ArrowDown", "ArrowUp"].includes(e.key)) e.preventDefault(); };
    window.addEventListener("wheel", block, { passive: false });
    window.addEventListener("touchmove", block, { passive: false });
    window.addEventListener("keydown", keys);
    // Keyboard and screen-reader users wait with everyone else instead of operating a page they cannot see.
    const shell = document.querySelectorAll<HTMLElement>(".route-content, .skip-link");
    shell.forEach(n => { n.inert = true; });
    const release = () => { shell.forEach(n => { n.inert = false; }); window.removeEventListener("wheel", block); window.removeEventListener("touchmove", block); window.removeEventListener("keydown", keys); };

    /** Tell the rest of the site the page is visible, once. */
    const announce = () => { if (window.__introDone) return; window.__introDone = true; window.dispatchEvent(new Event("intro:done")); };

    const draw = async () => {
      const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      const name = await nameMask(host, w, h, dpr);
      if (cancelled) return;
      // Canvases are created here, not in JSX: control can be handed to a worker only once per element.
      const [base, top] = [0, 1].map(() => { const c = document.createElement("canvas"); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); return c; });
      host.replaceChildren(base, top);
      const init: StitchInit = { ...name, w, h, dpr, duration: document.querySelector(".room-scene") ? (w < 720 ? PHONE_S : HOME_S) : PAGE_S, still };
      if (typeof base.transferControlToOffscreen === "function" && typeof Worker === "function") {
        worker = new Worker(new URL("./stitch-worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = stitched;
        worker.onerror = stitched;
        const a = base.transferControlToOffscreen(), b = top.transferControlToOffscreen();
        worker.postMessage({ type: "init", ...init, base: a, top: b }, [a, b]);
      } else piece = startStitch(base, top, init, cb => requestAnimationFrame(cb), stitched);
      requestAnimationFrame(() => el.setAttribute("data-live", ""));
    };

    // One wall-clock limit for everything, counted from mount, so a background tab can never leave the cover up.
    const deadline = performance.now() + CAP_MS;
    const life = new AbortController();
    const halt = () => cancelled || performance.now() > deadline;
    /** Wait for work, but never past the deadline. Throws once this mount is gone, which ends the sequence. */
    const until = async (work: Promise<unknown>) => {
      await Promise.race([work, wait(Math.max(0, deadline - performance.now()))]);
      if (cancelled) throw new Error("opening unmounted");
    };
    let hurry: () => void = () => {}, timer = 0;
    const skipped = new Promise<void>(r => { hurry = r; });
    const skip = (e: Event) => { if (!(e instanceof KeyboardEvent) || e.key === "Escape" || e.key === "Enter") hurry(); };
    window.addEventListener("keydown", skip, { signal: life.signal });
    el.addEventListener("pointerdown", skip, { signal: life.signal });

    const play = async () => {
      const drawing = draw().catch(stitched);
      const room = roomReady(life.signal);
      // Two frames let the cloth appear before the heavy work starts.
      await until(Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), wait(500)]));
      await until(runWarm());
      performance.mark("intro:warm");
      ScrollTrigger.refresh();
      // The lower page is walked while the room is still building; the first screens, slowly, once the room is live.
      // The first Work handover plays two clips under a moving window, the most expensive first paint on the page, so it
      // gets time in both directions. Phones have no pinned Work stage and take the whole page in large steps.
      if (!still && innerWidth < 768) await tour(el, 1, Infinity, 0.8, halt);
      else if (!still) {
        await tour(el, 1, 3.4, 0.24, halt, 110, true);
        await tour(el, 3.4, 10.5, 0.36, halt);
        await tour(el, 10.5, Infinity, 0.55, halt);
      }
      performance.mark("intro:toured");
      await until(room);
      performance.mark("intro:room");
      if (!still) await tour(el, 0, 1.7, 0.07, halt);
      await until(drawing);
      // One final measure with everything in place. After this no trigger moves again.
      ScrollTrigger.refresh();
      window.__lenis?.resize();
      worker?.postMessage({ type: "finish" });
      piece?.finish();
      await Promise.race([sewn, skipped, wait(HOME_S * 1000 + 3000)]);
      if (cancelled) return;
      root.dataset.intro = "exiting";
      window.dispatchEvent(new Event("intro:exit"));
      const ms = still ? 300 : EXIT_MS;
      if (!still) host.animate([{ transform: "scale(1.32)" }], { duration: ms, easing: "cubic-bezier(.45,0,.3,1)", fill: "forwards" });
      const fade = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "cubic-bezier(.45,0,.3,1)", fill: "forwards" });
      el.style.pointerEvents = "none";
      release();
      timer = window.setTimeout(announce, ms * 0.55);
      await Promise.race([fade.finished.catch(() => {}), wait(ms + 400)]);
      if (cancelled) return;
      announce();
      root.dataset.intro = "done";
      try { sessionStorage.setItem("intro-seen", "1"); } catch { /* storage can be unavailable */ }
      worker?.terminate();
      setMounted(false);
    };
    void play().catch(() => { /* Unmounted while playing: the cleanup below has already released everything. */ });

    return () => { cancelled = true; life.abort(); clearTimeout(timer); release(); worker?.terminate(); piece?.stop(); };
  }, []);

  if (!mounted) return null;
  return <div className="st-intro" ref={overlay} role="status" aria-label={INTRO.label}>
    <noscript><style>{".st-intro{display:none}"}</style></noscript>
    <div className="st-stage" ref={stage} />
  </div>;
}
