"use client";

/*
 * Method section with clip-path settling and three-speed scrubbed parallax across
 * copper index numerals, titles, and body lines.
 * Rendered by app/page.tsx.
 * Vault techniques: I03 Parallax and I04 progressive row settling (scrub 0.8).
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { METHOD } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./method.css";

/** Renders the How I work section with scrubbed clip-path morph and parallax depth. */
export function Method() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const rows = Array.from(el.querySelectorAll<HTMLElement>(".method-row"));
      const mobile = innerWidth < 720;
      rows.forEach(row => {
        const numeral = row.querySelector<HTMLElement>(".method-numeral");
        const title = row.querySelector<HTMLElement>(".method-title-inner");
        const body = row.querySelector<HTMLElement>(".method-body-inner");

        // Compositor-only transform/opacity settle avoids per-frame clip-path repaints.
        gsap.fromTo(
          row,
          { y: mobile ? 14 : 22, opacity: 0.4 },
          {
            y: 0,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: row,
              start: "top 92%",
              end: "top 64%",
              scrub: 0.75,
            },
          },
        );

        // Numeral travels fastest, title middle, body slowest for tactile depth.
        if (numeral) {
          gsap.fromTo(
            numeral,
            { y: mobile ? 14 : 24 },
            {
              y: mobile ? -8 : -16,
              ease: "none",
              scrollTrigger: {
                trigger: row,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.8,
              },
            },
          );
        }

        if (title) {
          gsap.fromTo(
            title,
            { yPercent: 100, opacity: 0.2 },
            {
              yPercent: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: row,
                start: "top 90%",
                end: "top 62%",
                scrub: 0.75,
              },
            },
          );
        }

        if (body) {
          gsap.fromTo(
            body,
            { y: mobile ? 16 : 28, opacity: 0.2 },
            {
              y: mobile ? -4 : -6,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: row,
                start: "top 92%",
                end: "bottom 40%",
                scrub: 0.85,
              },
            },
          );
        }
      });
    });

    return () => media.revert();
  }, []);

  return (
    <section id="method" ref={root} className="home-section method-section" aria-labelledby="method-heading">
      <SectionReveal>
        <h2 id="method-heading" className="sr-only">
          {METHOD.label}
        </h2>
        <div className="index-list">
          {METHOD.items.map((item, i) => (
            <div
              className="index-row method-row"
              key={item.title}
              style={{ "--row-index": i } as React.CSSProperties}
            >
              <span className="t-label index-number method-numeral">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="t-title">
                <span className="method-title-mask">
                  <span className="method-title-inner">{item.title}</span>
                </span>
              </h3>
              <p className="t-body section-body" data-custom-reveal>
                <span className="method-body-mask">
                  <span className="method-body-inner">{item.body}</span>
                </span>
              </p>
            </div>
          ))}
        </div>
      </SectionReveal>
    </section>
  );
}
