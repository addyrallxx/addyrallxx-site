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
import { JourneyZipper } from "@/components/ui/journey-zipper";
import "./journey.css";

/** Renders the pinned Dhaka-to-Calgary journey stage with weighted typographic depth. */
export function Journey() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      el.dataset.track = "true";
      const titles = el.querySelectorAll<HTMLElement>(".journey-title");
      const mobile = innerWidth < 720;

      // Single pinned timeline: horizontal track + 1.4x place-name parallax + subtle scale/y depth.
      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            id: "journey",
            trigger: el,
            start: "top top",
            end: () => `+=${innerWidth * (innerWidth < 720 ? 1.15 : 1.4)}`,
            pin: true,
            scrub: 0.75,
            invalidateOnRefresh: true,
          },
        })
        .to(el.querySelector(".journey-track"), { x: () => -innerWidth, duration: 1 }, 0)
        .fromTo(
          titles,
          {
            x: (i: number) => (i === 0 ? 0 : innerWidth * (mobile ? 0.06 : 0.4)),
            y: (i: number) => (i === 0 ? 0 : mobile ? 16 : 28),
            scale: (i: number) => (i === 0 ? 1 : 0.93),
            opacity: (i: number) => (i === 0 ? 1 : 0.35),
          },
          {
            x: (i: number) => (i === 0 ? -innerWidth * (mobile ? 0.06 : 0.4) : 0),
            y: (i: number) => (i === 0 ? (mobile ? -14 : -24) : 0),
            scale: (i: number) => (i === 0 ? 0.94 : 1),
            opacity: (i: number) => (i === 0 ? 0.35 : 1),
            duration: 1,
          },
          0,
        );

      return () => {
        delete el.dataset.track;
      };
    });

    return () => media.revert();
  }, []);

  return (
    <section
      className="journey seam-curve"
      ref={root}
      aria-label={CHROME.clocks.slice().reverse().map(clock => clock.city).join(" / ")}
    >
      <JourneyZipper />
      <div className="journey-track">
        {CHROME.clocks.slice().reverse().map(clock => (
          <div className="journey-place" key={clock.city}>
            <h2 className="journey-title t-display-xl">{clock.city}</h2>
          </div>
        ))}
      </div>
    </section>
  );
}
