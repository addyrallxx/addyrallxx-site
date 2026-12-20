"use client";

/*
 * Questions (FAQ) section with scrubbed scroll-depth entrance when items exist.
 * Rendered by app/page.tsx. Returns null while FAQ.items is empty.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { FAQ } from "@/lib/content";
import "./questions.css";

/** Renders accessible FAQ disclosures with scrubbed depth reveals when populated. */
export function Questions() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!FAQ.items.length) return;
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const items = Array.from(el.querySelectorAll<HTMLElement>(".question"));
      const mobile = innerWidth < 720;
      items.forEach(item => {
        gsap.fromTo(
          item,
          { y: mobile ? 14 : 24, opacity: 0.2 },
          {
            y: 0,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: item,
              start: "top 92%",
              end: "top 66%",
              scrub: 0.75,
            },
          },
        );
      });
    });

    return () => media.revert();
  }, []);

  if (!FAQ.items.length) return null;

  return (
    <section id="questions" ref={root} className="home-section questions-section" aria-labelledby="questions-heading">
      <h2 id="questions-heading" className="sr-only">
        {FAQ.label}
      </h2>
      {FAQ.items.map(item => (
        <details className="question" key={item.q}>
          <summary className="t-title">
            <span>{item.q}</span>
            <span className="question-indicator" aria-hidden="true" />
          </summary>
          <p className="t-body">{item.a}</p>
        </details>
      ))}
    </section>
  );
}
