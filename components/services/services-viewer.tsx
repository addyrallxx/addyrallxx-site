"use client";

/**
 * ServicesViewer: fixed 4:3 evidence viewer for the Services section.
 * Rendered by components/sections/services.tsx with no props.
 * Desktop (>= 900px, motion allowed) pins for 330svh across three 110svh
 * segments with an expo.out mask reveal, a 1.06 to 1 settle, and gentle parallax.
 * Phone (< 900px) and reduced motion render four stacked entries without pinning.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { SERVICES } from "@/lib/content";
import { onWarm } from "@/lib/warm";
import { WORK_MEDIA, type WorkMedia } from "@/lib/work-media";
import "./services-viewer.css";

type EvidenceItem =
  | {
      kind: "video";
      small?: string;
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
const DEALERSHIP_SRCSET = "/services/dealership.webp 1000w, /services/dealership-1280.webp 1280w, /services/dealership@2x.webp 2000w";
const SLIDE_INTERVAL_MS = 3200;
const PIN_SVH = 330;
const SEGMENTS = 3;
// Each 110svh segment holds for 52svh, then reveals the next item over 58svh.
const REVEAL_FRACTION = 58 / 110;
const HOLD_FRACTION = 1 - REVEAL_FRACTION;
const MANUAL_DURATION_S = 1.05;

/** Evaluates expo.out for a normalised input in [0, 1] (matches CSS cubic-bezier(0.16, 1, 0.3, 1)). */
function easeExpoOut(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return 1 - Math.pow(2, -10 * x);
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
      small: entry.small,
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

  /** Applies expo.out mask reveal, 1.06 to 1 scale settle, and gentle parallax during scroll scrub. */
  const applyScrollProgress = useCallback((progress: number) => {
    const clamped = Math.max(0, Math.min(1, progress));
    const scaled = clamped * SEGMENTS;
    let nextActive = 0;

    // Precompute eased reveal progress per transition segment (1..SEGMENTS).
    const reveals = [1];
    for (let i = 1; i <= SEGMENTS; i += 1) {
      const segStart = i - 1;
      let rawReveal = 0;
      if (scaled >= i) {
        rawReveal = 1;
      } else if (scaled > segStart + HOLD_FRACTION) {
        rawReveal = (scaled - (segStart + HOLD_FRACTION)) / REVEAL_FRACTION;
      }
      reveals.push(easeExpoOut(rawReveal));
      if (rawReveal >= 0.5) {
        nextActive = i;
      }
    }

    for (let i = 0; i <= SEGMENTS; i += 1) {
      const layer = layerRefs.current[i];
      const inner = mediaRefs.current[i];
      const enterEased = reveals[i];
      const exitEased = i < SEGMENTS ? reveals[i + 1] : 0;

      if (i > 0 && layer) {
        const clampedReveal = Math.max(0, Math.min(1, enterEased));
        layer.style.clipPath = `inset(${(1 - clampedReveal) * 100}% 0% 0% 0% round 16px)`;
        layer.style.visibility = clampedReveal <= 0.001 ? "hidden" : "visible";
      }

      if (inner) {
        // Incoming settles 1.06 -> 1 with +2.5% -> 0% shift (always inside 3% bleed).
        // Outgoing drifts 0% -> -1.5% with 1 -> 1.03 scale (always inside 1.5% bleed).
        const scale = exitEased > 0
          ? 1 + 0.03 * exitEased
          : 1.06 - 0.06 * enterEased;
        const yPercent = exitEased > 0
          ? -1.5 * exitEased
          : 2.5 * (1 - enterEased);
        inner.style.transform = `translate3d(0, ${yPercent.toFixed(3)}%, 0) scale(${scale.toFixed(4)})`;
      }
    }

    setActive((prev) => (prev === nextActive ? prev : nextActive));
  }, []);

  /** Selects a service item via click or keyboard focus. */
  const selectService = useCallback(
    (index: number, shouldScroll: boolean) => {
      setIsManual(true);
      setActive(index);

      // Clear inline scrub transforms so CSS transitions handle the slow expo.out mask swap.
      for (let i = 0; i <= SEGMENTS; i += 1) {
        const layer = layerRefs.current[i];
        const inner = mediaRefs.current[i];
        if (i > 0 && layer) {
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
        lenis.scrollTo(targetY, { duration: MANUAL_DURATION_S });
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
        // The opening walks the page once behind its cover; that pass must not download these clips.
        if (document.documentElement.dataset.intro === "running") return;
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      { rootMargin: "150% 0px 150% 0px" }
    );
    observer.observe(root);
    const recheck = () => { observer.unobserve(root); observer.observe(root); };
    window.addEventListener("intro:done", recheck, { once: true });
    return () => { observer.disconnect(); window.removeEventListener("intro:done", recheck); };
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

    // Phones: each clip plays only while it is actually on screen, so one decoder runs at a time.
    const onScreen = new IntersectionObserver((entries) => {
      entries.forEach(({ target, isIntersecting }) => {
        const video = target as HTMLVideoElement;
        if (!isIntersecting) { video.pause(); return; }
        video.muted = true;
        video.playsInline = true;
        void video.play().catch(() => {});
      });
    }, { threshold: 0.35 });
    stackVideoRefs.current.forEach((video) => {
      if (!video) return;
      if (isDesktop) video.pause();
      else onScreen.observe(video);
    });
    return () => onScreen.disconnect();
  }, [active, nearViewport]);

  // Drive scroll progress from live viewport geometry (desktop, motion allowed).
  // Smooth rAF lerping stays accurate even if sections above change height.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const desktopMq = window.matchMedia("(min-width: 900px)");
    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const unregister = onWarm(() => {
      if (!desktopMq.matches || reduceMq.matches) return;
      // Decode the first screenshot for each desktop panel at its existing resolution.
      const images = root.querySelectorAll<HTMLImageElement>(".sv-window img.sv-media-el, .sv-window .sv-slide.is-active");
      return Promise.allSettled(Array.from(images, image => {
        image.loading = "eager";
        return image.decode();
      }));
    });

    let rafId = 0;
    let current = 0;
    let target = 0;
    let activeListener = false;

    const resetInline = () => {
      for (let i = 0; i <= SEGMENTS; i += 1) {
        const layer = layerRefs.current[i];
        const inner = mediaRefs.current[i];
        if (i > 0 && layer) {
          layer.style.clipPath = "";
          layer.style.visibility = "";
        }
        if (inner) inner.style.transform = "";
      }
    };

    const measure = () => {
      const rect = root.getBoundingClientRect();
      const travel = Math.max(1, root.offsetHeight - window.innerHeight);
      target = Math.max(0, Math.min(1, -rect.top / travel));
    };

    const tick = () => {
      rafId = 0;
      const diff = target - current;
      // Draw the reveal at the tour's actual position before the next hidden step.
      if (document.documentElement.dataset.intro === "running" || Math.abs(diff) < 0.0008) {
        current = target;
        applyScrollProgress(current);
        return;
      }
      current += diff * 0.1;
      applyScrollProgress(current);
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      if (!desktopMq.matches || reduceMq.matches) return;
      setIsManual(false);
      measure();
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const syncMode = () => {
      const shouldPin = desktopMq.matches && !reduceMq.matches;
      if (shouldPin && !activeListener) {
        activeListener = true;
        measure();
        current = target;
        applyScrollProgress(current);
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll, { passive: true });
      } else if (!shouldPin && activeListener) {
        activeListener = false;
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
        resetInline();
      } else if (!shouldPin) {
        resetInline();
      }
    };

    syncMode();
    desktopMq.addEventListener("change", syncMode);
    reduceMq.addEventListener("change", syncMode);

    return () => {
      unregister();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (activeListener) {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      }
      desktopMq.removeEventListener("change", syncMode);
      reduceMq.removeEventListener("change", syncMode);
    };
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
                          <source src={item.evidence.small ?? item.evidence.mp4} type="video/mp4" />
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
