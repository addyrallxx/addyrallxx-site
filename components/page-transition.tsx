"use client";

/*
 * Interruptible route transition provider and TransitionLink: a charcoal sheet with a curved edge covers, names the destination over a copper thread, then lifts away while the new page settles; same-page anchors glide.
 * Rendered by app/layout.tsx around Chrome and route children.
 * Timeline (about 1.45 s): sheet covers in 600 ms (power3.inOut, top edge flattens), route swaps,
 * sheet lifts away in 850 ms (expo.inOut, bottom edge curves) while the page settles from 40 px.
 * Reduced motion: 200 ms crossfade. Nav links prefetch their route on intent.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "@/components/ui/use-reduced-motion";
import { SiteFooter } from "@/components/chrome/footer";
import "./page-transition.css";

const Navigation = createContext<((href: string) => void) | null>(null);

// Seconds: the sheet rises and covers, holds while the route swaps and the thread draws, then lifts away.
// Total about 1.45 s: slow, blended, Apple-like (Adnan 2026-12-20). Vault: web-patterns T07 logo cover plus I01 curved seam.
const COVER = 0.6;
const SETTLE = 0.85;

/** Human label for a destination path, shown on the sheet while the route swaps. */
function labelFor(path: string): string {
  if (path === "/school") return "School";
  if (path === "/work" || path.startsWith("/work/")) return path === "/work" ? "Work" : path.split("/").pop()!.replace(/-/g, " ");
  return "Home";
}

/** True for hrefs the transition owns (internal routes of this site). */
function isInternalRoute(target: URL): boolean {
  return (
    target.origin === location.origin &&
    (target.pathname === "/" ||
      target.pathname === "/school" ||
      target.pathname === "/work" ||
      target.pathname.startsWith("/work/"))
  );
}

/** Route transition wrapper providing the single-beat, interruptible navigation. */
export function PageTransition({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const reduced = usePrefersReducedMotion();

  const [scrollRequest, setScrollRequest] = useState(0);
  const veil = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const thread = useRef<HTMLSpanElement>(null);
  const content = useRef<HTMLDivElement>(null);

  const pending = useRef<{ path: string; hash: string; id: number } | null>(null);
  const navCounter = useRef(0);
  const animation = useRef<gsap.core.Timeline | null>(null);
  const headingTween = useRef<gsap.core.Tween | null>(null);
  const crossfade = useRef<gsap.core.Tween | null>(null);
  const deadline = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Clean up all transition state, inline transforms, veil, and restore scrolling. */
  const reset = useCallback(() => {
    clearTimeout(deadline.current);
    animation.current?.kill();
    animation.current = null;
    pending.current = null;

    if (veil.current) {
      gsap.killTweensOf(veil.current);
      veil.current.hidden = true;
      gsap.set(veil.current, { clearProps: "transform,borderRadius,willChange" });
      if (label.current) gsap.set(label.current, { clearProps: "transform,opacity" });
      if (thread.current) gsap.set(thread.current, { clearProps: "transform" });
    }
    if (content.current) {
      gsap.killTweensOf(content.current);
      gsap.set(content.current, { clearProps: "transform,opacity,willChange" });
      content.current.inert = false;
      content.current.removeAttribute("aria-busy");
    }
    delete document.documentElement.dataset.transition;
    window.__lenis?.start();
  }, []);

  /** Reduced-motion and popstate 200 ms crossfade. */
  const fade = useCallback(() => {
    crossfade.current?.kill();
    if (content.current) {
      crossfade.current = gsap.fromTo(
        content.current,
        { opacity: 0.01 },
        { opacity: 1, duration: 0.2, ease: "power1.out", clearProps: "opacity" },
      );
    }
  }, []);

  useEffect(() => {
    const preventScroll = (event: Event) => {
      if (pending.current) event.preventDefault();
    };
    const preventKeys = (event: KeyboardEvent) => {
      if (
        pending.current &&
        [" ", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(event.key)
      ) {
        event.preventDefault();
      }
    };
    const onPopState = () => {
      reset();
      headingTween.current?.kill();
      fade();
    };
    window.addEventListener("wheel", preventScroll, { passive: false });
    window.addEventListener("touchmove", preventScroll, { passive: false });
    window.addEventListener("keydown", preventKeys);
    window.addEventListener("popstate", onPopState);
    return () => {
      reset();
      headingTween.current?.kill();
      crossfade.current?.kill();
      window.removeEventListener("wheel", preventScroll);
      window.removeEventListener("touchmove", preventScroll);
      window.removeEventListener("keydown", preventKeys);
      window.removeEventListener("popstate", onPopState);
    };
  }, [reset, fade]);

  useEffect(() => {
    if (!reduced) return;
    reset();
    headingTween.current?.kill();
    if (content.current) {
      gsap.set(
        content.current.querySelectorAll(".route-heading-rise .section-line > span, .route-heading-rise .hero-line > span"),
        { clearProps: "transform" },
      );
    }
  }, [reduced, reset]);

  // When the new route has mounted: restore scroll, then run the incoming settle.
  useEffect(() => {
    const target = pending.current;
    const timeline = animation.current;
    if (!target || target.path !== pathname) return;
    let cancelled = false;
    const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));

    void (async () => {
      await document.fonts.ready;
      // Going home: keep the sheet closed until the room has drawn its first frame, so it never opens on an empty canvas.
      if (target.path === "/" && !target.hash && !document.querySelector(".room-scene[data-ready]")) {
        await Promise.race([new Promise(r => window.addEventListener("room:ready", r, { once: true })), new Promise(r => setTimeout(r, 5000))]);
      }
      await frame();
      await frame();
      if (cancelled || pending.current?.id !== target.id) return;

      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.refresh();
      await frame();
      if (cancelled || pending.current?.id !== target.id) return;

      const anchor = target.hash ? document.getElementById(decodeURIComponent(target.hash.slice(1))) : null;
      const destination = anchor?.querySelector<HTMLElement>("h1, h2") ?? anchor;
      const header = document.querySelector(".chrome-top")?.getBoundingClientRect();
      const y = destination
        ? destination.getBoundingClientRect().top + window.scrollY - (header?.bottom ?? 80) - 16
        : 0;

      if (window.__lenis) {
        window.__lenis.resize();
        window.__lenis.scrollTo(y, { immediate: true, force: true });
      } else {
        window.scrollTo(0, y);
      }

      if (!timeline || !content.current) {
        reset();
        destination?.setAttribute("tabindex", "-1");
        destination?.focus({ preventScroll: true });
        return;
      }

      const heading = content.current.querySelector<HTMLElement>("h1");
      heading?.classList.add("route-heading-rise");
      const lines = heading?.querySelectorAll<HTMLElement>(".section-line > span, .hero-line > span");
      const targets = lines?.length ? lines : heading;
      if (targets) gsap.set(targets, { yPercent: 105 });

      // Incoming page waits under the sheet: 40 px low, slightly enlarged and dim, then settles as the sheet lifts.
      gsap.set(content.current, { scale: 1.02, y: 40, opacity: 0.6, willChange: "transform, opacity" });
      if (veil.current) {
        veil.current.hidden = false;
        gsap.set(veil.current, { yPercent: 0, willChange: "transform" });
      }

      // The cover beat always runs its full 380 ms before the incoming settle begins.
      const start = Math.max(COVER, timeline.time());
      const finish = start + SETTLE;

      document.documentElement.dataset.transition = "revealing";
      window.dispatchEvent(new Event("route:ready"));

      timeline.to(content.current, { y: 0, scale: 1, opacity: 1, duration: SETTLE, ease: "expo.out" }, start + 0.12);
      if (label.current) timeline.to(label.current, { yPercent: -110, opacity: 0, duration: 0.45, ease: "power3.in" }, start);
      if (veil.current) {
        // The sheet lifts past the new page; its bottom edge bends into a curve as it goes (I01 seam, inverted).
        timeline.to(veil.current, { yPercent: -100, duration: SETTLE, ease: "expo.inOut" }, start);
        timeline.fromTo(veil.current, { borderBottomLeftRadius: "0% 0vh", borderBottomRightRadius: "0% 0vh" }, { borderBottomLeftRadius: "50% 14vh", borderBottomRightRadius: "50% 14vh", duration: SETTLE * 0.7, ease: "power2.out" }, start);
      }

      timeline.call(
        () => {
          if (targets) {
            headingTween.current = gsap.to(targets, {
              yPercent: 0,
              duration: 0.65,
              ease: "expo.out",
              onComplete: () => {
                gsap.set(targets, { clearProps: "transform" });
              },
            });
          }
        },
        [],
        start + 0.08,
      );

      timeline.call(
        () => {
          if (pending.current?.id !== target.id) return;
          const focusTarget = destination ?? heading;
          reset();
          focusTarget?.setAttribute("tabindex", "-1");
          focusTarget?.focus({ preventScroll: true });
          window.dispatchEvent(new Event("route:revealed"));
        },
        [],
        finish,
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, scrollRequest, reset]);

  /** Start or interrupt and retarget a route transition (exposed so chrome nav can use it). */
  const navigate = (href: string) => {
    const target = new URL(href, location.href);
    const id = ++navCounter.current;

    // Same-page anchor: a slow, eased glide to the section (no cover), Apple-like.
    if (target.pathname === pathname && !reduced && target.hash && window.__lenis) {
      const el = document.getElementById(decodeURIComponent(target.hash.slice(1)));
      if (el) {
        history.pushState(null, "", href);
        window.__lenis.scrollTo(el, { offset: -96, duration: 1.6, easing: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2) });
        return;
      }
    }
    // Reduced motion or missing refs: 200 ms crossfade, no beat.
    if (target.pathname === pathname || reduced || !veil.current || !content.current) {
      if (pending.current) reset();
      pending.current = { path: target.pathname, hash: target.hash, id };
      if (target.pathname === pathname) history.pushState(null, "", href);
      else router.push(href, { scroll: false });
      setScrollRequest(value => value + 1);
      fade();
      return;
    }

    // Interruptible: kill any in-flight beat and retarget from the current visual state.
    clearTimeout(deadline.current);
    animation.current?.kill();
    headingTween.current?.kill();

    router.prefetch(href);
    pending.current = { path: target.pathname, hash: target.hash, id };
    window.__lenis?.stop();

    content.current.inert = true;
    content.current.setAttribute("aria-busy", "true");
    document.documentElement.dataset.transition = "covering";

    veil.current.hidden = false;
    if (label.current) label.current.textContent = labelFor(target.pathname);
    gsap.set(veil.current, { yPercent: 100, borderTopLeftRadius: "50% 14vh", borderTopRightRadius: "50% 14vh", borderBottomLeftRadius: "0% 0vh", borderBottomRightRadius: "0% 0vh", willChange: "transform" });
    if (label.current) gsap.set(label.current, { yPercent: 110, opacity: 1 });
    if (thread.current) gsap.set(thread.current, { scaleX: 0 });
    gsap.set(content.current, { willChange: "transform, opacity" });

    const timeline = gsap.timeline();
    animation.current = timeline;

    // Outgoing page recedes (.97, lifts 30 px, dims) while the charcoal sheet rises with a curved leading edge that flattens as it covers.
    timeline.to(content.current, { scale: 0.97, y: -30, opacity: 0.55, duration: COVER, ease: "power3.inOut" }, 0);
    timeline.to(veil.current, { yPercent: 0, borderTopLeftRadius: "0% 0vh", borderTopRightRadius: "0% 0vh", duration: COVER, ease: "power3.inOut" }, 0);
    // The destination name rises and a copper thread draws beneath it (H09 masked rise).
    if (label.current) timeline.to(label.current, { yPercent: 0, duration: 0.55, ease: "expo.out" }, COVER * 0.55);
    if (thread.current) timeline.to(thread.current, { scaleX: 1, duration: 0.7, ease: "power2.inOut" }, COVER * 0.6);

    timeline.call(
      () => {
        if (pending.current?.id !== id) return;
        document.documentElement.dataset.transition = "covered";
        window.dispatchEvent(new Event("route:covered"));
        router.push(href, { scroll: false });
      },
      [],
      COVER,
    );

    deadline.current = setTimeout(reset, 8000);
    window.dispatchEvent(new Event("route:wipe-start"));
  };

  return (
    <Navigation.Provider value={navigate}>
      <div ref={content} className="route-content">
        {children}
        {pathname !== "/" && <SiteFooter standalone />}
      </div>
      {!reduced && <div className="route-veil" ref={veil} hidden aria-hidden="true"><span className="route-sheet-mask"><span className="route-sheet-label" ref={label} /></span><span className="route-sheet-thread" ref={thread} /></div>}
    </Navigation.Provider>
  );
}

/** Drop-in Next.js Link that routes internal portfolio pages through PageTransition and prefetches on intent. */
export function TransitionLink({ onClick, onMouseEnter, onFocus, onTouchStart, ...props }: ComponentProps<typeof Link>) {
  const navigate = useContext(Navigation);
  const router = useRouter();
  // Prefetch the destination when the pointer, focus or a touch shows intent.
  const warm = (event: { currentTarget: HTMLAnchorElement }) => {
    if (props.target === "_blank") return;
    const target = new URL(event.currentTarget.href);
    if (isInternalRoute(target)) router.prefetch(target.pathname);
  };
  return (
    <Link
      {...props}
      onMouseEnter={event => { onMouseEnter?.(event); warm(event); }}
      onFocus={event => { onFocus?.(event); warm(event); }}
      onTouchStart={event => { onTouchStart?.(event); warm(event); }}
      onClick={event => {
        onClick?.(event);
        if (
          !navigate ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          props.target === "_blank" ||
          event.currentTarget.hasAttribute("download")
        ) {
          return;
        }
        const target = new URL(event.currentTarget.href);
        if (!isInternalRoute(target)) return;
        event.preventDefault();
        navigate(target.pathname + target.search + target.hash);
      }}
    />
  );
}
