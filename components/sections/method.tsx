"use client";

/*
 * Method section: three unnumbered editorial rows with masked title rises,
 * WordReveal bodies, and subtle compositor-only vertical parallax registered
 * inside onWarm().
 * Rendered by app/page.tsx.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { METHOD } from "@/lib/content";
import { WordReveal, runOnWarm } from "@/components/ui/word-reveal";
import "./method.css";

/** Renders the How I work rows without index numbers, using WordReveal on bodies. */
export function Method() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    let media: gsap.MatchMedia | undefined;
    const cancel = runOnWarm(() => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const rows = Array.from(el.querySelectorAll<HTMLElement>(".method-row"));
        const mobile = innerWidth < 720;

        rows.forEach(row => {
          const title = row.querySelector<HTMLElement>(".method-title-inner");
          const body = row.querySelector<HTMLElement>(".method-body-wrap");

          if (title) {
            gsap.fromTo(
              title,
              { yPercent: 100 },
              {
                yPercent: 0,
                ease: "none",
                scrollTrigger: {
                  trigger: row,
                  start: "top 90%",
                  end: "top 60%",
                  scrub: 0.45,
                },
              },
            );
          }

          if (body) {
            gsap.fromTo(
              body,
              { y: mobile ? 10 : 20 },
              {
                y: mobile ? -4 : -8,
                ease: "none",
                scrollTrigger: {
                  trigger: row,
                  start: "top 92%",
                  end: "bottom 35%",
                  scrub: 0.5,
                },
              },
            );
          }
        });
      });
    });

    return () => {
      cancel();
      media?.revert();
    };
  }, []);

  return (
    <section
      id="method"
      ref={root}
      className="home-section method-section"
      aria-labelledby="method-heading"
    >
      <div className="method-container">
        <h2 id="method-heading" className="sr-only">
          {METHOD.label}
        </h2>
        <div className="method-list">
          {METHOD.items.map(item => (
            <div className="method-row" key={item.title}>
              <h3 className="method-title">
                <span className="method-title-mask">
                  <span className="method-title-inner">{item.title}</span>
                </span>
              </h3>
              <div className="method-body-wrap">
                <WordReveal as="p" text={item.body} className="t-body method-body" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
