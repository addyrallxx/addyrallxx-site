// Other Things card fan (home section). Rendered on the home page; reads OTHER from lib/content.ts.
"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import Image from "next/image";
import { TransitionLink as Link } from "@/components/page-transition";
import { OTHER } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./other-things.css";

/** Symmetric easeInOutQuad so fanning out and folding back in feel equally smooth. */
function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

// Three equal cards stacked, spreading over scroll. --p (0 stacked, 1 spread)
// drives every transform from CSS, so reduced motion and no-JS keep the spread.
export function OtherThings() {
  const fan = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState(-1);

  // Scrub --p directly from live viewport geometry so it stays accurate even if
  // sections above change height, fanning out scrolling down and folding in up.
  useEffect(() => {
    const el = fan.current;
    if (!el) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      el.style.setProperty("--p", "1");
      return;
    }

    let rafId = 0;
    let current = 0;
    let target = 0;
    let cachedDocTop = 0;

    const recalcDocTop = () => {
      cachedDocTop = el.getBoundingClientRect().top + window.scrollY;
    };

    const measure = () => {
      const vh = window.innerHeight;
      const mobile = window.innerWidth < 720;
      const startTop = vh * 0.88;
      const travel = mobile ? 320 : 520;
      // Avoid per-scroll getBoundingClientRect() layout thrash by reading cached document top.
      const liveTop = cachedDocTop - window.scrollY;
      const raw = Math.max(0, Math.min(1, (startTop - liveTop) / travel));
      target = easeInOutQuad(raw);
    };

    const onResize = () => {
      recalcDocTop();
      schedule();
    };

    const tick = () => {
      rafId = 0;
      const diff = target - current;
      if (Math.abs(diff) < 0.001) {
        current = target;
        el.style.setProperty("--p", current.toFixed(4));
        return;
      }
      current += diff * 0.12;
      el.style.setProperty("--p", current.toFixed(4));
      rafId = window.requestAnimationFrame(tick);
    };

    const schedule = () => {
      measure();
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const onMotionChange = () => {
      if (mq.matches) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        el.style.setProperty("--p", "1");
      } else {
        schedule();
      }
    };

    // Snap initial state immediately so the fold starts clean on first paint.
    recalcDocTop();
    measure();
    current = target;
    el.style.setProperty("--p", current.toFixed(4));

    const ro = new ResizeObserver(() => recalcDocTop());
    ro.observe(document.body);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    mq.addEventListener("change", onMotionChange);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", onMotionChange);
    };
  }, []);
  // Phone: first tap brings the card forward, second tap follows the link.
  const tap = (i: number) => (event: MouseEvent) => {
    if (!matchMedia("(max-width: 719px)").matches || front === i) return;
    event.preventDefault(); setFront(i);
  };
  return <section className="home-section other-gallery" aria-labelledby="other-heading">
    <SectionReveal>
      <div className="other-band">
        <h2 id="other-heading" className="t-display-l" aria-label={OTHER.left + " " + OTHER.right}><span aria-hidden="true">{OTHER.left}</span></h2>
        <div className="fan-composition"><div className="card-fan" ref={fan}>
          {OTHER.items.map((item, i) => (
            <div className="fan-card" key={item.name} data-front={front === i} style={{ "--i": i } as CSSProperties}>
              <Link href={item.href} prefetch={false} className="fan-link" data-cursor="View" onClick={tap(i)}>
                <span className="fan-face"><Image src={item.image} alt="" width={item.width} height={item.height} quality={90} sizes="(max-width: 719px) 148px, 232px" /></span>
                <span className="fan-meta">
                  <span className="fan-text"><strong>{item.name}</strong><span>{item.line}</span></span>
                </span>
              </Link>
            </div>
          ))}
        </div></div>
        <span className="t-display-l" aria-hidden="true">{OTHER.right}</span>
      </div>
    </SectionReveal>
  </section>;
}
