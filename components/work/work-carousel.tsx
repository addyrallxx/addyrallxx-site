"use client";

/**
 * Work carousel with an expanding window transition (docs/REDESIGN-1220.md, docs/OVERNIGHT-1221.md).
 * Every project uses the Puzzled composition: centered heading link above a 16:9 player.
 * Initializes its ScrollTrigger pin and first-frame video decode inside onWarm() on mount, never on scroll.
 * Rendered by app/page.tsx and app/work/page.tsx. Uses WORK (lib/content.ts) and WORK_MEDIA (lib/work-media.ts).
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TransitionLink as Link } from "@/components/page-transition";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { WORK, WORK_LABEL, type Project } from "@/lib/content";
import { onWarm } from "@/lib/warm";
import { WORK_MEDIA, type WorkMedia } from "@/lib/work-media";
import SlideDeck from "./slide-deck";
import handledProduct from "./handled-product.webp";
import "./work-carousel.css";

const SETTLE = 52;
const TRANS = 48;
const BEAT = SETTLE + TRANS;
const COUNT = WORK.length;
const TOTAL = (COUNT - 1) * BEAT + SETTLE;
// Pin scroll distance in vh (~35.3% longer than previous 595vh); matches CSS --wc-pin-scroll.
const PIN_VH = 805;

// Expanding window starts at 36% x 18% centred at (50%, 62%) and expands to full stage.
const WIN_MIN_SX = 0.36;
const WIN_MIN_SY = 0.18;
// Solve the eased transition for 55% width, starting from a 36% wide window.
let revealStart = 0;
while (WIN_MIN_SX + (1 - WIN_MIN_SX) * easeWindow(revealStart) < 0.55) revealStart += 0.005;

const PLAY_COVERAGE = 0.85;
const RAIL_JUMP_DURATION_S = 1.4;
const WARM_TIMEOUT_MS = 1500;
const LIVE_WIDTH = 1600;
const LIVE_HEIGHT = 1000;
const LIVE_TIMEOUT_MS = 4000;
const PHONE_QUERY = "(max-width: 767px)";

// External project URLs; puzzled, totaltex-ops and meridian stay on /work/<slug>.
const EXTERNAL_LINKS: Record<string, string> = {
  handled: "https://handled-ai.pages.dev",
  "totaltex-web": "https://totaltex-bd.com",
  sadman: "https://sadman-shakib.vercel.app",
  fittrack: "https://addyrallxx.github.io/fittrack/fittrack.html",
};

type VideoSlot = "main" | "phone" | "phoneAlt";
type VideoHandle = {
  el: HTMLVideoElement;
  setPosterHidden: (hidden: boolean) => void;
};
type VideoEntry = {
  main?: VideoHandle | null;
  phone?: VideoHandle | null;
  phoneAlt?: VideoHandle | null;
};

// SSR-safe media query hook for phone layout (<768px).
function subscribePhone(onChange: () => void): () => void {
  const mql = window.matchMedia(PHONE_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}
function getPhoneSnapshot(): boolean {
  return window.matchMedia(PHONE_QUERY).matches;
}
function getPhoneServerSnapshot(): boolean {
  return false;
}
function useIsPhone(): boolean {
  return useSyncExternalStore(subscribePhone, getPhoneSnapshot, getPhoneServerSnapshot);
}

/** Evaluate cubic-bezier(0.6, 0, 0.2, 1) for a softer, Apple-like ease in and out. */
function easeWindow(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const cx1 = 0.6;
  const cx2 = 0.2;
  const sampleX = (u: number) => 3 * (1 - u) * (1 - u) * u * cx1 + 3 * (1 - u) * u * u * cx2 + u * u * u;
  const sampleY = (u: number) => 3 * (1 - u) * u * u + u * u * u;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) * 0.5;
    if (sampleX(mid) < t) lo = mid;
    else hi = mid;
  }
  return sampleY((lo + hi) * 0.5);
}

/** Compute the fraction of the stage covered by the expanding window at eased progress p. */
function windowCoverage(p: number): number {
  const width = WIN_MIN_SX + (1 - WIN_MIN_SX) * p;
  const height = WIN_MIN_SY + (1 - WIN_MIN_SY) * p;
  return width * height;
}

/** Return all registered video handles for a slide entry. */
function getHandles(entry: VideoEntry | undefined): VideoHandle[] {
  if (!entry) return [];
  const list: VideoHandle[] = [];
  if (entry.main) list.push(entry.main);
  if (entry.phone) list.push(entry.phone);
  if (entry.phoneAlt) list.push(entry.phoneAlt);
  return list;
}

/** Pause every video on a slide immediately. */
function pauseEntry(entry: VideoEntry | undefined) {
  for (const h of getHandles(entry)) {
    h.el.pause();
  }
}

/** Pause and seek every video on a slide back to frame 0, keeping poster visible until seeked. */
function rewindEntry(entry: VideoEntry | undefined) {
  for (const h of getHandles(entry)) {
    const { el, setPosterHidden } = h;
    el.pause();
    const seekZero = () => {
      if (el.currentTime <= 0.02) return;
      setPosterHidden(false);
      el.addEventListener("seeked", () => {
        if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          setPosterHidden(true);
        }
      }, { once: true });
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek errors if media is not yet seekable.
      }
    };
    if (el.readyState >= HTMLMediaElement.HAVE_METADATA) {
      seekZero();
    } else {
      el.addEventListener("loadedmetadata", seekZero, { once: true });
    }
  }
}

/** Upgrade preload to "auto" monotonically without calling load() on an already-loaded video. */
function upgradePreload(entry: VideoEntry | undefined) {
  for (const h of getHandles(entry)) {
    if (h.el.preload !== "auto") {
      h.el.preload = "auto";
    }
  }
}

/** Fetch metadata and decode frame 0 at warm time so no source attaches during scroll. */
function warmHandle(handle: VideoHandle): Promise<void> {
  const { el, setPosterHidden } = handle;
  el.muted = true;
  el.defaultMuted = true;
  el.playsInline = true;

  return new Promise(resolve => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, WARM_TIMEOUT_MS);

    const onMeta = () => {
      if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && el.currentTime <= 0.02) {
        setPosterHidden(true);
        finish();
        return;
      }
      el.addEventListener("seeked", () => {
        if (el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          setPosterHidden(true);
        }
        finish();
      }, { once: true });
      el.addEventListener("loadeddata", () => {
        if (!el.seeking && el.currentTime <= 0.02) {
          setPosterHidden(true);
          finish();
        }
      }, { once: true });
      try {
        el.currentTime = 0;
      } catch {
        finish();
      }
    };

    if (el.readyState >= HTMLMediaElement.HAVE_METADATA) {
      onMeta();
    } else {
      el.addEventListener("loadedmetadata", onMeta, { once: true });
      el.addEventListener("error", finish, { once: true });
      el.load();
    }
  });
}

/** Small diagonal arrow rendered inside each project heading link. */
function DiagonalArrow() {
  return (
    <svg className="wc-arrow" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M3.5 12.5L12.5 3.5M12.5 3.5H5.5M12.5 3.5V10.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type VideoLayerProps = {
  slot: VideoSlot;
  mp4?: string;
  webm?: string;
  poster: string;
  label: string;
  reduced: boolean;
  initialPreload: "auto" | "metadata";
  playing: boolean;
  className: string;
  registerVideo: (index: number, slot: VideoSlot, handle: VideoHandle | null) => void;
  index: number;
};

/**
 * Muted looping video with sources attached on mount (never mid-scroll).
 * Keeps a poster overlay until frame 0 / playback is confirmed via ref (no per-frame React state).
 */
function VideoLayer({
  slot,
  mp4,
  webm,
  poster,
  label,
  reduced,
  initialPreload,
  playing,
  className,
  registerVideo,
  index,
}: VideoLayerProps) {
  const localRef = useRef<HTMLVideoElement | null>(null);
  const posterRef = useRef<HTMLImageElement | null>(null);

  const setPosterHidden = useCallback((hidden: boolean) => {
    const img = posterRef.current;
    if (img) img.dataset.hidden = hidden ? "true" : "false";
  }, []);

  const setRef = useCallback(
    (el: HTMLVideoElement | null) => {
      localRef.current = el;
      if (el) {
        // Set muted/playsInline as DOM properties so autoplay is allowed across browsers.
        el.muted = true;
        el.defaultMuted = true;
        el.playsInline = true;
        registerVideo(index, slot, { el, setPosterHidden });
      } else {
        registerVideo(index, slot, null);
      }
    },
    [index, slot, registerVideo, setPosterHidden]
  );

  // Start playback once active and seeked to frame 0; pause immediately when leaving.
  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    if (reduced || !playing || document.hidden) {
      el.pause();
      return;
    }

    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;

    let cancelled = false;
    let frameCb = 0;

    const confirmFrame = () => {
      if (cancelled) return;
      if ("requestVideoFrameCallback" in el) {
        frameCb = el.requestVideoFrameCallback(() => {
          if (!cancelled) setPosterHidden(true);
        });
      } else {
        setPosterHidden(true);
      }
    };

    const start = () => {
      if (cancelled || document.hidden) return;
      void el.play().then(confirmFrame, () => {
        // Keep the poster when autoplay is blocked.
      });
    };

    // Wait for any in-flight seek to frame 0 before starting playback.
    if (el.seeking) {
      el.addEventListener("seeked", start, { once: true });
    } else {
      start();
    }

    return () => {
      cancelled = true;
      el.removeEventListener("seeked", start);
      if (frameCb && "cancelVideoFrameCallback" in el) el.cancelVideoFrameCallback(frameCb);
    };
  }, [playing, reduced, setPosterHidden]);

  return (
    <>
      <video
        ref={setRef}
        className={className}
        data-slot={slot}
        muted
        playsInline
        loop
        controls={reduced}
        preload={reduced ? "metadata" : initialPreload}
        aria-label={label}
      >
        {webm && <source src={webm} type="video/webm" />}
        {mp4 && <source src={mp4} type="video/mp4" />}
      </video>
      {/* Poster overlay: stays until frame 0 or playback is confirmed, then crossfades out (180 ms). */}
      <Image
        ref={posterRef}
        className={`${className} wc-vposter`}
        src={poster}
        alt=""
        fill
        sizes={slot === "main" ? "(max-width: 767px) 96vw, 920px" : "(max-width: 767px) 33vw, 260px"}
        quality={90}
        data-hidden="false"
      />
    </>
  );
}

type LiveSiteFrameProps = {
  src: string;
  label: string;
  fallbackMp4?: string;
  fallbackWebm?: string;
  poster: string;
  initialPreload: "auto" | "metadata";
  playing: boolean;
  reloadKey: number;
  reduced: boolean;
  isPhone: boolean;
  registerVideo: (index: number, slot: VideoSlot, handle: VideoHandle | null) => void;
  index: number;
};

/** Scaled 1600x1000 iframe that reloads on entry; falls back to mp4 on phone, reduced motion, or 4 s timeout. */
function LiveSiteFrame({
  src,
  label,
  fallbackMp4,
  fallbackWebm,
  poster,
  initialPreload,
  playing,
  reloadKey,
  reduced,
  isPhone,
  registerVideo,
  index,
}: LiveSiteFrameProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [loadedKey, setLoadedKey] = useState(-1);
  const [failedKey, setFailedKey] = useState(-1);

  const canFrame = !isPhone && !reduced;
  const shouldMountFrame = canFrame;
  const isLoaded = loadedKey === reloadKey;
  const isFailed = failedKey === reloadKey;

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !canFrame) return;
    const update = () => {
      const w = box.clientWidth;
      if (w > 0) setScale(w / LIVE_WIDTH);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    return () => ro.disconnect();
  }, [canFrame]);

  // Fall back to the mp4 if the iframe has not fired onLoad within 4 seconds.
  useEffect(() => {
    if (!shouldMountFrame || isLoaded || isFailed) return;
    const timer = window.setTimeout(() => {
      setFailedKey(reloadKey);
    }, LIVE_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [shouldMountFrame, isLoaded, isFailed, reloadKey]);

  const showFallback = !shouldMountFrame || isFailed;

  return (
    <div ref={boxRef} className="wc-live-wrap">
      {showFallback && (fallbackMp4 || fallbackWebm) ? (
        <VideoLayer
          slot="main"
          mp4={fallbackMp4}
          webm={fallbackWebm}
          poster={poster}
          label={label}
          reduced={reduced}
          initialPreload={initialPreload}
          playing={playing}
          className="wc-media-asset"
          registerVideo={registerVideo}
          index={index}
        />
      ) : (
        <Image
          className="wc-media-asset"
          src={poster}
          alt={label}
          fill
          quality={90}
          sizes="(max-width: 767px) 100vw, 920px"
          loading="eager"
        />
      )}

      {shouldMountFrame && !isFailed && (
        <iframe
          key={reloadKey}
          className="wc-live-frame"
          data-loaded={isLoaded ? "true" : "false"}
          src={src}
          title={label}
          loading="eager"
          sandbox="allow-scripts allow-same-origin"
          tabIndex={-1}
          aria-hidden="true"
          style={{
            width: `${LIVE_WIDTH}px`,
            height: `${LIVE_HEIGHT}px`,
            transform: `scale(${scale})`,
          }}
          onLoad={() => setLoadedKey(reloadKey)}
        />
      )}
    </div>
  );
}

type SlideMediaProps = {
  item: Project;
  media: WorkMedia;
  reduced: boolean;
  isPhone: boolean;
  isActive: boolean;
  isPlaying: boolean;
  initialPreload: "auto" | "metadata";
  reloadKey: number;
  registerVideo: (index: number, slot: VideoSlot, handle: VideoHandle | null) => void;
  index: number;
};

/** Renders the media player (standalone video, live iframe, slides, or poster) plus phone layouts. */
function SlideMedia({ item, media, reduced, isPhone, isActive, isPlaying, initialPreload, reloadKey, registerVideo, index }: SlideMediaProps) {
  const displayName = item.shortName ?? item.name;
  const isContainVideo = item.slug === "totaltex-web";

  // FitTrack: no 16:9 background media; two phones side by side (S26 Ultra + iPhone 18 Pro Max).
  if (item.slug === "fittrack" && media.phone) {
    return (
      <div className="wc-media wc-media-dual">
        <div className="wc-phone-frame wc-phone-s26">
          <div className="wc-phone-bezel">
            <div className="wc-phone-screen">
              <VideoLayer
                slot="phone"
                mp4={media.phone.mp4}
                webm={media.phone.webm}
                poster={media.phone.poster}
                label={`${displayName} on Galaxy S26 Ultra`}
                reduced={reduced}
                initialPreload={initialPreload}
                playing={isPlaying}
                className="wc-phone-video"
                registerVideo={registerVideo}
                index={index}
              />
              <span className="wc-phone-camera" aria-hidden="true" />
              <span className="wc-phone-glare" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div className="wc-iphone-frame">
          <div className="wc-iphone-bezel">
            <div className="wc-iphone-screen">
              <VideoLayer
                slot="phoneAlt"
                mp4={media.phone.mp4}
                webm={media.phone.webm}
                poster={media.phone.poster}
                label={`${displayName} on iPhone 18 Pro Max`}
                reduced={reduced}
                initialPreload={initialPreload}
                playing={isPlaying}
                className="wc-phone-video"
                registerVideo={registerVideo}
                index={index}
              />
              <span className="wc-iphone-island" aria-hidden="true" />
              <span className="wc-phone-glare" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  let inner: React.ReactNode;

  if (media.kind === "live" && media.src) {
    inner = (
      <LiveSiteFrame
        src={media.src}
        label={displayName}
        fallbackMp4={media.mp4}
        fallbackWebm={media.webm}
        poster={media.poster}
        initialPreload={initialPreload}
        playing={isPlaying}
        reloadKey={reloadKey}
        reduced={reduced}
        isPhone={isPhone}
        registerVideo={registerVideo}
        index={index}
      />
    );
  } else if (media.kind === "slides" && media.slides?.length) {
    inner = (
      <SlideDeck
        slides={media.slides}
        label={displayName}
        active={isActive}
        reduced={reduced}
      />
    );
  } else if (media.mp4 || media.webm) {
    // Puzzled and all other video projects render as standalone videos without a play cursor or button overlay.
    inner = (
      <VideoLayer
        slot="main"
        mp4={media.mp4}
        webm={media.webm}
        poster={item.slug === "handled" ? handledProduct.src : media.poster}
        label={displayName}
        reduced={reduced}
        initialPreload={initialPreload}
        playing={isPlaying}
        className={isContainVideo ? "wc-media-asset wc-media-contain" : "wc-media-asset"}
        registerVideo={registerVideo}
        index={index}
      />
    );
  } else {
    inner = (
      <Image
        className="wc-media-asset"
        src={media.poster}
        alt={displayName}
        fill
        quality={90}
        sizes="(max-width: 767px) 100vw, 920px"
        loading="eager"
      />
    );
  }

  // Handled: deck player and S26 Ultra sit side by side (24px gap) inside the shared 920px footprint.
  if (media.phone) {
    return (
      <div className="wc-media wc-media-split">
        <div className="wc-player">{inner}</div>
        <div className="wc-phone-frame wc-phone-side">
          <div className="wc-phone-bezel">
            <div className="wc-phone-screen">
              <div className="wc-handled-phone-media">
                <VideoLayer
                  slot="phone"
                  mp4={media.phone.mp4}
                  webm={media.phone.webm}
                  poster={media.phone.poster}
                  label={`${displayName} mobile`}
                  reduced={reduced}
                  initialPreload={initialPreload}
                  playing={isPlaying}
                  className="wc-phone-video"
                  registerVideo={registerVideo}
                  index={index}
                />
              </div>
              <span className="wc-phone-camera" aria-hidden="true" />
              <span className="wc-phone-glare" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="wc-media">
      <div className="wc-player">{inner}</div>
    </div>
  );
}

/** Pinned seven-project Work showcase with GPU-composited expanding window transitions. */
export function WorkCarousel() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const counterRefs = useRef<(HTMLDivElement | null)[]>([]);
  const videoRefs = useRef<VideoEntry[]>([]);
  const pinTriggerRef = useRef<ScrollTrigger | null>(null);
  const activeRef = useRef(0);
  const playingRef = useRef(-1);
  const railJumpingRef = useRef(false);
  const reduced = usePrefersReducedMotion();
  const isPhone = useIsPhone();
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(-1);
  const [reloadKeys, setReloadKeys] = useState<Record<number, number>>({});

  const registerVideo = useCallback((index: number, slot: VideoSlot, handle: VideoHandle | null) => {
    const entry = videoRefs.current[index] ?? {};
    entry[slot] = handle;
    videoRefs.current[index] = entry;
  }, []);

  // Update playing slide at threshold boundaries only; pauses outgoing videos immediately.
  const syncPlayback = useCallback((nextPlaying: number) => {
    if (playingRef.current === nextPlaying) return;
    pauseEntry(videoRefs.current[playingRef.current]);
    playingRef.current = nextPlaying;
    setPlaying(nextPlaying);
  }, []);

  // Bump reload counter when a live slide becomes active so its iframe replays its intro.
  const bumpLiveIfNeeded = useCallback((nextIdx: number) => {
    const slug = WORK[nextIdx]?.slug;
    if (slug && WORK_MEDIA[slug]?.kind === "live") {
      setReloadKeys(prev => ({ ...prev, [nextIdx]: (prev[nextIdx] ?? 0) + 1 }));
    }
  }, []);

  // Travel smoothly along the pinned timeline over 1.4 s with an ease in and out on rail click.
  const jumpTo = useCallback((index: number) => {
    const trigger = pinTriggerRef.current;
    if (!trigger) return;
    const targetProgress = (index * BEAT) / TOTAL;
    const targetY = trigger.start + targetProgress * (trigger.end - trigger.start);
    const lenis = window.__lenis;
    if (lenis) {
      railJumpingRef.current = true;
      lenis.scrollTo(targetY, {
        duration: RAIL_JUMP_DURATION_S,
        easing: easeWindow,
        onComplete: () => {
          railJumpingRef.current = false;
        },
      });
    } else {
      window.scrollTo({ top: targetY, behavior: "smooth" });
    }
  }, []);

  // Create the ScrollTrigger pin and decode first frames inside onWarm() on mount, never on scroll.
  useEffect(() => {
    if (reduced) {
      syncPlayback(-1);
      return;
    }

    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    let disposed = false;
    let warmed = false;
    let mm: gsap.MatchMedia | null = null;

    const setupChoreography = () => {
      gsap.registerPlugin(ScrollTrigger);
      mm = gsap.matchMedia();

      // Desktop (>=768px): pinned stage with transform-scaled expanding window transition.
      mm.add("(min-width: 768px)", () => {
        const slides = slideRefs.current.filter((s): s is HTMLElement => s !== null);
        const counters = counterRefs.current;
        if (!slides.length) return;

        root.dataset.pinned = "true";
        const visibleSet = new Set<number>([0]);
        let wasPinActive = false;

        // Apply GPU-composited scale to the window wrapper and inverse scale to its child.
        const applyWindow = (idx: number, eased: number) => {
          const slide = slides[idx];
          const counter = counters[idx];
          if (!slide || !counter) return;
          if (eased <= 0.0001 || eased >= 0.9999) {
            if (slide.style.transform) slide.style.transform = "";
            if (counter.style.transform) counter.style.transform = "";
            return;
          }
          const sx = WIN_MIN_SX + (1 - WIN_MIN_SX) * eased;
          const sy = WIN_MIN_SY + (1 - WIN_MIN_SY) * eased;
          slide.style.transform = `scale(${sx.toFixed(5)}, ${sy.toFixed(5)})`;
          counter.style.transform = `scale(${(1 / sx).toFixed(5)}, ${(1 / sy).toFixed(5)})`;
        };

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            id: "work-carousel-pin",
            trigger: stage,
            start: "top top",
            end: () => `+=${Math.round(window.innerHeight * (PIN_VH / 100))}`,
            pin: true,
            scrub: 1.0,
            // Paint each hidden tour stop before it moves on to the next one.
            onUpdate: self => {
              if (document.documentElement.dataset.intro === "running") self.getTween()?.progress(1);
            },
            invalidateOnRefresh: true,
          },
        });
        pinTriggerRef.current = tl.scrollTrigger ?? null;

        // Initial resting states for slides 1..N-1.
        slides.forEach((slide, i) => {
          if (i === 0) return;
          const inner = slide.querySelector<HTMLElement>(".wc-slide-inner");
          if (inner) gsap.set(inner, { opacity: 0 });
        });

        // Build each transition beat: 52 settled, 48 expanding window transition.
        for (let i = 1; i < slides.length; i++) {
          const prevSlide = slides[i - 1];
          const prevInner = prevSlide.querySelector<HTMLElement>(".wc-slide-inner");
          const prevDim = prevSlide.querySelector<HTMLElement>(".wc-dim");
          const prevCopy = prevSlide.querySelector<HTMLElement>(".wc-copy");
          const nextSlide = slides[i];
          const nextInner = nextSlide.querySelector<HTMLElement>(".wc-slide-inner");
          const tStart = (i - 1) * BEAT + SETTLE;

          // Outgoing composition scales 1 -> 0.965, rises 24px, dims via GPU opacity scrim.
          if (prevInner) {
            tl.to(prevInner, { scale: 0.965, y: -24, duration: TRANS, ease: easeWindow }, tStart);
          }
          if (prevDim) {
            tl.to(prevDim, { opacity: 0.45, duration: TRANS, ease: easeWindow }, tStart);
          }
          // Old type fades over the first 25% of the transition.
          if (prevCopy) {
            tl.to(prevCopy, { opacity: 0, duration: TRANS * 0.25, ease: "none" }, tStart);
          }
          // Wait until the window passes 55% width before revealing the incoming content.
          if (nextInner) {
            tl.fromTo(
              nextInner,
              { opacity: 0 },
              { opacity: 1, duration: TRANS * (1 - revealStart), ease: "power2.out" },
              tStart + TRANS * revealStart
            );
          }
        }

        // Hold the final slide (FitTrack) settled for 52 units before releasing the pin.
        tl.to({}, { duration: SETTLE }, (slides.length - 1) * BEAT);

        // Drive window transforms, visibility, rewind, playback, and Lenis velocity clamp from timeline progress.
        const onScrollUpdate = () => {
          const trigger = tl.scrollTrigger;
          const isActive = Boolean(trigger?.isActive);
          const progress = tl.progress();
          const t = progress * TOTAL;

          // Clamp Lenis velocity while pinned so fast flicks never skip projects (no wheel preventDefault).
          const lenis = window.__lenis;
          if (isActive && trigger && lenis && !railJumpingRef.current) {
            const beatPx = (trigger.end - trigger.start) * (BEAT / TOTAL);
            const maxLead = beatPx * 0.72;
            const diff = lenis.targetScroll - lenis.animatedScroll;
            if (Math.abs(diff) > maxLead) {
              lenis.targetScroll = lenis.animatedScroll + Math.sign(diff) * maxLead;
            }
          }

          let nextActive = 0;
          let outgoingIdx = -1;
          let nextPlaying = 0;
          let transitionIdx = -1;
          let transitionEased = 0;

          for (let i = 1; i < slides.length; i++) {
            const tStart = (i - 1) * BEAT + SETTLE;
            const tEnd = i * BEAT;
            if (t >= tEnd) {
              nextActive = i;
              outgoingIdx = -1;
              nextPlaying = i;
            } else if (t > tStart) {
              const raw = (t - tStart) / TRANS;
              const eased = easeWindow(raw);
              transitionIdx = i;
              transitionEased = eased;
              nextActive = raw >= 0.5 ? i : i - 1;
              outgoingIdx = raw >= 0.5 ? i - 1 : i;
              const cov = windowCoverage(eased);
              if (cov >= PLAY_COVERAGE) {
                nextPlaying = i;
              } else if (1 - cov >= PLAY_COVERAGE) {
                nextPlaying = i - 1;
              } else {
                nextPlaying = -1;
              }
              break;
            } else {
              break;
            }
          }

          // Apply window transforms and visibility, rewinding incoming and fully-departed slides.
          for (let i = 0; i < slides.length; i++) {
            const slide = slides[i];
            const isSlideActive = i === nextActive;
            const isVisible = isSlideActive || i === outgoingIdx;
            if (i > 0) {
              if (i === transitionIdx) applyWindow(i, transitionEased);
              else if (i <= nextActive || (outgoingIdx === i && i < nextActive)) applyWindow(i, 1);
              else applyWindow(i, 0);
            }
            if (slide.inert === isSlideActive) slide.inert = !isSlideActive;
            const hiddenStr = String(!isVisible);
            if (slide.dataset.hidden !== hiddenStr) slide.dataset.hidden = hiddenStr;

            const wasVisible = visibleSet.has(i);
            if (isVisible && !wasVisible) {
              visibleSet.add(i);
              // Slide just started opening (either direction): rewind to frame 0 before playback begins.
              rewindEntry(videoRefs.current[i]);
            } else if (!isVisible && wasVisible) {
              visibleSet.delete(i);
              // Slide has fully left: pause and rewind so frame 0 is decoded for next time.
              rewindEntry(videoRefs.current[i]);
            }
          }

          // When leaving the pinned stage to hero or below, rewind the edge slide so re-entry starts at 0.
          if (wasPinActive && !isActive) {
            const edgeIdx = progress <= 0.5 ? 0 : slides.length - 1;
            rewindEntry(videoRefs.current[edgeIdx]);
          }
          wasPinActive = isActive;

          if (activeRef.current !== nextActive) {
            activeRef.current = nextActive;
            setActive(nextActive);
            bumpLiveIfNeeded(nextActive);
            // Upgrade preload one slide ahead and behind while scrolling.
            upgradePreload(videoRefs.current[nextActive]);
            upgradePreload(videoRefs.current[nextActive + 1]);
            upgradePreload(videoRefs.current[nextActive - 1]);
          }

          syncPlayback(isActive && !document.hidden ? nextPlaying : -1);
        };

        tl.eventCallback("onUpdate", onScrollUpdate);
        onScrollUpdate();

        // Any manual wheel or touch cancels rail-jump exemption so velocity clamping stays active.
        const cancelRailJump = () => {
          railJumpingRef.current = false;
        };
        window.addEventListener("wheel", cancelRailJump, { passive: true });
        window.addEventListener("touchstart", cancelRailJump, { passive: true });

        const onVisibility = () => {
          if (document.hidden) {
            pauseEntry(videoRefs.current[playingRef.current]);
            playingRef.current = -1;
            setPlaying(-1);
          } else {
            onScrollUpdate();
          }
        };
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
          window.removeEventListener("wheel", cancelRailJump);
          window.removeEventListener("touchstart", cancelRailJump);
          document.removeEventListener("visibilitychange", onVisibility);
          pinTriggerRef.current = null;
          delete root.dataset.pinned;
          syncPlayback(-1);
          slides.forEach((slide, i) => {
            slide.inert = false;
            slide.style.transform = "";
            delete slide.dataset.hidden;
            const counter = counters[i];
            if (counter) counter.style.transform = "";
          });
        };
      });

      // Phone (<768px): vertical sequence, no pin, rewind on exit/entry.
      mm.add("(max-width: 767px)", () => {
        const slides = slideRefs.current.filter((s): s is HTMLElement => s !== null);
        const media = slides.map(slide => slide.querySelector<HTMLElement>(".wc-media")!);
        const visibleMedia = new Set<number>();

        const io = new IntersectionObserver(entries => {
          for (const entry of entries) {
            const idx = media.indexOf(entry.target as HTMLElement);
            if (idx < 0) continue;
            if (entry.intersectionRatio >= 0.5) {
              if (!visibleMedia.has(idx)) {
                rewindEntry(videoRefs.current[idx]);
                upgradePreload(videoRefs.current[idx + 1]);
              }
              visibleMedia.add(idx);
            } else {
              if (visibleMedia.has(idx)) {
                rewindEntry(videoRefs.current[idx]);
              }
              visibleMedia.delete(idx);
            }
          }
          const idx = visibleMedia.size ? Math.min(...visibleMedia) : -1;
          if (idx >= 0 && activeRef.current !== idx) {
            activeRef.current = idx;
            setActive(idx);
            bumpLiveIfNeeded(idx);
          }
          syncPlayback(document.hidden ? -1 : idx);
        }, { threshold: [0, 0.5] });

        media.forEach(element => io.observe(element));
        const onVisibility = () => {
          if (document.hidden) syncPlayback(-1);
          else media.forEach(element => { io.unobserve(element); io.observe(element); });
        };
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
          document.removeEventListener("visibilitychange", onVisibility);
          io.disconnect();
          videoRefs.current.forEach(entry => pauseEntry(entry));
        };
      });
    };

    // Warm task: creates the pin and decodes frame 0 of all seven slides' videos before scroll begins.
    const warm = async () => {
      if (disposed || warmed) return;
      warmed = true;
      setupChoreography();
      const tasks: Promise<void>[] = [];
      for (let i = 0; i < COUNT; i++) {
        for (const handle of getHandles(videoRefs.current[i])) {
          tasks.push(warmHandle(handle));
        }
      }
      await Promise.all(tasks);
    };

    const unregister = onWarm(warm);
    // Fallback if this route has no opening loader calling runWarm() (e.g. /work or standalone preview).
    let fallbackTimer = 0;
    const raf = requestAnimationFrame(() => {
      fallbackTimer = window.setTimeout(() => {
        if (!warmed) void warm();
      }, 120);
    });

    return () => {
      disposed = true;
      unregister();
      cancelAnimationFrame(raf);
      window.clearTimeout(fallbackTimer);
      mm?.revert();
    };
  }, [reduced, syncPlayback, bumpLiveIfNeeded]);

  return (
    <div ref={rootRef} className="wc-root" role="region" aria-label={WORK_LABEL}>
      <div ref={stageRef} className="wc-stage">
        {WORK.map((item, i) => {
          const media = WORK_MEDIA[item.slug];
          const externalHref = EXTERNAL_LINKS[item.slug];
          const displayName = item.shortName ?? item.name;
          // First two projects preload="auto"; remaining projects start "metadata" and upgrade one ahead on scroll.
          const initialPreload: "auto" | "metadata" = i <= 1 ? "auto" : "metadata";

          return (
            <article
              key={item.slug}
              ref={el => {
                slideRefs.current[i] = el;
              }}
              className="wc-slide work-card"
              data-slug={item.slug}
              style={{ zIndex: i + 1 }}
            >
              <div
                ref={el => {
                  counterRefs.current[i] = el;
                }}
                className="wc-slide-counter"
              >
                <div className="wc-slide-inner">
                  <div className="wc-copy">
                    <h2 className="wc-heading">
                      {externalHref ? (
                        <a
                          className="wc-heading-link"
                          href={externalHref}
                          target="_blank"
                          rel="noopener"
                        >
                          <span>{displayName}</span>
                          <DiagonalArrow />
                        </a>
                      ) : (
                        <Link prefetch={false} className="wc-heading-link" href={`/work/${item.slug}`}>
                          <span>{displayName}</span>
                          <DiagonalArrow />
                        </Link>
                      )}
                    </h2>
                  </div>

                  {media && (
                    <SlideMedia
                      item={item}
                      media={media}
                      reduced={reduced}
                      isPhone={isPhone}
                      isActive={i === active}
                      isPlaying={i === playing}
                      initialPreload={initialPreload}
                      reloadKey={reloadKeys[i] ?? 0}
                      registerVideo={registerVideo}
                      index={i}
                    />
                  )}
                </div>
              </div>
              <div className="wc-dim" aria-hidden="true" />
            </article>
          );
        })}

        <nav className="wc-rail" aria-label={WORK_LABEL}>
          <ol className="wc-rail-list">
            {WORK.map((item, i) => {
              const displayName = item.shortName ?? item.name;
              return (
                <li key={item.slug}>
                  <button
                    type="button"
                    className="wc-rail-btn"
                    aria-current={i === active ? "true" : undefined}
                    aria-label={displayName}
                    onClick={() => jumpTo(i)}
                  >
                    <span className="wc-rail-bar" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </div>
  );
}
