"use client";

// Scroll and entrance choreography for /school. Renders nothing; it finds the markup in app/school/page.tsx
// by data attributes. Hidden states are armed here (never from server markup), only under no-preference motion.
import { useEffect } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/** Resolves once the intro has finished and no page wipe covers the screen (or after a 4 s safety timeout). */
function whenUncovered(): Promise<void> {
  const root = document.documentElement;
  const open = () => root.dataset.intro === "done" && !root.dataset.transition;
  return new Promise(resolve => {
    if (open()) return resolve();
    const stop = () => { gate.disconnect(); clearTimeout(timer); resolve(); };
    const gate = new MutationObserver(() => { if (open()) stop(); });
    gate.observe(root, { attributes: true, attributeFilter: ["data-intro", "data-transition"] });
    const timer = setTimeout(stop, 4000);
  });
}

export function SchoolMotion() {
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const page = document.querySelector<HTMLElement>(".sc-page")!;
    const q = <T extends Element = HTMLElement>(s: string) => Array.from(page.querySelectorAll<T>(s));
    let dead = false;
    // Pause the CSS drift when the hero is offscreen or the tab is hidden.
    const field = page.querySelector<HTMLElement>(".sc-field")!;
    const vis = () => field.classList.toggle("is-paused", document.hidden);
    document.addEventListener("visibilitychange", vis);
    const mm = gsap.matchMedia();
    mm.add({ motion: "(prefers-reduced-motion: no-preference)", wide: "(min-width: 900px)" }, ctx => {
      const { wide } = ctx.conditions as { wide: boolean };
      const travel = wide ? 1 : .55; // shorter travel on phones
      const rises = q("[data-sc-rise]");
      const fades = q("[data-sc-fade]");
      const facts = q("[data-sc-facts] > div");
      const panel = q("[data-sc-facts]");
      gsap.set(rises, { yPercent: 110 });
      gsap.set(fades, { opacity: 0, y: 24 * travel });
      gsap.set(panel, { opacity: 0, y: 40 * travel });
      gsap.set(facts, { opacity: 0, y: 20 * travel });
      whenUncovered().then(() => {
        if (dead) return;
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.to(rises, { yPercent: 0, duration: .9, stagger: .09 }, 0)
          .to(fades, { opacity: 1, y: 0, duration: .9 }, .25)
          .to(panel, { opacity: 1, y: 0, duration: 1 }, .4)
          .to(facts, { opacity: 1, y: 0, duration: .9, stagger: .09 }, .55);
      });
      // Hero field drifts slowly in CSS and parallaxes at 0.3x of scroll.
      gsap.to(".sc-field", { y: () => page.querySelector<HTMLElement>(".sc-hero")!.offsetHeight * .3, ease: "none", scrollTrigger: { trigger: ".sc-hero", start: "top top", end: "bottom top", scrub: .8, onToggle: s => field.classList.toggle("is-off", !s.isActive) } });
      // Chapter titles: masked rise once as each enters.
      q("[data-sc-title]").forEach(t => {
        gsap.set(t, { yPercent: 110 });
        gsap.to(t, { yPercent: 0, duration: .9, ease: "expo.out", scrollTrigger: { trigger: t, start: "top 85%", once: true } });
      });
      // Cards scale .96 to 1 and fade in; their media drifts against the scroll.
      q("[data-sc-card]").forEach(card => {
        gsap.fromTo(card, { scale: .96, opacity: 0, y: 70 * travel }, { scale: 1, opacity: 1, y: 0, ease: "none", scrollTrigger: { trigger: card, start: "top 95%", end: "top 55%", scrub: .8 } });
        const inner = card.querySelector(".sc-media-in");
        if (inner) gsap.fromTo(inner, { yPercent: -5 * travel, scale: 1.08 }, { yPercent: 5 * travel, scale: 1.08, ease: "none", scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: .8 } });
      });
      // Copper thread fills as the chapters scroll past.
      gsap.fromTo(".sc-thread i", { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: { trigger: ".sc-chapters", start: "top 60%", end: "bottom 60%", scrub: .8 } });
      // Video plays only while in view; preload stays "none" until it is near.
      const videos = q<HTMLVideoElement>("[data-sc-video]");
      const near = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) e.target.setAttribute("preload", "metadata"); }), { rootMargin: "100% 0px" });
      const live = new IntersectionObserver(es => es.forEach(e => { const v = e.target as HTMLVideoElement; if (e.isIntersecting && !document.hidden) v.play().catch(() => {}); else v.pause(); }), { threshold: .35 });
      videos.forEach(v => { near.observe(v); live.observe(v); });
      return () => { near.disconnect(); live.disconnect(); videos.forEach(v => v.pause()); };
    });
    return () => { dead = true; document.removeEventListener("visibilitychange", vis); mm.revert(); };
  }, []);
  return null;
}
