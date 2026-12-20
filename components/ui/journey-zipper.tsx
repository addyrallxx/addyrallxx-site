"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Pre-rendered Cycles sequence (assets-src/blender/zipper.py): a gold zipper closes Dhaka to Calgary.
const FRAMES = 240;
const src = (size: number, i: number) => `/journey-ashform/zip-${size}/${String(i).padStart(3, "0")}.webp`;

export function JourneyZipper() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!, section = el.closest<HTMLElement>(".journey")!;
    const canvas = el.querySelector("canvas")!, ctx = canvas.getContext("2d", { alpha: false })!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const images: (ImageBitmap | undefined)[] = [];
    let size = 0, generation = 0, stopped = false, visible = false, paints = 0;
    let target = reduced ? FRAMES - 1 : 0, current = target, shown = -1, raf = 0;

    // Draw only when the requested frame or canvas dimensions change.
    const draw = () => {
      raf = 0;
      if (stopped) return;
      const index = Math.round(current), img = images[index];
      if (img && index !== shown) {
        const cw = canvas.width, ch = canvas.height, scale = Math.max(cw / img.width, ch / img.height);
        ctx.drawImage(img, (cw - img.width * scale) / 2, (ch - img.height * scale) / 2, img.width * scale, img.height * scale);
        shown = index; el.dataset.frame = String(index); el.dataset.paints = String(++paints);
      }
      if (visible && !document.hidden && Math.abs(target - current) >= .01) {
        current += (target - current) * .18;
        schedule();
      }
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(draw); };
    // Load all frames in idle time, with bounded concurrent fetches and decoding.
    const load = (nextSize: number) => {
      size = nextSize;
      const version = ++generation;
      images.forEach(image => image?.close()); images.length = 0; shown = -1;
      let next = 0, count = 0;
      const worker = async () => {
        while (!stopped && version === generation) {
          const index = next++; if (index >= FRAMES) return;
          try {
            const response = await fetch(src(size, index));
            if (!response.ok) continue;
            const bitmap = await createImageBitmap(await response.blob());
            if (stopped || version !== generation) { bitmap.close(); return; }
            images[index] = bitmap;
            if (++count === FRAMES) el.dataset.ready = "true";
            if (index === Math.round(current)) schedule();
          } catch { /* Keep the last painted frame if an asset fails. */ }
        }
      };
      const start = () => { if (!stopped && version === generation) for (let i = 0; i < 4; i++) void worker(); };
      if ("requestIdleCallback" in window) window.requestIdleCallback(start, { timeout: 2000 });
      else setTimeout(start, 0);
    };
    // Match the canvas backing size to its source without upscaling.
    const fit = () => {
      const r = el.getBoundingClientRect(), nextSize = devicePixelRatio * r.width > 1200 ? 1920 : 960;
      const scale = Math.min(devicePixelRatio, 2, nextSize / Math.max(r.width, 1));
      canvas.width = Math.round(r.width * scale); canvas.height = Math.round(r.height * scale); shown = -1;
      if (size !== nextSize) load(nextSize); else schedule();
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; el.dataset.running = String(visible && !document.hidden);
      if (visible) schedule();
    });
    seen.observe(section);
    const resize = new ResizeObserver(fit); resize.observe(el);

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.create({ trigger: section, start: "top top", end: () => `+=${innerWidth * 1.4}`, invalidateOnRefresh: true, onUpdate: self => { target = self.progress * (FRAMES - 1); schedule(); } });
      // The camera leans with the pointer, transform only.
      const rx = gsap.quickTo(el, "rotationX", { duration: .9, ease: "power3.out" }), ry = gsap.quickTo(el, "rotationY", { duration: .9, ease: "power3.out" });
      const move = (e: PointerEvent) => { if (!visible) return; ry((e.clientX / innerWidth - .5) * 4); rx((e.clientY / innerHeight - .5) * -3); };
      addEventListener("pointermove", move, { passive: true });
      return () => removeEventListener("pointermove", move);
    });
    const onVis = () => { el.dataset.running = String(visible && !document.hidden); if (visible && !document.hidden) schedule(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { stopped = true; generation++; cancelAnimationFrame(raf); images.forEach(img => img?.close()); media.revert(); seen.disconnect(); resize.disconnect(); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  return <div className="journey-zipper" ref={host} aria-hidden="true"><canvas /></div>;
}
