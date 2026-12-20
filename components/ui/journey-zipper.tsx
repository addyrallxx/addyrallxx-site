"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

// Pre-rendered Cycles sequence (assets-src/blender/zipper.py): a gold zipper closes Dhaka to Calgary.
const FRAMES = 240;
const CACHE_SIZE = 32;
const src = (size: number, i: number) => `/journey-ashform/zip-${size}/${String(i).padStart(3, "0")}.webp`;

export function JourneyZipper() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current!, section = el.closest<HTMLElement>(".journey")!;
    const canvas = el.querySelector("canvas")!, ctx = canvas.getContext("2d", { alpha: false })!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const images = new Map<number, ImageBitmap>();
    const failed = new Set<number>();
    const pending = new Set<number>();
    let size = 0, generation = 0, stopped = false, visible = false, paints = 0;
    let target = reduced ? FRAMES - 1 : 0, current = target, shown = -1, raf = 0;
    let nearby = false, idle = 0, timer = 0;

    // Draw only when the requested frame or canvas dimensions change.
    const draw = () => {
      raf = 0;
      if (stopped || !visible || document.hidden) return;
      const wanted = Math.round(current);
      let index = -Infinity;
      for (const key of images.keys()) if (Math.abs(key - wanted) < Math.abs(index - wanted)) index = key;
      const img = images.get(index);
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
    const schedule = () => { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(draw); };
    // Favor the scrub destination and nearby frames. Keep decoded bitmaps within a fixed memory budget.
    const queue = () => {
      if (stopped || !nearby || document.hidden || !size || idle || timer || pending.size) return;
      const center = Math.round(target), direction = target < current ? -1 : 1;
      const order = reduced ? [center] : [center, Math.round(current)];
      if (!reduced) for (let i = 1; i <= 12; i++) order.push(center + direction * i, center - direction * i);
      const batch = [...new Set(order)].filter(index => index >= 0 && index < FRAMES && !images.has(index) && !failed.has(index)).slice(0, 3);
      if (!batch.length) return;
      const start = () => {
        idle = timer = 0;
        if (!nearby || document.hidden || stopped) return;
        const version = generation;
        void Promise.all(batch.map(async index => {
          pending.add(index);
          try {
            const response = await fetch(src(size, index));
            if (!response.ok) throw new Error("Missing zipper frame");
            const blob = await response.blob();
            if (!nearby || document.hidden || version !== generation) return;
            const bitmap = await createImageBitmap(blob);
            if (stopped || version !== generation || !nearby || document.hidden) { bitmap.close(); return; }
            images.set(index, bitmap);
            if (images.size > CACHE_SIZE) {
              const destination = Math.round(target);
              let farthest = index;
              for (const key of images.keys()) if (Math.abs(key - destination) > Math.abs(farthest - destination)) farthest = key;
              images.get(farthest)?.close(); images.delete(farthest);
            }
            el.dataset.ready = "true";
            schedule();
          } catch {
            if (version === generation) failed.add(index);
          } finally { pending.delete(index); }
        })).then(queue);
      };
      if (window.requestIdleCallback) idle = window.requestIdleCallback(start, { timeout: 500 });
      else timer = window.setTimeout(start, 16);
    };
    // Match the canvas backing size to its source without upscaling.
    const fit = () => {
      const r = el.getBoundingClientRect(), nextSize = innerWidth >= 768 && devicePixelRatio * r.width > 1200 ? 1920 : 960;
      const scale = Math.min(devicePixelRatio, 2, nextSize / Math.max(r.width, 1));
      canvas.width = Math.round(r.width * scale); canvas.height = Math.round(r.height * scale); shown = -1;
      if (size !== nextSize) {
        size = nextSize; generation++;
        images.forEach(image => image.close()); images.clear(); failed.clear();
      }
      queue(); schedule();
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; el.dataset.running = String(visible && !document.hidden);
      if (visible) schedule();
    });
    seen.observe(section);
    // Pixels keep the lookahead relative to viewport height, including on narrow phones.
    let approach: IntersectionObserver;
    const observeApproach = () => {
      approach?.disconnect();
      approach = new IntersectionObserver(([entry]) => { nearby = entry.isIntersecting; queue(); }, { rootMargin: `${innerHeight * 2}px 0px` });
      approach.observe(section);
    };
    observeApproach();
    window.addEventListener("resize", observeApproach);
    const resize = new ResizeObserver(fit); resize.observe(el);

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.create({ trigger: section, start: "top top", end: () => `+=${innerWidth * 1.4}`, invalidateOnRefresh: true, onUpdate: self => { target = self.progress * (FRAMES - 1); schedule(); queue(); } });
      // The camera leans with the pointer, transform only.
      const rx = gsap.quickTo(el, "rotationX", { duration: .9, ease: "power3.out" }), ry = gsap.quickTo(el, "rotationY", { duration: .9, ease: "power3.out" });
      const move = (e: PointerEvent) => { if (!visible || document.hidden) return; ry((e.clientX / innerWidth - .5) * 4); rx((e.clientY / innerHeight - .5) * -3); };
      addEventListener("pointermove", move, { passive: true });
      return () => removeEventListener("pointermove", move);
    });
    const onVis = () => { el.dataset.running = String(visible && !document.hidden); schedule(); queue(); };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stopped = true; generation++; cancelAnimationFrame(raf); window.cancelIdleCallback?.(idle); clearTimeout(timer);
      images.forEach(img => img.close()); media.revert(); seen.disconnect(); approach.disconnect(); resize.disconnect();
      window.removeEventListener("resize", observeApproach); document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return <div className="journey-zipper" ref={host} aria-hidden="true"><canvas /></div>;
}
