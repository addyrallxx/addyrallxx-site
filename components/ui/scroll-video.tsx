"use client";

/**
 * Standalone scroll-revealed looping video without a floating play cursor or button overlay.
 * Reduced motion keeps native video controls.
 * Called by app/work/project-media.tsx and components/sections/work.tsx.
 */

import { useEffect, useRef, type CSSProperties, type JSX } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { WORK_MEDIA } from "@/lib/work-media";
import { usePrefersReducedMotion } from "./use-reduced-motion";
import "./scroll-video.css";

export type ScrollVideoProps = { mp4: string; webm?: string; poster: string; label: string; aspect?: string; className?: string };

/** Renders a muted looping video that autoplays in view and falls back to native controls under reduced motion. */
export function ScrollVideo({ mp4, webm, poster, label, aspect = "16 / 9", className = "" }: ScrollVideoProps): JSX.Element {
  const root = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = root.current;
    const player = video.current;
    if (!el || !player) return;

    let visible = false;
    let loaded = player.hasAttribute("src");
    const opening = () => {
      const phase = document.documentElement.dataset.intro;
      return phase === "running" || phase === "exiting";
    };

    /** Playback follows visibility independently of the one-time load. */
    const sync = () => {
      if (loaded && visible && !opening() && !document.hidden && !reduced && !el.closest("[inert]")) {
        void player.play().catch(() => {
          // Keep the poster when autoplay is unavailable.
        });
      } else player.pause();
    };

    let near: IntersectionObserver | undefined;
    /** Resample proximity after opening or viewport changes. */
    const observeNear = () => {
      if (loaded || opening()) return;
      near?.disconnect();
      near = new IntersectionObserver(entries => {
        if (loaded || opening() || !entries.some(entry => entry.isIntersecting)) return;
        const small = WORK_MEDIA.puzzled.mp4 === mp4 ? WORK_MEDIA.puzzled.small : undefined;
        const phone = window.matchMedia("(max-width: 767px)").matches;
        loaded = true;
        player.preload = "auto";
        player.src = (phone && small) || webm || mp4;
        sync();
        near?.disconnect();
      }, { rootMargin: `${window.innerHeight * 1.5}px 0px` });
      near.observe(el);
    };

    const observer = new IntersectionObserver(entries => {
      visible = entries[0].intersectionRatio >= 0.25;
      sync();
    }, { threshold: [0, 0.25] });

    const active = new MutationObserver(sync);
    active.observe(el.closest(".work-card") ?? el, { attributes: true, attributeFilter: ["inert"] });
    const intro = new MutationObserver(observeNear);
    intro.observe(document.documentElement, { attributes: true, attributeFilter: ["data-intro"] });
    observeNear();
    observer.observe(player);
    window.addEventListener("resize", observeNear);
    document.addEventListener("visibilitychange", sync);

    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const frame = el.querySelector<HTMLElement>(".scroll-video-frame");
      if (!frame) return;
      // Counter-moving media within a vertical reveal.
      gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: el,
          start: "top 90%",
          end: "center 55%",
          scrub: 0.6,
          onToggle: self => {
            frame.style.willChange = self.isActive ? "clip-path" : "";
            player.style.willChange = self.isActive ? "transform" : "";
          },
        },
      })
        .fromTo(frame, { clipPath: "inset(18% 12% round 28px)" }, { clipPath: "inset(0% 0% round 14px)" }, 0)
        .fromTo(player, { scale: 1.18, yPercent: 8 }, { scale: 1, yPercent: -4 }, 0);
    });

    sync();
    return () => {
      media.revert();
      intro.disconnect();
      near?.disconnect();
      observer.disconnect();
      window.removeEventListener("resize", observeNear);
      active.disconnect();
      document.removeEventListener("visibilitychange", sync);
      player.pause();
    };
  }, [mp4, webm, reduced]);

  return (
    <figure ref={root} className={`scroll-video ${className}`} style={{ "--video-aspect": aspect } as CSSProperties}>
      <div className="scroll-video-frame">
        <video
          key={`${mp4}|${webm ?? ""}`}
          ref={video}
          muted
          playsInline
          loop
          controls={reduced}
          preload="none"
          poster={poster}
          aria-label={label}
        />
      </div>
      <figcaption className="t-small">{label}</figcaption>
    </figure>
  );
}
