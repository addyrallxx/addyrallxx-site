"use client";

/*
 * Taste section: staggered letters settle into exact alignment on scroll with
 * a 2px measurement caliper reveal, paired with a WordReveal editorial body.
 * All ScrollTriggers register inside onWarm() before the loader opens.
 * Rendered by app/page.tsx.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TASTE } from "@/lib/content";
import { WordReveal, runOnWarm } from "@/components/ui/word-reveal";
import "./taste.css";

/** Renders the Taste statement with scrubbed kerning settle and WordReveal body. */
export function Taste() {
  const root = useRef<HTMLElement>(null);
  const last = TASTE.lines.length - 1;
  const word = TASTE.lines[last].match(/\S+\s*$/)?.[0] ?? "";
  const prefix = TASTE.lines[last].slice(0, TASTE.lines[last].length - word.length);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    let media: gsap.MatchMedia | undefined;
    const cancel = runOnWarm(() => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const letters = el.querySelectorAll(".taste-letter");
        const firstLine = el.querySelector(".taste-first-line");
        const measure = el.querySelector(".taste-measure");
        const offsets = [0, 14, -6, 22, 4, -10];
        const mobile = innerWidth < 720;
        let measured = false;

        const guide = gsap
          .timeline({ paused: true })
          .to(measure, { opacity: 1, duration: 0.2, ease: "power2.out" })
          .to(measure, { opacity: 0, duration: 0.35, ease: "power2.out" }, "+=0.7");

        gsap
          .timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: el,
              start: "top 82%",
              end: "center 45%",
              scrub: 0.45,
              invalidateOnRefresh: true,
            },
            onComplete: () => {
              if (!measured) {
                measured = true;
                guide.play();
              }
            },
          })
          .fromTo(
            letters,
            {
              x: i =>
                ((offsets[i % offsets.length] * innerWidth) / 1400) * (mobile ? 0.55 : 1),
              y: i => (i % 2 ? -(1 + (i % 3)) : 1 + (i % 3)),
            },
            { x: 0, y: 0, duration: 1 },
            0,
          )
          .fromTo(firstLine, { yPercent: 105 }, { yPercent: 0, duration: 0.7 }, 0);
      });
    });

    return () => {
      cancel();
      media?.revert();
    };
  }, []);

  return (
    <section id="taste" className="home-section taste" aria-labelledby="taste-heading" ref={root}>
      <div className="taste-container">
        <h2 id="taste-heading" className="sr-only">
          {TASTE.label}
        </h2>
        <p className="t-display-l section-heading" data-custom-reveal>
          <span className="sr-only">{TASTE.lines.join(" ")}</span>
          {TASTE.lines.map((line, i) => (
            <span className="section-line" aria-hidden="true" key={i}>
              <span className={i === 0 ? "taste-first-line" : undefined}>
                {i === last ? (
                  <>
                    {prefix}
                    <span className="taste-word">
                      {Array.from(word).map((letter, j) => (
                        <span className="taste-letter" key={j}>
                          {letter}
                          {j === 1 && (
                            <span className="taste-measure t-label" aria-hidden="true">
                              <span>{TASTE.measureLabel}</span>
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                  </>
                ) : (
                  line
                )}
              </span>
            </span>
          ))}
        </p>
        <div className="editorial-grid taste-band">
          <WordReveal as="p" text={TASTE.body} className="t-body taste-body" />
        </div>
      </div>
    </section>
  );
}
