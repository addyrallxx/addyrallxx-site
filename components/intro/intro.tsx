"use client";

/*
 * Ash Form (#18) frosted blue-hour preloader with copper thread draw.
 * Rendered by app/layout.tsx. Shares the site's visual language: charcoal ground,
 * subtle blue-hour dusk veil, mist type, frosted panels, and copper thread.
 * Public contract preserved: window.__introDone, window "intro:done" event,
 * documentElement.dataset.intro (running / exiting / done), sessionStorage "intro-seen",
 * reveals the room poster or ready scene, hides room UI until exit, and keeps the reduced-motion fade.
 * Vault techniques: H08 short real-progress preloader + F01 frosted glass veil.
 */
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { INTRO, SITE } from "@/lib/content";
import "./intro.css";

declare global {
  interface Window {
    __introDone?: boolean;
  }
}

const VB_W = 1000;
const CY = 22;
const REVEAL_S = 0.85;
const REPEAT_REVEAL_S = 0.7;
const FLOOR_MS = 950;
const EXIT_AT_MS = 4000;
const HARD_MS = 5400;

/** Preloader overlay with real room:progress copper thread and slow blended reveal. */
export function Intro() {
  const overlay = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const clip = useRef<SVGRectElement>(null);
  const taut = useRef<SVGLineElement>(null);
  const needle = useRef<SVGCircleElement>(null);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const el = overlay.current;
    const t = top.current;
    const b = bottom.current;
    const badge = card.current;
    const s = svg.current;
    const c = clip.current;
    const line = taut.current;
    const pin = needle.current;
    if (!el || !t || !b || !badge || !s || !c || !line || !pin) return;

    const root = document.documentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let seen = false;
    try {
      seen = sessionStorage.getItem("intro-seen") === "1";
    } catch {
      /* sessionStorage can be unavailable */
    }

    let cancelled = false;
    let exiting = false;
    let ready = !!document.querySelector(".room-scene[data-ready]");
    let real = ready ? 1 : 0;
    let draw = 0;
    let last = performance.now();
    const start = last;
    let tl: gsap.core.Timeline | undefined;
    const timers: number[] = [];
    const wordmark = badge.querySelector<HTMLCanvasElement>(".intro-wordmark")!;
    const caption = badge.querySelector<HTMLCanvasElement>(".intro-sub")!;

    /** Paint the decorative badge without competing with the room poster for LCP. */
    const paintBadge = () => {
      if (cancelled || seen || !badge.isConnected) return;
      for (const [canvas, label] of [[wordmark, SITE.name], [caption, INTRO.label]] as const) {
        const { clientWidth: width, clientHeight: height } = canvas;
        if (!width || !height) continue;
        const style = getComputedStyle(canvas), dpr = Math.min(devicePixelRatio, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        const context = canvas.getContext("2d");
        if (!context) continue;
        context.scale(dpr, dpr);
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.fontStretch = canvas === wordmark ? "expanded" : "normal";
        context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
        context.fillStyle = style.color;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(label.toUpperCase(), width / 2, height / 2, width);
      }
    };
    const badgeResize = new ResizeObserver(paintBadge);
    if (!seen) {
      badgeResize.observe(badge);
      void document.fonts.ready.then(paintBadge);
    }

    /** Announce intro completion once, update data-intro, and unmount. */
    const done = () => {
      badgeResize.disconnect();
      gsap.ticker.remove(tick);
      tl?.kill();
      try {
        sessionStorage.setItem("intro-seen", "1");
      } catch {
        /* sessionStorage can be unavailable */
      }
      root.dataset.intro = "done";
      if (!window.__introDone) {
        window.__introDone = true;
        window.dispatchEvent(new Event("intro:done"));
      }
      setMounted(false);
    };

    /** Reduced motion: no draw, clean 200 ms fade. */
    const fade = () => {
      if (exiting) return;
      exiting = true;
      gsap.ticker.remove(tick);
      root.dataset.intro = "exiting";
      el.style.pointerEvents = "none";
      tl = gsap.timeline({ onComplete: done }).to(el, {
        opacity: 0,
        duration: 0.2,
        ease: "power1.out",
      });
    };

    /** Update the copper thread clip width and leading needle position. */
    const paint = () => {
      c.setAttribute("width", String(draw * VB_W));
      pin.setAttribute("cx", String(draw * VB_W));
      pin.style.opacity = draw > 0.004 && draw < 0.996 ? "1" : "0";
    };

    /** Slow, blended reveal into the room: pull thread taut, soften badge, part frosted veils. */
    const exit = () => {
      if (exiting || cancelled) return;
      exiting = true;
      gsap.ticker.remove(tick);
      el.style.pointerEvents = "none";

      const st = { p: draw };
      const revealDur = seen ? REPEAT_REVEAL_S : REVEAL_S;
      tl = gsap.timeline({ onComplete: done });

      if (!seen) {
        if (draw < 0.995) {
          tl.to(st, {
            p: 1,
            duration: 0.26,
            ease: "power2.out",
            onUpdate: () => {
              draw = st.p;
              paint();
            },
          });
        }
        tl.set(pin, { opacity: 0 });
        tl.to(line, { opacity: 1, duration: 0.2, ease: "power2.out" });
        tl.to(
          badge,
          { opacity: 0, y: -14, scale: 0.97, duration: 0.36, ease: "power3.out" },
          "<+=0.05",
        );
      }

      tl.call(() => {
        root.dataset.intro = "exiting";
      });

      // Part the two frosted blue-hour charcoal veils while blending opacity into the room.
      tl.to(t, { yPercent: -102, opacity: 0, duration: revealDur, ease: "expo.inOut" });
      tl.to(b, { yPercent: 102, opacity: 0, duration: revealDur, ease: "expo.inOut" }, "<");
      tl.to(s, { opacity: 0, duration: 0.32, ease: "power2.out" }, "<+=0.06");
    };

    /** Advance thread smoothly using max of eased time floor and real room:progress. */
    function tick() {
      const now = performance.now();
      const dt = Math.min(64, now - last);
      last = now;
      const u = Math.min(1, (now - start) / FLOOR_MS);
      const floor = 0.62 * (1 - Math.pow(1 - u, 3));
      const target = Math.max(floor, real * 0.98);
      draw = Math.max(draw, draw + (target - draw) * (1 - Math.exp(-dt / 55)));
      paint();
      if (now - start >= EXIT_AT_MS) exit();
    }

    const onProgress = (e: Event) => {
      const p = (e as CustomEvent<{ p?: unknown }>).detail?.p;
      if (typeof p === "number" && Number.isFinite(p)) {
        real = Math.max(real, Math.min(1, Math.max(0, p)));
      }
    };

    const onReady = () => {
      ready = true;
      real = 1;
      const minHold = seen ? 360 : 1050;
      timers.push(window.setTimeout(exit, Math.max(0, minHold - (performance.now() - start))));
    };

    if (motion.matches) {
      root.dataset.intro = "running";
      fade();
      timers.push(window.setTimeout(done, 500));
    } else {
      root.dataset.intro = "running";
      // Keep the room visible through the veil while its live scene starts independently.
      const poster = document.querySelector<HTMLImageElement>(".room-poster");
      const onPoster = () => {
        timers.push(window.setTimeout(exit, Math.max(0, (seen ? 360 : 1050) - (performance.now() - start))));
      };
      if (poster) {
        if (poster.complete && poster.naturalWidth) onPoster();
        else void poster.decode().then(() => { if (!cancelled) onPoster(); }, () => {});
      } else onPoster();
      window.addEventListener("room:progress", onProgress);
      window.addEventListener("room:ready", onReady);
      void document.fonts.ready.then(() => {
        real = Math.max(real, 0.25);
      });
      if (ready) onReady();

      if (seen) {
        s.style.display = "none";
        badge.style.display = "none";
        timers.push(window.setTimeout(exit, 900));
      } else {
        gsap.fromTo(
          badge,
          { opacity: 0, y: 12, scale: 0.98 },
          { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: "power3.out" },
        );
        paint();
        gsap.ticker.add(tick);
      }
    }

    timers.push(window.setTimeout(done, HARD_MS));

    return () => {
      cancelled = true;
      badgeResize.disconnect();
      gsap.ticker.remove(tick);
      timers.forEach(clearTimeout);
      tl?.kill();
      window.removeEventListener("room:progress", onProgress);
      window.removeEventListener("room:ready", onReady);
      if (!window.__introDone) root.dataset.intro = "done";
    };
  }, []);

  if (!mounted) return null;

  return (
    <div className="intro thread-intro" ref={overlay} aria-hidden="true" aria-label={INTRO.label}>
      <div className="intro-half intro-half-top" ref={top} />
      <div className="intro-half intro-half-bottom" ref={bottom} />
      <svg
        className="intro-thread-svg"
        ref={svg}
        viewBox={`0 0 ${VB_W} 44`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <clipPath id="intro-reveal">
            <rect ref={clip} x="0" y="0" width="0" height="44" />
          </clipPath>
        </defs>
        <line
          className="intro-thread-track"
          vectorEffect="non-scaling-stroke"
          x1="0"
          y1={CY}
          x2={VB_W}
          y2={CY}
        />
        <g clipPath="url(#intro-reveal)">
          <line
            className="intro-thread-stroke intro-stitch-run"
            vectorEffect="non-scaling-stroke"
            x1="0"
            y1={CY}
            x2={VB_W}
            y2={CY}
          />
        </g>
        <line
          ref={taut}
          className="intro-thread-stroke intro-taut"
          vectorEffect="non-scaling-stroke"
          x1="0"
          y1={CY}
          x2={VB_W}
          y2={CY}
        />
        <circle ref={needle} className="intro-needle" cx="0" cy={CY} r="3" />
      </svg>
      <div className="intro-card" ref={card}>
        <canvas className="intro-wordmark" />
        <canvas className="intro-sub" />
      </div>
    </div>
  );
}
