"use client";

/*
 * AlongsideSchool section with two-speed parallax rows and masked line reveals.
 * Rendered by app/page.tsx.
 * Vault techniques: I03 Parallax (title and description travel at distinct speeds)
 * and H09 masked text reveal on scroll (scrub 0.75).
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SIDE } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./alongside-school.css";

/** Renders the Alongside school index with scrubbed masked reveals and two-speed parallax. */
export function AlongsideSchool() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const rows = Array.from(el.querySelectorAll<HTMLElement>(".alongside-row"));
      const mobile = innerWidth < 720;
      rows.forEach(row => {
        const title = row.querySelector<HTMLElement>(".alongside-title-inner");
        const line = row.querySelector<HTMLElement>(".alongside-line-inner");

        // Masked line entrance scrubbed to viewport entry.
        if (title) {
          gsap.fromTo(
            title,
            { yPercent: 105, opacity: 0.15 },
            {
              yPercent: 0,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: row,
                start: "top 92%",
                end: "top 62%",
                scrub: 0.75,
              },
            },
          );
        }

        // Description lags slightly behind the title for gentle two-speed depth.
        if (line) {
          gsap.fromTo(
            line,
            { y: mobile ? 14 : 26, opacity: 0.15 },
            {
              y: mobile ? -4 : -8,
              opacity: 1,
              ease: "none",
              scrollTrigger: {
                trigger: row,
                start: "top 94%",
                end: "bottom 35%",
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
    <section ref={root} className="home-section alongside-section" aria-labelledby="side-heading">
      <SectionReveal>
        <h2 id="side-heading" className="sr-only">
          {SIDE.label}
        </h2>
        <div className="index-list">
          {SIDE.items.map((item, i) => (
            <div
              className="index-row plain-row alongside-row"
              key={item.name}
              style={{ "--row-index": i } as React.CSSProperties}
            >
              <h3 className="t-title">
                <span className="alongside-title-mask">
                  <span className="alongside-title-inner">{item.name}</span>
                </span>
              </h3>
              <p className="t-body section-body" data-custom-reveal>
                <span className="alongside-line-mask">
                  <span className="alongside-line-inner">{item.line}</span>
                </span>
              </p>
            </div>
          ))}
        </div>
      </SectionReveal>
    </section>
  );
}
