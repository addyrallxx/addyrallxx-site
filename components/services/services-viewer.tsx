"use client";

/**
 * ServicesViewer: fixed 4:3 evidence viewer for the Services section.
 * Rendered by components/sections/services.tsx with no props.
 * Desktop (>= 900px, motion allowed) pins for 210svh across three 70svh
 * changes with a bottom-up mask reveal over 24svh and a 1.04 to 1 settle.
 * Phone (< 900px) and reduced motion render four stacked entries without pinning.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SERVICES } from "@/lib/content";
import { WORK_MEDIA, type WorkMedia } from "@/lib/work-media";
import "./services-viewer.css";

type EvidenceItem =
  | {
      kind: "video";
      poster: string;
      mp4: string;
      webm?: string;
      alt: string;
      fit: "contain" | "cover";
    }
  | {
      kind: "slides";
      slides: string[];
      poster: string;
      alt: string;
    }
  | {
      kind: "image";
      src: string;
      srcSet?: string;
      sizes?: string;
      alt: string;
      fit: "contain" | "cover";
    };

const DEALERSHIP_IMAGE = "/services/dealership@2x.webp";
const DEALERSHIP_SRCSET = "/services/dealership.webp 1000w, /services/dealership@2x.webp 2000w";
const SLIDE_INTERVAL_MS = 3200;
const PIN_SVH = 210;
const SEGMENTS = 3;
// Each 70svh segment holds for 46svh, then reveals the next item over 24svh.
const REVEAL_FRACTION = 24 / 70;
const HOLD_FRACTION = 1 - REVEAL_FRACTION;
// Matches the S curve cubic-bezier(0.65, 0, 0.35, 1) from REDESIGN-1220.md.
const BEZIER_P1X = 0.65;
const BEZIER_P2X = 0.35;

/** Evaluates a 1D cubic bezier for control points (0, p1, p2, 1). */
function sampleBezier(t: number, p1: number, p2: number): number {
  const u = 1 - t;
  return 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t;
}

/** Evaluates cubic-bezier(0.65, 0, 0.35, 1) for a normalised input in [0, 1]. */
function easeInOutS(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Binary search converges quickly and stays strictly monotonic for this curve.
  let low = 0;
  let high = 1;
  for (let i = 0; i < 12; i += 1) {
    const mid = (low + high) / 2;
    const estimate = sampleBezier(mid, BEZIER_P1X, BEZIER_P2X);
    if (estimate < x) low = mid;
    else high = mid;
  }
  return sampleBezier((low + high) / 2, 0, 1);
}

/** Maps each service index to its evidence asset from WORK_MEDIA or the dealership photo. */
function getEvidence(index: number, alt: string): EvidenceItem {
  const lookup: (WorkMedia | null)[] = [
    WORK_MEDIA["totaltex-web"] ?? null,
    WORK_MEDIA["totaltex-ops"] ?? null,
    WORK_MEDIA["meridian"] ?? null,
    null,
  ];
  const entry = lookup[index];
  if (!entry) {
    return {
      kind: "image",
      src: DEALERSHIP_IMAGE,
      srcSet: DEALERSHIP_SRCSET,
      sizes: "(min-width: 900px) 54vw, 100vw",
      alt,
      fit: "cover",
    };
  }
  if (entry.kind === "slides" && entry.slides && entry.slides.length > 0) {
    return {
      kind: "slides",
      slides: entry.slides,
      poster: entry.poster,
      alt,
    };
  }
  if (entry.kind === "video" && entry.mp4) {
    return {
      kind: "video",
      poster: entry.poster,
      mp4: entry.mp4,
      webm: entry.webm,
      alt,
      fit: "contain",
    };
  }
  return { kind: "image", src: entry.poster, alt, fit: "contain" };
}

/** Cycles real product screenshots with a slow zoom to 1.06 and a 3.2s cross-fade. */
function SlidesEvidence({
  slides,
  alt,
  active,
}: {
  slides: string[];
  alt: string;
  active: boolean;
}) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [prevIndex, setPrevIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!active || slides.length < 2) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      setSlideIndex((current) => {
        setPrevIndex(current);
        return (current + 1) % slides.length;
      });
    }, SLIDE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [active, slides.length]);

  return (
    <div className="sv-slides" data-slide-index={slideIndex}>
      {slides.map((src, index) => {
        const isCurrent = index === slideIndex;
        const isPrev = index === prevIndex && !isCurrent;
        return (
          <img
            key={src}
            src={src}
            alt={isCurrent ? alt : ""}
            aria-hidden={!isCurrent}
            className={`sv-slide${isCurrent ? " is-active" : ""}${isPrev ? " is-prev" : ""}`}
            loading={index === 0 ? "eager" : "lazy"}
            decoding="async"
          />
        );
      })}
    </div>
  );
}

/** Converts a desktop click/focus selection to its settled scroll progress. */
function settledProgress(index: number): number {
  return Math.max(0, Math.min(1, index / SEGMENTS));
}

export function ServicesViewer() {
  const rootRef = useRef<HTMLElement>(null);
  const layerRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mediaRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const stackVideoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const prevActiveRef = useRef<number | null>(null);
  const loadedRef = useRef(false);
  const [active, setActive] = useState(0);
  const [isManual, setIsManual] = useState(false);
  const [nearViewport, setNearViewport] = useState(false);

  const items = SERVICES.items.map((item, index) => ({
    ...item,
    index,
    evidence: getEvidence(index, item.name),
  }));

  /** Applies clip-path mask and 1.04 to 1 scale directly to DOM layers during scroll scrub. */
  const applyScrollProgress = useCallback((progress: number) => {
    const clamped = Math.max(0, Math.min(1, progress));
    const scaled = clamped * SEGMENTS;
    let nextActive = 0;

    for (let i = 1; i <= SEGMENTS; i += 1) {
      const segStart = i - 1;
      let reveal = 0;
      if (scaled >= i) {
        reveal = 1;
      } else if (scaled > segStart + HOLD_FRACTION) {
        reveal = (scaled - (segStart + HOLD_FRACTION)) / REVEAL_FRACTION;
      }
      const eased = easeInOutS(reveal);
      const layer = layerRefs.current[i];
      const inner = mediaRefs.current[i];
      if (layer) {
        const clampedReveal = Math.max(0, Math.min(1, eased));
        layer.style.clipPath = `inset(${(1 - clampedReveal) * 100}% 0% 0% 0% round 16px)`;
        layer.style.visibility = clampedReveal <= 0.001 ? "hidden" : "visible";
      }
      if (inner) {
        inner.style.transform = `scale(${1.04 - 0.04 * eased})`;
      }
      if (reveal >= 0.5) {
        nextActive = i;
      }
    }

    setActive((prev) => (prev === nextActive ? prev : nextActive));
  }, []);

  /** Selects a service item via click or keyboard focus. */
  const selectService = useCallback(
    (index: number, shouldScroll: boolean) => {
      setIsManual(true);
      setActive(index);

      // Clear inline scrub transforms so CSS transitions handle the 480ms mask swap.
      for (let i = 1; i <= SEGMENTS; i += 1) {
        const layer = layerRefs.current[i];
        const inner = mediaRefs.current[i];
        if (layer) {
          layer.style.clipPath = "";
          layer.style.visibility = "";
        }
        if (inner) inner.style.transform = "";
      }

      if (!shouldScroll || !rootRef.current) return;
      const isDesktop = window.matchMedia("(min-width: 900px)").matches;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!isDesktop || reduced) return;

      const rect = rootRef.current.getBoundingClientRect();
      const top = rect.top + window.scrollY;
      const travel = Math.max(0, rootRef.current.offsetHeight - window.innerHeight);
      const targetY = top + travel * settledProgress(index);

      const lenis = (window as Window & { __lenis?: { scrollTo: (y: number, opts?: { duration?: number; immediate?: boolean }) => void } }).__lenis;
      if (lenis) {
        lenis.scrollTo(targetY, { duration: 0.48 });
      } else {
        window.scrollTo({ top: targetY, behavior: "smooth" });
      }
    },
    []
  );

  // Defer video source attachment until the section is within 1.5 viewports.
  useEffect(() => {
    const root = rootRef.current;
    if (!root || nearViewport) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: "150% 0px 150% 0px" }
    );
    observer.observe(root);
    return () => observer.disconnect();
  }, [nearViewport]);

  // Sync video playback: set muted as a property before play(), restart from 0 on activation.
  useEffect(() => {
    if (!nearViewport) return;
    const justLoaded = !loadedRef.current;
    if (justLoaded) {
      loadedRef.current = true;
      [...videoRefs.current, ...stackVideoRefs.current].forEach((video) => {
        if (video) video.load();
      });
    }

    const isDesktop = window.matchMedia("(min-width: 900px)").matches;
    const isBecomingActive = prevActiveRef.current !== active;
    prevActiveRef.current = active;

    videoRefs.current.forEach((video, index) => {
      if (!video) return;
      if (isDesktop && index === active) {
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.loop = true;
        if (isBecomingActive) {
          try {
            video.currentTime = 0;
          } catch {
            // Metadata may not be ready yet; playback starts at 0.
          }
        }
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      } else {
        video.pause();
      }
    });

    stackVideoRefs.current.forEach((video) => {
      if (!video) return;
      if (!isDesktop) {
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.loop = true;
        const playPromise = video.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      } else {
        video.pause();
      }
    });
  }, [active, nearViewport]);

  // Attach ScrollTrigger on desktop only when reduced motion is not requested.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    mm.add(
      {
        desktop: "(min-width: 900px)",
        reduce: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const { desktop, reduce } = context.conditions ?? {};
        if (!desktop || reduce) {
          // Reset any inline mask/scale styles so static/mobile CSS governs.
          for (let i = 1; i <= SEGMENTS; i += 1) {
            const layer = layerRefs.current[i];
            const inner = mediaRefs.current[i];
            if (layer) {
              layer.style.clipPath = "";
              layer.style.visibility = "";
            }
            if (inner) inner.style.transform = "";
          }
          return;
        }

        const trigger = ScrollTrigger.create({
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: true,
          onUpdate: (self) => {
            setIsManual(false);
            applyScrollProgress(self.progress);
          },
        });

        applyScrollProgress(trigger.progress);

        return () => {
          trigger.kill();
        };
      }
    );

    return () => mm.revert();
  }, [applyScrollProgress]);

  return (
    <section
      ref={rootRef}
      className="home-section sv-section"
      aria-labelledby="services-heading"
      data-active-service={active}
      data-manual={isManual ? "true" : "false"}
      style={{ ["--sv-pin-svh" as string]: `${PIN_SVH}svh` }}
    >
      <div className="sv-stage">
        <div className="sv-grid">
          <div className="sv-left">
            <h2 className="sv-heading" id="services-heading">
              {SERVICES.lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </h2>

            <div className="sv-list" role="tablist" aria-label={SERVICES.label}>
              {items.map((item) => {
                const isActive = active === item.index;
                return (
                  <div
                    key={item.name}
                    className={`sv-item${isActive ? " is-active" : ""}`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls={`sv-panel-${item.index}`}
                      id={`sv-tab-${item.index}`}
                      className="sv-trigger"
                      onClick={() => selectService(item.index, true)}
                      onFocus={() => selectService(item.index, false)}
                    >
                      <span className="sv-title">{item.name}</span>
                    </button>
                    {isActive && (
                      <p className="sv-desc">{item.line}</p>
                    )}
                  </div>
                );
              })}
            </div>

            <a className="sv-cta" href="#contact">
              {SERVICES.cta}
            </a>
          </div>

          <div className="sv-right">
            <div className="sv-window" aria-live="polite">
              {items.map((item) => {
                const isActive = active === item.index;
                const isRevealed = item.index <= active;
                return (
                  <div
                    key={item.name}
                    ref={(el) => {
                      layerRefs.current[item.index] = el;
                    }}
                    id={`sv-panel-${item.index}`}
                    role="tabpanel"
                    aria-labelledby={`sv-tab-${item.index}`}
                    aria-hidden={!isActive}
                    className={`sv-layer${item.index === 0 ? " is-base" : ""}${isRevealed ? " is-revealed" : ""}`}
                  >
                    <div
                      ref={(el) => {
                        mediaRefs.current[item.index] = el;
                      }}
                      className="sv-media-wrap"
                    >
                      {item.evidence.kind === "video" ? (
                        <video
                          ref={(el) => {
                            videoRefs.current[item.index] = el;
                          }}
                          className={`sv-media-el${item.evidence.fit === "contain" ? " sv-media-el--contain" : ""}`}
                          muted
                          autoPlay={nearViewport && item.index === 0}
                          loop
                          playsInline
                          preload="none"
                          poster={item.evidence.poster}
                          aria-label={item.evidence.alt}
                        >
                          {nearViewport && (
                            <>
                              <source src={item.evidence.mp4} type="video/mp4" />
                              {item.evidence.webm && (
                                <source src={item.evidence.webm} type="video/webm" />
                              )}
                            </>
                          )}
                        </video>
                      ) : item.evidence.kind === "slides" ? (
                        <SlidesEvidence
                          slides={item.evidence.slides}
                          alt={item.evidence.alt}
                          active={isActive}
                        />
                      ) : item.evidence.srcSet ? (
                        <img
                          src={item.evidence.src}
                          srcSet={item.evidence.srcSet}
                          sizes={item.evidence.sizes}
                          alt={item.evidence.alt}
                          className={`sv-media-el${item.evidence.fit === "contain" ? " sv-media-el--contain" : ""}`}
                          decoding="async"
                        />
                      ) : (
                        <Image
                          src={item.evidence.src}
                          alt={item.evidence.alt}
                          fill
                          sizes="(min-width: 900px) 54vw, 100vw"
                          className={`sv-media-el${item.evidence.fit === "contain" ? " sv-media-el--contain" : ""}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Phone layout (< 900px): four stacked entries with evidence directly beneath each. */}
        <div className="sv-stack">
          <div className="sv-stack-list">
            {items.map((item) => (
              <article key={item.name} className="sv-stack-item">
                <h3 className="sv-stack-title">{item.name}</h3>
                <p className="sv-stack-desc">{item.line}</p>
                <div className="sv-stack-window">
                  {item.evidence.kind === "video" ? (
                    <video
                      ref={(el) => {
                        stackVideoRefs.current[item.index] = el;
                      }}
                      className={`sv-media-el${item.evidence.fit === "contain" ? " sv-media-el--contain" : ""}`}
                      muted
                      autoPlay={nearViewport}
                      loop
                      playsInline
                      preload="none"
                      poster={item.evidence.poster}
                      aria-label={item.evidence.alt}
                    >
                      {nearViewport && (
                        <>
                          <source src={item.evidence.mp4} type="video/mp4" />
                          {item.evidence.webm && (
                            <source src={item.evidence.webm} type="video/webm" />
                          )}
                        </>
                      )}
                    </video>
                  ) : item.evidence.kind === "slides" ? (
                    <SlidesEvidence
                      slides={item.evidence.slides}
                      alt={item.evidence.alt}
                      active
                    />
                  ) : item.evidence.srcSet ? (
                    <img
                      src={item.evidence.src}
                      srcSet={item.evidence.srcSet}
                      sizes="100vw"
                      alt={item.evidence.alt}
                      className={`sv-media-el${item.evidence.fit === "contain" ? " sv-media-el--contain" : ""}`}
                      decoding="async"
                    />
                  ) : (
                    <Image
                      src={item.evidence.src}
                      alt={item.evidence.alt}
                      fill
                      sizes="100vw"
                      className={`sv-media-el${item.evidence.fit === "contain" ? " sv-media-el--contain" : ""}`}
                    />
                  )}
                </div>
              </article>
            ))}
          </div>
          <a className="sv-cta sv-stack-cta" href="#contact">
            {SERVICES.cta}
          </a>
        </div>
      </div>
    </section>
  );
}
