"use client";

// Contact glyph markup and near-viewport physics startup.
import { useEffect, useRef, type CSSProperties } from "react";
import { Noto_Sans_Bengali } from "next/font/google";
import { gsap } from "gsap";
import type { GlyphBody } from "@/lib/glyph-physics";
import { whenNearby } from "@/components/ui/when-nearby";
import "./glyph-pit.css";

const bangla = Noto_Sans_Bengali({ weight: "700", subsets: ["bengali"], preload: false, display: "swap" });
const glyphs = ["অ", "✦", "&", "{ }", "৳", "A", "S", "→", "★", "$"];
const sizes = [120, 84, 150, 96, 110, 136, 124, 86, 64, 104];
const fills = ["#2D2C33", "#2D2C33", "#2D2C33", "#2D2C33", "#DF855D", "#2D2C33", "#2D2C33", "#2D2C33", "#2D2C33", "#2D2C33"];
const inks = ["#F3F4F2", "#F3F4F2", "#F3F4F2", "#F3F4F2", "#242329", "#F3F4F2", "#F3F4F2", "#F3F4F2", "#F3F4F2", "#F3F4F2"];

export function GlyphPit() {
  const pit = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = pit.current!;
    return whenNearby(el, () => {
      let disposed = false;
      let cleanup: (() => void) | undefined;
      void import("@/lib/glyph-physics").then(physics => {
        if (disposed) return;
        const { createGlyphBodies, stepGlyphBodies, GLYPH_STEP } = physics;
        el.querySelectorAll(".falling-glyph").forEach((node, index) => {
          if (index === 0 || index === 4) node.classList.add(bangla.className);
        });
        cleanup = attachPhysics(el, { createGlyphBodies, stepGlyphBodies, GLYPH_STEP });
      }).catch(() => {});
      return () => { disposed = true; cleanup?.(); };
    });
  }, []);
  return <div className="glyph-pit" ref={pit} aria-hidden="true">{glyphs.map((glyph, i) => <span key={glyph} className="falling-glyph" style={{ "--glyph-fill": fills[i % fills.length], "--glyph-ink": inks[i % inks.length], fontSize: `calc(${sizes[i]} * .9 / 1440 * (100vw - 2 * var(--gutter)))` } as CSSProperties}>{glyph}</span>)}</div>;
}

// Starts simulation after the section approaches, with the final font metrics.
function attachPhysics(el: HTMLDivElement, { createGlyphBodies, stepGlyphBodies, GLYPH_STEP }: typeof import("@/lib/glyph-physics")) {
  const nodes = Array.from(el.children) as HTMLElement[];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let bodies: GlyphBody[] = [], width = 0, height = 0, elapsed = 0, accumulator = 0, last = 0;
  let started = false, running = false, disposed = false, visible = false;
  const previous = new Array<string>(nodes.length).fill("");
  const paint = () => bodies.forEach((b, i) => {
    const value = `translate3d(${(b.x - b.width / 2).toFixed(2)}px,${(b.y - b.height / 2).toFixed(2)}px,0) rotate(${b.angle.toFixed(2)}deg)`;
    if (value !== previous[i]) { nodes[i].style.transform = value; previous[i] = value; }
    const state = String(b.asleep);
    if (nodes[i].dataset.asleep !== state) nodes[i].dataset.asleep = state;
  });
  const stop = () => { gsap.ticker.remove(tick); running = false; el.dataset.running = "false"; nodes.forEach(node => { node.style.willChange = ""; }); };
  const tick = () => {
    if (document.hidden) { last = 0; return; }
    const now = performance.now();
    accumulator += last ? Math.min((now - last) / 1000, .05) : 0; last = now;
    let asleep = false;
    while (accumulator >= GLYPH_STEP) {
      elapsed += GLYPH_STEP; accumulator -= GLYPH_STEP;
      asleep = stepGlyphBodies(bodies, width, height, elapsed);
    }
    paint();
    if (asleep) stop();
  };
  const finish = () => {
    stop();
    for (let i = 0; i < 480 && !bodies.every(b => b.asleep); i++) { elapsed += GLYPH_STEP; stepGlyphBodies(bodies, width, height, elapsed); }
    paint();
  };
  const run = () => {
    if (!started || !bodies.length) return;
    if (!visible || document.hidden) { if (running) stop(); return; }
    if (motion.matches) { finish(); return; }
    if (!running && !bodies.every(b => b.asleep)) {
      last = 0; running = true; el.dataset.running = "true";
      nodes.forEach(node => { node.style.willChange = "transform"; }); gsap.ticker.add(tick);
    }
  };
  const visibility = () => { last = 0; run(); };
  const measure = () => {
    const nextWidth = el.clientWidth, nextHeight = el.clientHeight;
    if (nextWidth <= 0 || nextHeight <= 0) return;
    if (width === nextWidth && height === nextHeight && bodies.length) return;
    stop(); width = nextWidth; height = nextHeight;
    nodes.forEach((node, i) => { node.style.transform = "none"; previous[i] = ""; });
    const boxes = nodes.map(node => { const r = node.getBoundingClientRect(); return { width: r.width, height: r.height }; });
    bodies = createGlyphBodies(boxes, width); elapsed = accumulator = 0;
    el.dataset.physics = "true"; paint();
    if (started || motion.matches) { started = true; finish(); }
  };
  const resize = new ResizeObserver(measure);
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (entry.intersectionRatio >= .3) started = true;
    run();
  }, { threshold: [0, .3] });
  void document.fonts.load(`700 16px ${bangla.style.fontFamily}`, glyphs[0] + glyphs[4]).catch(() => []).then(() => {
    if (disposed) return;
    measure(); resize.observe(el); observer.observe(el);
  });
  motion.addEventListener("change", run); document.addEventListener("visibilitychange", visibility);
  return () => { disposed = true; stop(); resize.disconnect(); observer.disconnect(); motion.removeEventListener("change", run); document.removeEventListener("visibilitychange", visibility); };
}
