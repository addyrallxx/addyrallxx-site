"use client";
/*
 * Site header chrome and full-height phone navigation sheet.
 * Rendered in app/layout.tsx on every route.
 * On phones (< 720px), the menu opens as a calm full-height sheet with large links,
 * current-page marker, safe-area contact action, background scroll lock and
 * velocity-aware swipe-down dismissal.
 */

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { usePathname } from "next/navigation";
import { TransitionLink as Link } from "@/components/page-transition";
import { CHROME, NAV, SITE } from "@/lib/content";
import { TransitionLink } from "@/components/page-transition";
import "@/lib/scroll";
import "./current-route.css";

type DragSample = { y: number; t: number };

/** Progressive rubber-band damping when pulling upward past the top of the sheet. */
function rubberbandUp(overshoot: number, height: number): number {
  const c = 0.25;
  return (overshoot * height * c) / (height + c * Math.abs(overshoot));
}

/** Apple-style exponential velocity projection for swipe-to-dismiss decisions. */
function projectVelocity(vyPxPerSec: number, decel = 0.992): number {
  return ((vyPxPerSec / 1000) * decel) / (1 - decel);
}

/** Site navigation bar and phone modal navigation sheet. */
export function Chrome() {
  const pathname = usePathname();
  const [section, setSection] = useState("");
  const sheet = useRef<HTMLDialogElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const previousBodyOverflow = useRef("");
  const previousHtmlOverflow = useRef("");
  const dragRef = useRef<{
    pointerId: number;
    startY: number;
    active: boolean;
    currentY: number;
    samples: DragSample[];
  } | null>(null);
  const springRafRef = useRef<number | null>(null);

  /** Cancel any in-flight snap-back animation and reset inline sheet transform. */
  const clearSheetMotion = () => {
    if (springRafRef.current !== null) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    const dialog = sheet.current;
    if (dialog) {
      dialog.style.transform = "";
      dialog.style.transition = "";
    }
  };

  /** Close the modal sheet immediately. */
  const close = () => {
    clearSheetMotion();
    sheet.current?.close();
  };

  /** Keep keyboard Tab focus cycling inside the open menu dialog. */
  const trapFocus = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.key !== "Tab") return;
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("button, a[href]"));
    if (!controls.length) return;
    const index = controls.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    controls[(index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length].focus();
  };

  useEffect(() => {
    if (pathname !== "/") return;
    const visible = new Map<string, number>();
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) visible.set(entry.target.id, entry.intersectionRect.height);
        else visible.delete(entry.target.id);
      });
      setSection([...visible].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "");
    }, { rootMargin: "-20% 0px -40% 0px", threshold: 0 });
    NAV.forEach(link => {
      const id = link.href.split("#")[1];
      const target = id && document.getElementById(id);
      if (target) observer.observe(target);
    });
    return () => observer.disconnect();
  }, [pathname]);

  /** Return "page" when a navigation link matches the current route or visible home section. */
  const current = (href: string) => {
    if (href === "/#work" && (pathname === "/work" || pathname.startsWith("/work/"))) return "page" as const;
    if (href === pathname || (pathname === "/" && href === `/#${section}`)) return "page" as const;
    return undefined;
  };

  useEffect(() => {
    const dialog = sheet.current;
    const resize = () => {
      if (window.innerWidth >= 720) close();
    };
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      if (springRafRef.current !== null) window.cancelAnimationFrame(springRafRef.current);
      if (dialog?.open) {
        document.body.style.overflow = previousBodyOverflow.current;
        document.documentElement.style.overflow = previousHtmlOverflow.current;
        window.__lenis?.start();
      }
    };
  }, []);

  /** Open the phone menu sheet and lock background page scrolling. */
  const open = () => {
    clearSheetMotion();
    previousBodyOverflow.current = document.body.style.overflow;
    previousHtmlOverflow.current = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    window.__lenis?.stop();
    sheet.current?.showModal();
  };

  /** Restore background scroll and return focus to the menu button after close. */
  const restore = () => {
    clearSheetMotion();
    document.body.style.overflow = previousBodyOverflow.current;
    document.documentElement.style.overflow = previousHtmlOverflow.current;
    window.__lenis?.start();
    menu.current?.focus();
  };

  /** Begin tracking a vertical swipe-down gesture on the phone menu sheet. */
  const onSheetPointerDown = (event: ReactPointerEvent<HTMLDialogElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dialog = sheet.current;
    if (!dialog || !dialog.open) return;
    // Only initiate swipe-to-dismiss when scrolled to the top of the sheet.
    if (dialog.scrollTop > 2) return;
    if (springRafRef.current !== null) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = null;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      active: false,
      currentY: 0,
      samples: [{ y: 0, t: performance.now() }],
    };
  };

  /** Move the sheet 1:1 with the finger once vertical drag hysteresis is crossed. */
  const onSheetPointerMove = (event: ReactPointerEvent<HTMLDialogElement>) => {
    const drag = dragRef.current;
    const dialog = sheet.current;
    if (!drag || !dialog || drag.pointerId !== event.pointerId) return;

    const rawDy = event.clientY - drag.startY;
    if (!drag.active) {
      // Require 10 px downward movement before claiming the gesture so taps stay crisp.
      if (rawDy < 10) return;
      drag.active = true;
      dialog.style.transition = "none";
      try {
        dialog.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events may not carry a capturable pointer id.
      }
    }

    const height = dialog.clientHeight || window.innerHeight;
    const dy = rawDy < 0 ? rubberbandUp(rawDy, height) : rawDy;
    drag.currentY = dy;
    dialog.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;

    const now = performance.now();
    drag.samples.push({ y: dy, t: now });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 90) {
      drag.samples.shift();
    }
  };

  /** Hand off release velocity to either dismiss the sheet or spring it back to rest. */
  const onSheetPointerEnd = (event: ReactPointerEvent<HTMLDialogElement>) => {
    const drag = dragRef.current;
    const dialog = sheet.current;
    if (!drag || !dialog || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;

    if (dialog.hasPointerCapture(event.pointerId)) {
      dialog.releasePointerCapture(event.pointerId);
    }
    if (!drag.active) return;

    let vy = 0;
    if (drag.samples.length >= 2) {
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const dtMs = Math.max(8, last.t - first.t);
      vy = Math.max(-2400, Math.min(3200, ((last.y - first.y) / dtMs) * 1000));
    }

    const height = dialog.clientHeight || window.innerHeight;
    const projected = drag.currentY + projectVelocity(vy, 0.992);
    const shouldDismiss = projected > height * 0.25 || vy > 420;

    if (shouldDismiss) {
      const remaining = Math.max(1, height - drag.currentY);
      const speed = Math.max(800, vy);
      const duration = Math.max(140, Math.min(280, Math.round((remaining / speed) * 1000)));
      const anim = dialog.animate(
        [
          { transform: `translate3d(0, ${drag.currentY.toFixed(1)}px, 0)`, opacity: 1 },
          { transform: `translate3d(0, ${height}px, 0)`, opacity: 0.92 },
        ],
        { duration, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "forwards" },
      );
      anim.onfinish = () => {
        anim.cancel();
        close();
      };
      return;
    }

    // Critically damped spring back to y = 0 carrying the release velocity.
    let y = drag.currentY;
    let v = vy;
    let lastMs = performance.now();
    const omega = (2 * Math.PI) / 0.34;
    const stiffness = omega * omega;
    const damping = 2 * omega;

    const step = (nowMs: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const accel = -stiffness * y - damping * v;
      v += accel * dt;
      y += v * dt;

      if (Math.abs(y) < 0.5 && Math.abs(v) < 8) {
        springRafRef.current = null;
        dialog.style.transform = "";
        dialog.style.transition = "";
        return;
      }
      dialog.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      springRafRef.current = window.requestAnimationFrame(step);
    };
    springRafRef.current = window.requestAnimationFrame(step);
  };

  return <>
    <div className="chrome t-small">
      <header className="chrome-top">
        <div className="chrome-name"><Link href="/">{SITE.name}</Link></div>
        <nav className="chrome-nav" aria-label={CHROME.menu}>
          {NAV.map((link) => <TransitionLink href={link.href} key={link.href} aria-current={current(link.href)}>{link.label}</TransitionLink>)}
          <button ref={menu} className="menu-button" type="button" onClick={open} aria-haspopup="dialog" aria-controls="phone-menu">{CHROME.menu}</button>
        </nav>
      </header>
    </div>
    {/* Native modal dialog supplies the focus trap, inert background and Escape handling. */}
    <dialog
      id="phone-menu"
      className="menu-sheet"
      ref={sheet}
      aria-label={CHROME.menu}
      onClose={restore}
      onCancel={close}
      onKeyDown={trapFocus}
      onPointerDown={onSheetPointerDown}
      onPointerMove={onSheetPointerMove}
      onPointerUp={onSheetPointerEnd}
      onPointerCancel={onSheetPointerEnd}
      data-lenis-prevent
      data-lenis-prevent-wheel
      data-lenis-prevent-touch
    >
      <div className="menu-sheet-handle" aria-hidden="true" />
      <div className="menu-sheet-header">
        <span className="menu-sheet-brand">{SITE.name}</span>
        <button type="button" onClick={close} autoFocus className="menu-sheet-close t-small">{CHROME.close}</button>
      </div>
      <nav className="menu-sheet-nav" aria-label={CHROME.menu}>
        {NAV.map((link) => (
          <TransitionLink
            href={link.href}
            key={link.href}
            onClick={close}
            className="menu-sheet-link t-display-l"
            aria-current={current(link.href)}
          >
            <span>{link.label}</span>
          </TransitionLink>
        ))}
      </nav>
      <div className="menu-sheet-footer">
        <p className="menu-sheet-avail">{CHROME.availability}</p>
        <a href={`mailto:${SITE.email}`} className="menu-sheet-contact" onClick={close}>{SITE.email}</a>
      </div>
    </dialog>
  </>;
}
