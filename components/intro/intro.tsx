"use client";

/*
 * "Blue hour stitch": the site's opening, always shown (Adnan 2026-12-20: the loader is the first cinematic
 * experience, never conditional). It doubles as the buffer while the room and media warm up in the background.
 * Rendered by app/layout.tsx. Built by Claude on vault web-patterns H08 (centre-origin horizon, aperture opens
 * from the same line) and H09 (masked lift), in Ash Form #18.
 * Sequence (about 4.4 s, waits for room:ready up to 6 s): a horizon thread draws from the centre, copper thread
 * stitches the name above it (driven by time and real room:progress), the stitch pulls taut and the line warms into
 * blue-hour window glow, then the screen opens vertically from the horizon onto the room while the name lifts away.
 * Contract kept: window.__introDone, the "intro:done" event, documentElement.dataset.intro running/exiting/done,
 * sessionStorage "intro-seen" (still written, no longer skips), reduced motion = 300 ms fade.
 * The name is painted on a canvas so it never becomes the LCP element (the room poster is).
 */
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { SITE } from "@/lib/content";
import "./intro.css";

declare global {
  interface Window {
    __introDone?: boolean;
  }
}

const STITCH_END = 2.4; // s: the name is fully stitched by now if the room is ready
const TAUT = 0.6; // s: dashes close into a solid thread, glow rises
const OPEN = 1.25; // s: the aperture opens from the horizon
const READY_WAIT = 3.4; // s: the stitch never holds longer; the poster shows and the room crossfades in when ready

/** The opening overlay. */
export function Intro() {
  const overlay = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const horizon = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const el = overlay.current, t = top.current, b = bottom.current, line = horizon.current, warm = glow.current, cv = canvas.current;
    if (!el || !t || !b || !line || !warm || !cv) return;
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cancelled = false, phase: "stitch" | "taut" | "open" | "done" = "stitch";
    let ready = !!document.querySelector(".room-scene[data-ready]");
    let real = ready ? 1 : 0;
    const start = performance.now();
    let tl: gsap.core.Timeline | undefined;

    /** Announce completion exactly once (other components wait for this). */
    const announce = () => {
      if (window.__introDone) return;
      window.__introDone = true;
      window.dispatchEvent(new Event("intro:done"));
    };
    /** Tear down and unmount. */
    const finish = () => {
      if (phase === "done") return;
      phase = "done";
      gsap.ticker.remove(tick);
      root.dataset.intro = "done";
      try { sessionStorage.setItem("intro-seen", "1"); } catch { /* storage can be unavailable */ }
      announce();
      setMounted(false);
    };

    root.dataset.intro = "running";
    if (reduced) {
      gsap.to(el, { opacity: 0, duration: 0.3, delay: 0.2, onComplete: finish });
      return () => { cancelled = true; };
    }

    // Canvas setup: the name as a dashed copper running stitch, revealed left to right.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ctx = cv.getContext("2d");
    const fontSize = () => Math.max(34, Math.min(118, window.innerWidth * 0.082));
    const size = () => {
      cv.width = Math.round(cv.clientWidth * dpr);
      cv.height = Math.round(cv.clientHeight * dpr);
    };
    size();
    /** Paint the name at stitch progress p (0..1) and tautness k (0 dashed .. 1 solid with a soft mist fill). */
    const paint = (p: number, k: number) => {
      if (!ctx) return;
      const w = cv.width, h = cv.height;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.scale(dpr, dpr);
      const cw = w / dpr, ch = h / dpr, fs = fontSize();
      const style = getComputedStyle(cv);
      ctx.font = "800 " + fs + "px " + style.fontFamily;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      try { (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = (fs * -0.01) + "px"; } catch { /* older browsers */ }
      const text = SITE.name.toUpperCase();
      const metrics = ctx.measureText(text);
      const x0 = cw / 2 - metrics.width / 2;
      const y = ch * 0.78;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0 - 8, 0, (metrics.width + 16) * p, ch);
      ctx.clip();
      if (k > 0) {
        ctx.fillStyle = "rgba(190, 207, 212, " + (0.92 * k) + ")";
        ctx.fillText(text, cw / 2, y);
      }
      ctx.lineWidth = Math.max(1.1, fs / 70);
      ctx.strokeStyle = "rgba(223, 133, 93, " + (1 - 0.55 * k) + ")";
      const dash = 7 * (1 - k) + 0.01, gap = 5 * (1 - k);
      ctx.setLineDash(k >= 1 ? [] : [dash, gap]);
      ctx.lineDashOffset = -performance.now() / 90; // the stitch creeps, like thread feeding
      ctx.strokeText(text, cw / 2, y);
      ctx.restore();
      // The needle: a small copper point at the stitch front.
      if (p < 1) {
        ctx.fillStyle = "#DF855D";
        ctx.beginPath();
        ctx.arc(x0 + metrics.width * p, y - fs * 0.36, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    let stitch = 0, taut = 0;
    /** Per-frame: stitch follows the slower of time and real progress, then hands off to the GSAP timeline. */
    const tick = () => {
      if (cancelled) return;
      const elapsed = (performance.now() - start) / 1000;
      const timeP = Math.min(1, Math.max(0, (elapsed - 0.35) / (STITCH_END - 0.35)));
      const target = Math.min(timeP, 0.35 + 0.65 * real); // never outrun real loading by much
      stitch += (target - stitch) * 0.12;
      if (phase === "stitch" && stitch > 0.995 && (ready || elapsed > READY_WAIT)) {
        stitch = 1;
        beginTaut();
      }
      if (phase === "stitch" && elapsed > READY_WAIT) { stitch = 1; beginTaut(); }
      paint(stitch, taut);
    };

    /** Taut, warm, then open: the cinematic hand-off to the room. */
    const beginTaut = () => {
      if (phase !== "stitch") return;
      phase = "taut";
      const k = { v: 0 };
      tl = gsap.timeline({ onComplete: finish });
      tl.to(k, { v: 1, duration: TAUT, ease: "power2.inOut", onUpdate: () => { taut = k.v; } }, 0)
        .to(warm, { opacity: 1, scaleX: 1, duration: TAUT + 0.3, ease: "power2.out" }, 0)
        .to(line, { backgroundColor: "rgba(242, 214, 179, 0.95)", duration: TAUT, ease: "power1.inOut" }, 0)
        .add(() => { phase = "open"; root.dataset.intro = "exiting"; }, TAUT + 0.05)
        .to(cv, { yPercent: -18, opacity: 0, filter: "blur(6px)", duration: 0.9, ease: "power3.in" }, TAUT + 0.05)
        .to(t, { yPercent: -100, duration: OPEN, ease: "cubic-bezier(.65,0,.35,1)" }, TAUT + 0.15)
        .to(b, { yPercent: 100, duration: OPEN, ease: "cubic-bezier(.65,0,.35,1)" }, TAUT + 0.15)
        .to([line, warm], { opacity: 0, duration: 0.6, ease: "power2.out" }, TAUT + 0.35)
        .add(announce, TAUT + 0.15 + OPEN * 0.55);
    };

    const onProgress = (event: Event) => {
      const p = (event as CustomEvent<{ p: number }>).detail?.p;
      if (typeof p === "number") real = Math.max(real, Math.min(1, p));
    };
    const onReady = () => { ready = true; real = 1; };
    window.addEventListener("room:progress", onProgress);
    window.addEventListener("room:ready", onReady);
    window.addEventListener("resize", size);

    // Horizon draws outward from the centre first (H08).
    gsap.fromTo(line, { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: "power2.inOut" });
    gsap.ticker.add(tick);
    const hard = window.setTimeout(() => { if (phase === "stitch") { stitch = 1; beginTaut(); } }, (READY_WAIT + 0.5) * 1000);
    const ceiling = window.setTimeout(finish, (READY_WAIT + 3) * 1000);

    return () => {
      cancelled = true;
      gsap.ticker.remove(tick);
      tl?.kill();
      clearTimeout(hard);
      clearTimeout(ceiling);
      window.removeEventListener("room:progress", onProgress);
      window.removeEventListener("room:ready", onReady);
      window.removeEventListener("resize", size);
      if (phase !== "done") root.dataset.intro = "done";
    };
  }, []);

  if (!mounted) return null;
  return (
    <div className="bh-intro" ref={overlay} aria-hidden="true">
      <div className="bh-half bh-top" ref={top} />
      <div className="bh-half bh-bottom" ref={bottom} />
      <div className="bh-glow" ref={glow} />
      <div className="bh-horizon" ref={horizon} />
      <canvas className="bh-name" ref={canvas} />
    </div>
  );
}
