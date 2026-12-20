"use client";

/*
 * One-beat, interruptible route transition provider and TransitionLink.
 * Rendered by app/layout.tsx around Chrome and route children.
 * Timeline (about 1 s): the outgoing page recedes (scale 1 to .975, dims) and a
 * viewport blur veil rises over 380 ms; the route swaps at 380 ms; the incoming
 * page rises from 24 px while the veil clears. No sheet, no letters, no wipes.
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

// Seconds: outgoing recede and route swap, then the incoming settle. Total about 1.0 s.
const COVER = 0.38;
const SETTLE = 0.62;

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
      gsap.set(veil.current, { opacity: 0, clearProps: "willChange" });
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

      // Incoming page starts 24 px low and dim; the veil still holds the blur.
      gsap.set(content.current, { scale: 1, y: 24, opacity: 0.4, willChange: "transform, opacity" });
      if (veil.current) {
        veil.current.hidden = false;
        gsap.set(veil.current, { opacity: 1, willChange: "opacity" });
      }

      // The cover beat always runs its full 380 ms before the incoming settle begins.
      const start = Math.max(COVER, timeline.time());
      const finish = start + SETTLE;

      document.documentElement.dataset.transition = "revealing";
      window.dispatchEvent(new Event("route:ready"));

      timeline.to(content.current, { y: 0, opacity: 1, duration: SETTLE, ease: "expo.out" }, start);
      if (veil.current) {
        timeline.to(veil.current, { opacity: 0, duration: SETTLE * 0.9, ease: "power2.out" }, start);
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

  /** Start or interrupt and retarget a route transition. */
  const navigate = (href: string) => {
    const target = new URL(href, location.href);
    const id = ++navCounter.current;

    // Same-page anchor or reduced-motion: 200 ms crossfade, no beat.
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
    gsap.set(veil.current, { willChange: "opacity" });
    gsap.set(content.current, { willChange: "transform, opacity" });

    const timeline = gsap.timeline();
    animation.current = timeline;

    // Outgoing page recedes to .975 and dims while the blur veil rises.
    timeline.to(content.current, { scale: 0.975, y: 0, opacity: 0.45, duration: COVER, ease: "power2.inOut" }, 0);
    timeline.to(veil.current, { opacity: 1, duration: COVER, ease: "power2.inOut" }, 0);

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
      {!reduced && <div className="route-veil" ref={veil} hidden aria-hidden="true" />}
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
