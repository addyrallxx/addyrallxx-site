"use client";

/**
 * Work carousel with an expanding window transition (docs/REDESIGN-1220.md).
 * Every project uses the Puzzled composition: centered heading link above a 16:9 player.
 * Rendered by app/page.tsx. Uses WORK (lib/content.ts) and WORK_MEDIA (lib/work-media.ts).
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TransitionLink as Link } from "@/components/page-transition";
import { whenNearby } from "@/components/ui/when-nearby";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { WORK, WORK_LABEL, type Project } from "@/lib/content";
import { WORK_MEDIA, type WorkMedia } from "@/lib/work-media";
import handledProduct from "./handled-product.webp";
import "./work-carousel.css";

const SETTLE = 55;
const TRANS = 35;
const BEAT = SETTLE + TRANS;
const COUNT = WORK.length;
const TOTAL = (COUNT - 1) * BEAT + SETTLE;

// Window starts at 36% x 18% centred at 50% x, 62% y and expands to full stage.
const WINDOW_START = "inset(53% 32% 29% 32% round 16px)";
const WINDOW_END = "inset(0% 0% 0% 0% round 16px)";
// Solve the eased transition for 55% width, starting from a 36% wide window.
let revealStart = 0;
while (.36 + .64 * easeWindow(revealStart) < .55) revealStart += .01;
const PLAY_COVERAGE = 0.85;
const JUMP_DURATION_S = 0.68;
const LIVE_WIDTH = 1600;
const LIVE_HEIGHT = 1000;
const LIVE_TIMEOUT_MS = 4000;
const SlideDeck = lazy(() => import("./slide-deck"));
const ScrollVideo = lazy(() => import("@/components/ui/scroll-video").then(module => ({ default: module.ScrollVideo })));
const PHONE_QUERY = "(max-width: 767px)";

// External project URLs; puzzled, totaltex-ops and meridian stay on /work/<slug>.
const EXTERNAL_LINKS: Record<string, string> = {
  handled: "https://handled-ai.pages.dev",
  "totaltex-web": "https://totaltex-bd.com",
  sadman: "https://sadman-shakib.vercel.app",
  fittrack: "https://addyrallxx.github.io/fittrack/fittrack.html",
};

type VideoSlot = "main" | "phone" | "phoneAlt";
type VideoEntry = { main?: HTMLVideoElement | null; phone?: HTMLVideoElement | null; phoneAlt?: HTMLVideoElement | null };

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

// Evaluate cubic-bezier(0.65, 0, 0.35, 1) without registering an extra GSAP plugin.
function easeWindow(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const cx1 = 0.65;
  const cx2 = 0.35;
  const sampleX = (u: number) => 3 * (1 - u) * (1 - u) * u * cx1 + 3 * (1 - u) * u * u * cx2 + u * u * u;
  const sampleY = (u: number) => 3 * (1 - u) * u * u + u * u * u;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 10; i++) {
    const mid = (lo + hi) * 0.5;
    if (sampleX(mid) < t) lo = mid;
    else hi = mid;
  }
  return sampleY((lo + hi) * 0.5);
}

// Compute the fraction of the stage covered by the expanding window at eased progress p.
function windowCoverage(p: number): number {
  const width = 0.36 + (1 - 0.36) * p;
  const height = 0.18 + (1 - 0.18) * p;
  return width * height;
}

// Small diagonal arrow rendered inside each project heading link.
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
  preload: boolean;
  playing: boolean;
  startAtHalf?: boolean;
  className: string;
  registerVideo: (index: number, slot: VideoSlot, el: HTMLVideoElement | null) => void;
  index: number;
};

// Muted looping video. Waits for HAVE_FUTURE_DATA (not canplaythrough) before play, keeps a poster overlay until
// requestVideoFrameCallback confirms the first decoded frame, then crossfades it out over 180 ms.
// startAtHalf offsets the loop by half its duration once, and never lets it match its sibling phone.
function VideoLayer({
  slot,
  mp4,
  webm,
  poster,
  label,
  reduced,
  preload,
  playing,
  startAtHalf = false,
  className,
  registerVideo,
  index,
}: VideoLayerProps) {
  const localRef = useRef<HTMLVideoElement | null>(null);
  const loadedKeyRef = useRef("");
  const offsetKeyRef = useRef("");
  const srcKey = preload ? `${webm ?? ""}|${mp4 ?? ""}` : "";
  const [readyKey, setReadyKey] = useState("");
  const ready = srcKey !== "" && readyKey === srcKey;

  const setRef = useCallback(
    (el: HTMLVideoElement | null) => {
      localRef.current = el;
      if (el) {
        // Set muted/playsInline as DOM properties so autoplay is allowed across browsers.
        el.muted = true;
        el.defaultMuted = true;
        el.playsInline = true;
      }
      registerVideo(index, slot, el);
    },
    [index, slot, registerVideo]
  );

  // Trigger media load only when preload flips to true with a new source key, never on a playing video.
  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;
    if (!preload) {
      if (loadedKeyRef.current) el.load();
      loadedKeyRef.current = "";
      offsetKeyRef.current = "";
      return;
    }
    if (loadedKeyRef.current !== srcKey && el.paused) {
      loadedKeyRef.current = srcKey;
      el.load();
    }
  }, [preload, srcKey]);

  // Start playback at HAVE_FUTURE_DATA when active; pause immediately when leaving.
  useEffect(() => {
    const el = localRef.current;
    if (!el) return;
    if (reduced || !playing || !preload || document.hidden) {
      el.pause();
      return;
    }
    el.muted = true;
    el.defaultMuted = true;
    el.playsInline = true;

    let cancelled = false;
    let frameCb = 0;

    // Offset this loop by half its duration once per source, and keep it far from the sibling phone's frame.
    const offset = () => {
      if (!startAtHalf || !(el.duration > 0)) return;
      const sibling = el.closest(".wc-media-dual")?.querySelector<HTMLVideoElement>('video[data-slot="phone"]');
      const d = el.duration;
      let target: number | null = null;
      if (offsetKeyRef.current !== srcKey) target = d / 2;
      if (sibling && sibling.readyState >= HTMLMediaElement.HAVE_METADATA) {
        const apart = (((target ?? el.currentTime) - sibling.currentTime) % d + d) % d;
        if (apart < d * 0.3 || apart > d * 0.7) target = (sibling.currentTime + d / 2) % d;
      }
      offsetKeyRef.current = srcKey;
      if (target !== null) {
        try {
          el.currentTime = target;
        } catch {
          // Seek errors before metadata is ready are harmless; the loop simply starts at 0.
        }
      }
    };

    // Mark ready only once a decoded frame has actually been presented, then the poster fades.
    const confirmFrame = () => {
      if (cancelled) return;
      if ("requestVideoFrameCallback" in el) {
        frameCb = el.requestVideoFrameCallback(() => {
          if (!cancelled) setReadyKey(srcKey);
        });
      } else {
        setReadyKey(srcKey);
      }
    };

    const start = () => {
      if (cancelled || document.hidden) return;
      offset();
      void el.play().then(confirmFrame, () => {
        // Keep the poster when autoplay is blocked.
      });
    };

    // play() starts fetching even with preload="none". Wait for metadata only when a seek depends on it.
    if (startAtHalf && el.readyState < HTMLMediaElement.HAVE_METADATA) {
      el.addEventListener("loadedmetadata", offset, { once: true });
    }
    start();
    return () => {
      cancelled = true;
      el.removeEventListener("loadedmetadata", offset);
      if (frameCb && "cancelVideoFrameCallback" in el) el.cancelVideoFrameCallback(frameCb);
    };
  }, [playing, preload, srcKey, reduced, startAtHalf]);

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
        preload="none"
        aria-label={label}
      >
        {preload && webm && <source src={webm} type="video/webm" />}
        {preload && mp4 && <source src={mp4} type="video/mp4" />}
      </video>
      {/* Poster overlay: stays until the first frame is confirmed, then crossfades out (180 ms). */}
      <Image className={`${className} wc-vposter`} src={poster} alt="" fill
        sizes={slot === "main" ? "(max-width: 767px) 96vw, 920px" : "(max-width: 767px) 33vw, 260px"}
        quality={90} data-hidden={ready ? "true" : "false"} />
    </>
  );
}

type LiveSiteFrameProps = {
  src: string;
  label: string;
  fallbackMp4?: string;
  fallbackWebm?: string;
  poster: string;
  preload: boolean;
  playing: boolean;
  reloadKey: number;
  reduced: boolean;
  isPhone: boolean;
  registerVideo: (index: number, slot: VideoSlot, el: HTMLVideoElement | null) => void;
  index: number;
};

// Scaled 1600x1000 iframe that reloads on entry; falls back to mp4 on phone, reduced motion, or 4 s timeout.
function LiveSiteFrame({
  src,
  label,
  fallbackMp4,
  fallbackWebm,
  poster,
  preload,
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
  const shouldMountFrame = canFrame && preload;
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
          preload={preload}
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
          loading={preload ? "eager" : "lazy"}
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

type SlideShowProps = {
  slides: string[];
  poster: string;
  label: string;
  active: boolean;
  preload: boolean;
  reduced: boolean;
};

// Keep a responsive poster in the server output and until the deck module arrives.
function SlideShow({ slides, poster, label, active, preload, reduced }: SlideShowProps) {
  const fallback = (
    <div className="wc-slideshow" data-active="false">
      <Image
        className="wc-slide-img"
        data-current="true"
        src={poster}
        alt={label}
        fill
        quality={90}
        sizes="(max-width: 767px) 100vw, 920px"
        loading={preload ? "eager" : "lazy"}
      />
    </div>
  );
  return preload && slides.length ? <Suspense fallback={fallback}><SlideDeck slides={slides} label={label} active={active} reduced={reduced} /></Suspense> : fallback;
}

type SlideMediaProps = {
  item: Project;
  media: WorkMedia;
  reduced: boolean;
  isPhone: boolean;
  isActive: boolean;
  isPlaying: boolean;
  preload: boolean;
  reloadKey: number;
  registerVideo: (index: number, slot: VideoSlot, el: HTMLVideoElement | null) => void;
  index: number;
};

// Renders the media player (Puzzled ScrollVideo, live iframe, slides, or video/poster) plus phone layouts.
function SlideMedia({ item, media, reduced, isPhone, isActive, isPlaying, preload, reloadKey, registerVideo, index }: SlideMediaProps) {
  const displayName = item.shortName ?? item.name;
  const isContainVideo = item.slug === "totaltex-web";

  // FitTrack: no 16:9 background media; two phones side by side (S26 Ultra + iPhone 18 Pro Max offset by half duration).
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
                preload={preload}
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
                preload={preload}
                playing={isPlaying}
                startAtHalf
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

  if (item.slug === "puzzled" && media.mp4 && preload) {
    inner = <Suspense fallback={<Image className="wc-media-asset" src={media.poster} alt={displayName} fill quality={90} sizes="(max-width: 767px) 100vw, 920px" />}>
      <ScrollVideo mp4={media.mp4} webm={media.webm} poster={media.poster} label={displayName} />
    </Suspense>;
  } else if (media.kind === "live" && media.src) {
    inner = (
      <LiveSiteFrame
        src={media.src}
        label={displayName}
        fallbackMp4={media.mp4}
        fallbackWebm={media.webm}
        poster={media.poster}
        preload={preload}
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
      <SlideShow
        slides={media.slides}
        poster={media.poster}
        label={displayName}
        active={isActive}
        preload={preload}
        reduced={reduced}
      />
    );
  } else if (item.slug !== "puzzled" && (media.mp4 || media.webm)) {
    inner = (
      <VideoLayer
        slot="main"
        mp4={item.slug === "handled" && media.mp4 ? `${media.mp4}#t=19` : media.mp4}
        webm={item.slug === "handled" && media.webm ? `${media.webm}#t=19` : media.webm}
        poster={item.slug === "handled" ? handledProduct.src : media.poster}
        label={displayName}
        reduced={reduced}
        preload={preload}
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
        loading={preload ? "eager" : "lazy"}
      />
    );
  }

  // Handled: deck player and S26 Ultra sit side by side (24px gap) inside the shared 920px footprint.
  if (media.phone) {
    return (
      <div className="wc-media wc-media-split">
        <div className={item.slug === "puzzled" ? "wc-player wc-player-puzzled" : "wc-player"}>{inner}</div>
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
                preload={preload}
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
      <div className={item.slug === "puzzled" ? "wc-player wc-player-puzzled" : "wc-player"}>{inner}</div>
    </div>
  );
}

// Pauses all videos registered for a slide index immediately on exit or tab hide.
function pauseEntry(entry: VideoEntry | undefined) {
  if (!entry) return;
  for (const v of [entry.main, entry.phone, entry.phoneAlt]) {
    if (v) v.pause();
  }
}

export function WorkCarousel() {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLElement | null)[]>([]);
  const videoRefs = useRef<VideoEntry[]>([]);
  const pinTriggerRef = useRef<ScrollTrigger | null>(null);
  const activeRef = useRef(0);
  const playingRef = useRef(-1);
  const reduced = usePrefersReducedMotion();
  const isPhone = useIsPhone();
  const [active, setActive] = useState(0);
  const [near, setNear] = useState(false);
  const [armed, setArmed] = useState(false);
  const [playing, setPlaying] = useState(-1);
  const [reloadKeys, setReloadKeys] = useState<Record<number, number>>({});

  const registerVideo = useCallback((index: number, slot: VideoSlot, el: HTMLVideoElement | null) => {
    const entry = videoRefs.current[index] ?? {};
    entry[slot] = el;
    videoRefs.current[index] = entry;
  }, []);

  // Pause the outgoing videos and update active playing index; VideoLayer starts playback on canplaythrough.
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

  // Jump smoothly to a project along the pinned timeline over 680 ms.
  const jumpTo = useCallback((index: number) => {
    const trigger = pinTriggerRef.current;
    if (!trigger) return;
    const targetProgress = (index * BEAT) / TOTAL;
    const targetY = trigger.start + targetProgress * (trigger.end - trigger.start);
    const lenis = window.__lenis;
    if (lenis) {
      lenis.scrollTo(targetY, { duration: JUMP_DURATION_S });
    } else {
      window.scrollTo({ top: targetY, behavior: "smooth" });
    }
  }, []);

  // Defer scroll choreography and source attachment until Work enters the viewport.
  useEffect(() => {
    const root = rootRef.current!;
    const observer = new IntersectionObserver(([entry]) => {
      const inView = entry.intersectionRatio >= .001;
      if (inView) setArmed(true);
      setNear(inView);
    }, { threshold: .001 });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!armed) return;
    if (reduced) {
      syncPlayback(-1);
      return;
    }

    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;

    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    // Desktop (>=768px): pinned stage with expanding window transition between consecutive projects.
    mm.add("(min-width: 768px)", () => {
      const slides = slideRefs.current.filter((s): s is HTMLElement => s !== null);
      if (!slides.length) return;

      root.dataset.pinned = "true";

      const updateVisibility = (currentActive: number, outgoingIdx: number) => {
        slides.forEach((slide, i) => {
          const isActive = i === currentActive;
          const isVisible = isActive || i === outgoingIdx;
          if (slide.inert === isActive) slide.inert = !isActive;
          const hidden = String(!isVisible);
          if (slide.dataset.hidden !== hidden) slide.dataset.hidden = hidden;
        });
      };

      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          id: "work-carousel-pin",
          trigger: stage,
          start: "top top",
          end: () => `+=${Math.round(window.innerHeight * (TOTAL / 100))}`,
          pin: true,
          scrub: 0.35,
          invalidateOnRefresh: true,
        },
      });
      pinTriggerRef.current = tl.scrollTrigger ?? null;
      // This pin is created after later sections' triggers (the carousel loads lazily), so re-sort every trigger by
      // page position and re-measure; otherwise the Journey zipper keeps a start computed without this pin's spacer
      // and draws over projects 4 to 7.
      requestAnimationFrame(() => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });

      // Initial resting states for slides 1..N-1.
      slides.forEach((slide, i) => {
        if (i === 0) return;
        const inner = slide.querySelector<HTMLElement>(".wc-slide-inner");
        gsap.set(slide, { clipPath: WINDOW_START });
        if (inner) gsap.set(inner, { opacity: 0 });
      });

      // Build each transition beat: 55 settled, 35 expanding window transition.
      for (let i = 1; i < slides.length; i++) {
        const prevSlide = slides[i - 1];
        const prevInner = prevSlide.querySelector<HTMLElement>(".wc-slide-inner");
        const prevDim = prevSlide.querySelector<HTMLElement>(".wc-dim");
        const prevCopy = prevSlide.querySelector<HTMLElement>(".wc-copy");
        const nextSlide = slides[i];
        const nextInner = nextSlide.querySelector<HTMLElement>(".wc-slide-inner");
        const tStart = (i - 1) * BEAT + SETTLE;

        // Outgoing composition scales 1 -> 0.965, rises 24px, dims to brightness 0.55 (scrim opacity 0.45).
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
        // Incoming window opens from 36% x 18% centred at (50%, 62%) to full stage.
        tl.fromTo(
          nextSlide,
          { clipPath: WINDOW_START },
          { clipPath: WINDOW_END, duration: TRANS, ease: easeWindow },
          tStart
        );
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

      // Hold the final slide (FitTrack) settled for 55 units before releasing the pin.
      tl.to({}, { duration: SETTLE }, (slides.length - 1) * BEAT);

      // Update active slide, visibility, and playback purely from scrubbed timeline progress (no layout reads).
      const onScrollUpdate = () => {
        const t = tl.progress() * TOTAL;
        let nextActive = 0;
        let outgoingIdx = -1;
        let nextPlaying = 0;

        for (let i = 1; i < slides.length; i++) {
          const tStart = (i - 1) * BEAT + SETTLE;
          const tEnd = i * BEAT;
          if (t >= tEnd) {
            nextActive = i;
            outgoingIdx = -1;
            nextPlaying = i;
          } else if (t >= tStart) {
            const raw = (t - tStart) / TRANS;
            const eased = easeWindow(raw);
            nextActive = raw >= 0.5 ? i : i - 1;
            outgoingIdx = raw >= 0.5 ? i - 1 : i;
            nextPlaying = windowCoverage(eased) >= PLAY_COVERAGE ? i : -1;
            break;
          } else {
            break;
          }
        }

        if (activeRef.current !== nextActive) {
          activeRef.current = nextActive;
          setActive(nextActive);
          bumpLiveIfNeeded(nextActive);
        }
        updateVisibility(nextActive, outgoingIdx);
        syncPlayback(tl.scrollTrigger?.isActive && !document.hidden ? nextPlaying : -1);
      };

      tl.eventCallback("onUpdate", onScrollUpdate);
      onScrollUpdate();

      // Guard fast wheel flicks inside the pinned stage so every project shows in order (never skips 4 projects).
      let wheelLockUntil = 0;
      const onWheel = (e: WheelEvent) => {
        const trigger = pinTriggerRef.current;
        if (!trigger || !trigger.isActive || Math.abs(e.deltaY) < 90) return;
        const dir = e.deltaY > 0 ? 1 : -1;
        const cur = activeRef.current;
        if ((dir < 0 && cur <= 0) || (dir > 0 && cur >= slides.length - 1)) return;
        e.preventDefault();
        const now = performance.now();
        if (now < wheelLockUntil) return;
        wheelLockUntil = now + 520;
        jumpTo(cur + dir);
      };
      stage.addEventListener("wheel", onWheel, { passive: false });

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
        stage.removeEventListener("wheel", onWheel);
        document.removeEventListener("visibilitychange", onVisibility);
        pinTriggerRef.current = null;
        delete root.dataset.pinned;
        syncPlayback(-1);
        slides.forEach(slide => {
          slide.inert = false;
          delete slide.dataset.hidden;
        });
      };
    });

    // Phone (<768px): vertical sequence, same window reveal over 160px of scroll, no pin.
    mm.add("(max-width: 767px)", () => {
      const slides = slideRefs.current.filter((s): s is HTMLElement => s !== null);
      const slideMotion: (() => void)[] = [];

      slides.forEach((slide, i) => {
        if (i === 0) return;
        slideMotion.push(whenNearby(slide, () => {
          const context = gsap.context(() => {
            const tween = gsap.timeline({ scrollTrigger: { trigger: slide, start: "top 92%", end: "+=160", scrub: .35 } });
            tween.fromTo(
              slide,
              { clipPath: WINDOW_START },
              {
                clipPath: WINDOW_END,
                ease: easeWindow,
                duration: 1,
              }, 0
            );
            const inner = slide.querySelector(".wc-slide-inner");
            if (inner) tween.fromTo(inner, { opacity: 0 }, { opacity: 1, duration: 1 - revealStart, ease: "power2.out" }, revealStart);
          }, slide);
          return () => context.revert();
        }));
      });

      const media = slides.map(slide => slide.querySelector<HTMLElement>(".wc-media")!);
      const visibleMedia = new Set<number>();
      const io = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const idx = media.indexOf(entry.target as HTMLElement);
          if (entry.intersectionRatio >= .5) visibleMedia.add(idx);
          else visibleMedia.delete(idx);
        }
        const idx = visibleMedia.size ? Math.min(...visibleMedia) : -1;
        if (idx >= 0 && activeRef.current !== idx) { activeRef.current = idx; setActive(idx); }
        syncPlayback(document.hidden ? -1 : idx);
      }, { threshold: [0, .5] });
      media.forEach(element => io.observe(element));
      const onVisibility = () => {
        if (document.hidden) syncPlayback(-1);
        else media.forEach(element => { io.unobserve(element); io.observe(element); });
      };
      document.addEventListener("visibilitychange", onVisibility);

      return () => {
        document.removeEventListener("visibilitychange", onVisibility);
        io.disconnect();
        slideMotion.forEach(dispose => dispose());
        videoRefs.current.forEach(entry => pauseEntry(entry));
      };
    });

    return () => {
      mm.revert();
    };
  }, [armed, reduced, syncPlayback, bumpLiveIfNeeded, jumpTo]);

  return (
    <div ref={rootRef} className="wc-root" role="region" aria-label={WORK_LABEL}>
      <div ref={stageRef} className="wc-stage">
        {WORK.map((item, i) => {
          const media = WORK_MEDIA[item.slug];
          const externalHref = EXTERNAL_LINKS[item.slug];
          const displayName = item.shortName ?? item.name;
          // Only preload the active project and the next project.
          const shouldPreload = near && !reduced && (i === active || i === active + 1);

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
              <div className="wc-slide-inner">
                <div className="wc-copy">
                  <h3 className="wc-heading">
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
                  </h3>
                </div>

                {media && (
                  <SlideMedia
                    item={item}
                    media={media}
                    reduced={reduced}
                    isPhone={isPhone}
                    isActive={i === active}
                    isPlaying={i === playing}
                    preload={shouldPreload}
                    reloadKey={reloadKeys[i] ?? 0}
                    registerVideo={registerVideo}
                    index={i}
                  />
                )}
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
