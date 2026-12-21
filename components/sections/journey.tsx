"use client";

/*
 * Journey section: pinned horizontal Dhaka-to-Calgary zipper stage with
 * 1.4x horizontal title parallax plus vertical/scale settling depth.
 * Rendered by app/page.tsx.
 * Vault techniques: I01 curved seam, I03 Parallax, and single-pin scrubbed depth.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CHROME } from "@/lib/content";
import { journeyIdle, mountJourneyZipper } from "@/components/ui/journey-zipper";
import { onWarm } from "@/lib/warm";
import "./journey.css";

/** Renders the pinned Dhaka-to-Calgary journey stage with weighted typographic depth. */
export function Journey() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    let warming: Promise<void> | undefined;
    let disposed = false;

    /** Set up the pin and native-size player once the loader starts warming sections. */
    const warm = () => {
      if (disposed) return;
      if (warming) return warming;
      gsap.registerPlugin(ScrollTrigger);
      media.add({
        always: "(min-width: 0px)",
        motion: "(prefers-reduced-motion: no-preference)",
        desktop: "(min-width: 768px)",
      }, ({ conditions }) => {
        const host = el.querySelector<HTMLElement>(".journey-zipper")!;
        const timeline = conditions?.motion ? gsap.timeline({ paused: true, defaults: { ease: "none" } }) : undefined;
        const player = mountJourneyZipper(host, conditions?.desktop ? 1920 : 960, !conditions?.motion,
          progress => timeline?.progress(progress));
        const ready = player.warm();
        warming ??= ready;
        if (!timeline) return player.dispose;

        el.dataset.track = "true";
        const titles = el.querySelectorAll<HTMLElement>(".journey-title");
        timeline.eventCallback("onUpdate", () => player.paint(timeline.progress()));
        timeline
          .to(el.querySelector(".journey-track"), { x: () => -innerWidth, duration: 1 }, 0)
          .fromTo(
            titles,
            {
              x: (i: number) => (i === 0 ? 0 : innerWidth * (innerWidth < 720 ? 0.04 : 0.06)),
              y: (i: number) => (i === 0 ? 0 : innerWidth < 720 ? 10 : 18),
              scale: (i: number) => (i === 0 ? 1 : 0.96),
            },
            {
              x: (i: number) => (i === 0 ? -innerWidth * (innerWidth < 720 ? 0.04 : 0.06) : 0),
              y: (i: number) => (i === 0 ? (innerWidth < 720 ? -10 : -18) : 0),
              scale: (i: number) => (i === 0 ? 0.96 : 1),
              duration: 1,
            },
            0,
          );
        ScrollTrigger.create({
          id: "journey",
          trigger: el,
          start: "top top",
          end: () => `+=${innerWidth * (innerWidth < 720 ? 1.15 : 1.4)}`,
          pin: true,
          pinSpacing: false,
          onUpdate: trigger => player.seek(trigger.progress),
          onRefresh: trigger => {
            const progress = timeline.progress();
            timeline.invalidate().progress(1, true).progress(progress, true);
            player.seek(trigger.progress);
          },
        });

        const rx = gsap.quickTo(host, "rotationX", { duration: .9, ease: "power3.out" });
        const ry = gsap.quickTo(host, "rotationY", { duration: .9, ease: "power3.out" });
        /** Preserve the existing pointer tilt only while the zipper is on screen. */
        const move = (event: PointerEvent) => {
          if (!player.isVisible()) return;
          ry((event.clientX / innerWidth - .5) * 4);
          rx((event.clientY / innerHeight - .5) * -3);
        };
        window.addEventListener("pointermove", move, { passive: true });
        return () => {
          delete el.dataset.track;
          window.removeEventListener("pointermove", move);
          player.dispose();
        };
      });
      return warming;
    };

    const unregister = onWarm(warm);
    // This also initializes the section on builds whose loader has no warm-up hook.
    const cancelFallback = journeyIdle(() => { void warm(); });
    return () => {
      disposed = true;
      unregister();
      cancelFallback();
      media.revert();
    };
  }, []);

  return (
    <div className="journey-runway">
      <section
        className="journey seam-curve"
        ref={root}
        aria-label={CHROME.clocks.slice().reverse().map(clock => clock.city).join(" / ")}
      >
        <div className="journey-zipper" aria-hidden="true"><canvas /></div>
        <div className="journey-track">
          {CHROME.clocks.slice().reverse().map(clock => (
            <div className="journey-place" key={clock.city}>
              <h2 className="journey-title t-display-xl">{clock.city}</h2>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
