"use client";

// Shared section entrance choreography, armed as each section approaches.
import { useEffect, useRef, type ReactNode } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { whenNearby } from "./when-nearby";
import { attachMagnetic } from "@/lib/magnetic";

export function SectionReveal({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    return whenNearby(el, () => {
      gsap.registerPlugin(ScrollTrigger);
      const magnets = Array.from(el.querySelectorAll<HTMLElement>(".contact-pill:not(.email-copy)")).map(button => attachMagnetic(button));
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(el.querySelector(".section-hairline"), { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "top 65%", scrub: true } });
        el.querySelectorAll<HTMLElement>(".section-line:not([data-custom-reveal] .section-line)").forEach(line => {
          gsap.fromTo(line.firstElementChild, { yPercent: 110 }, { yPercent: 0, duration: .8, ease: "expo.out", scrollTrigger: { trigger: line, start: "top 80%", once: true } });
        });
      });
      media.add("(min-width: 720px) and (prefers-reduced-motion: no-preference)", () => {
        el.querySelectorAll<HTMLElement>(".t-display-l").forEach(heading => {
          gsap.fromTo(heading, { y: 48 }, { y: -48, ease: "none", scrollTrigger: { trigger: el, start: "top bottom", end: "bottom top", scrub: .6 } });
        });
      });
      const motion = matchMedia("(prefers-reduced-motion: reduce)");
      if (motion.matches) return () => { media.revert(); magnets.forEach(cleanup => cleanup()); };
      const targets = el.querySelectorAll(".section-body:not([data-custom-reveal]), .index-row, .e92-stripe");
      const observer = new IntersectionObserver(entries => {
        // The hidden warm-up tour (components/intro/tour.ts) passes every section; reveals wait for a real visitor.
        if (document.documentElement.dataset.intro === "running") return;
        entries.forEach(entry => {
          if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); }
        });
      }, { rootMargin: "0px 0px -20% 0px" });
      targets.forEach(target => { target.classList.add("section-armed"); observer.observe(target); });
      const rearm = () => targets.forEach(target => { if (!target.classList.contains("is-visible")) { observer.unobserve(target); observer.observe(target); } });
      window.addEventListener("intro:exit", rearm, { once: true });
      const finish = () => { if (motion.matches) { targets.forEach(target => target.classList.add("is-visible")); observer.disconnect(); } };
      motion.addEventListener("change", finish);
      return () => { media.revert(); magnets.forEach(cleanup => cleanup()); observer.disconnect(); window.removeEventListener("intro:exit", rearm); motion.removeEventListener("change", finish); targets.forEach(target => target.classList.remove("section-armed")); };
    });
  }, []);
  return <div ref={ref}><span className="section-hairline" aria-hidden="true" />{children}</div>;
}
