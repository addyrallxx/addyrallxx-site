"use client";

// Shares the site's GSAP clock and follows live motion preferences.

import { useEffect } from "react";

type GsapModule = typeof import("gsap");
type LenisModule = typeof import("lenis");
type LenisInstance = InstanceType<LenisModule["default"]>;

/**
 * Site-wide smooth scroll. Lenis drives native scroll; GSAP ScrollTrigger
 * observes the native scroll events Lenis dispatches.
 *
 * GSAP and Lenis are loaded via `import()` inside this effect
 * instead of top-level `import`, so they land in a chunk fetched after
 * mount rather than in the shared bundle every route pays for before first
 * paint.
 */
export default function SmoothScroll() {
  useEffect(() => {
    // Every reload starts at the top (Adnan 2026-12-20); deep links with a hash still land on their section.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (!location.hash) window.scrollTo(0, 0);
    let cancelled = false;
    let gsap: GsapModule["default"] | undefined;
    let media: ReturnType<GsapModule["default"]["matchMedia"]> | undefined;
    const visibility = () => { if (document.hidden) gsap?.ticker.sleep(); else gsap?.ticker.wake(); };
    document.addEventListener("visibilitychange", visibility);

    const start = async () => {
      const [{ default: gsapMod }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("lenis"),
      ]);
      if (cancelled) return;

      gsap = gsapMod;

      media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const lenis: LenisInstance = new Lenis({
          lerp: 0.085,
          wheelMultiplier: 0.9,
          touchMultiplier: 1.4,
        });
        const raf = (time: number) => { if (!document.hidden) lenis.raf(time * 1000); };
        gsapMod.ticker.add(raf);
        gsapMod.ticker.lagSmoothing(0);
        // No fps cap: scrolling follows the display. A 60 fps cap on a 144 or 240 Hz panel reads as judder.
        visibility();
        window.__lenis = lenis;
        // Lazy sections change the page height after ScrollTriggers are created (the page grew about 800 px after
        // load), which left pinned sections with stale start/end values and made the Work carousel skip projects.
        // Re-measure every trigger whenever the document height settles at a new value.
        let lastHeight = document.documentElement.scrollHeight;
        let refreshTimer = 0;
        const heightWatch = new ResizeObserver(() => {
          const h = document.documentElement.scrollHeight;
          if (Math.abs(h - lastHeight) < 2) return;
          lastHeight = h;
          clearTimeout(refreshTimer);
          // Never re-measure under a moving page: that is what a visible snap is. Wait until scrolling has settled.
          const settle = () => {
            if (Math.abs(lenis.velocity) > 0.05 || lenis.isScrolling) { refreshTimer = window.setTimeout(settle, 160); return; }
            void import("gsap/ScrollTrigger").then(({ ScrollTrigger }) => { ScrollTrigger.refresh(); lenis.resize(); });
          };
          refreshTimer = window.setTimeout(settle, 180);
        });
        heightWatch.observe(document.body);
        return () => {
          heightWatch.disconnect();
          clearTimeout(refreshTimer);
          gsapMod.ticker.remove(raf);
          delete window.__lenis;
          lenis.destroy();
        };
      });
    };
    // Keep Lenis initialization out of the first paint.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { void start().catch(() => {}); });
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
      media?.revert();
    };
  }, []);

  return null;
}
