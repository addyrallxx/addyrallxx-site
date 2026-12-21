"use client";

/**
 * Standalone scroll-revealed looping video without a floating play cursor or button overlay.
 * Reduced motion keeps native video controls.
 * Called by app/work/project-media.tsx and components/sections/work.tsx.
 */

import { useEffect, useRef, type CSSProperties, type JSX } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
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
    let loaded = false;

    const play = () => {
      void player.play().catch(() => {
        // Keep the poster when autoplay is unavailable.
      });
    };

    const sync = () => {
      if (visible && !document.hidden && !reduced && !el.closest("[inert]")) play();
      else player.pause();
    };

    const near = new IntersectionObserver(entries => {
      if (!loaded && entries.some(entry => entry.isIntersecting)) {
        loaded = true;
        player.preload = "metadata";
        player.load();
        sync();
        near.disconnect();
      }
    }, { rootMargin: "150% 0px" });

    const observer = new IntersectionObserver(entries => {
      visible = entries[0].intersectionRatio >= 0.25;
      sync();
    }, { threshold: [0, 0.25] });

    const active = new MutationObserver(sync);
    active.observe(el.closest(".work-card") ?? el, { attributes: true, attributeFilter: ["inert"] });
    near.observe(el);
    observer.observe(player);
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
      near.disconnect();
      observer.disconnect();
      active.disconnect();
      document.removeEventListener("visibilitychange", sync);
      player.pause();
    };
  }, [mp4, webm, reduced]);

  return (
    <figure ref={root} className={`scroll-video ${className}`} style={{ "--video-aspect": aspect } as CSSProperties}>
      <div className="scroll-video-frame">
        <video
          ref={video}
          muted
          playsInline
          loop
          controls={reduced}
          preload="none"
          poster={poster}
          aria-label={label}
        >
          {webm && <source src={webm} type="video/webm" />}
          <source src={mp4} type="video/mp4" />
        </video>
      </div>
      <figcaption className="t-small">{label}</figcaption>
    </figure>
  );
}
