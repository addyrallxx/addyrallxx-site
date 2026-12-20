"use client";

/*
 * Taste section: staggered letters settle into a precise display word with a 2px
 * caliper reveal, paired with a scrubbed clip-path morph and parallax body band.
 * Rendered by app/page.tsx.
 * Vault techniques: I03 Parallax and T03/I01 gentle clip-path settle (scrub 0.75).
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TASTE } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./taste.css";

/** Renders the Taste statement with scrubbed kerning settle and depth parallax. */
export function Taste() {
  const root = useRef<HTMLElement>(null);
  const copy: typeof TASTE & { measureLabel?: string } = TASTE;
  const last = TASTE.lines.length - 1;
  const word = TASTE.lines[last].match(/\S+\s*$/)?.[0] ?? "";
  const prefix = TASTE.lines[last].slice(0, TASTE.lines[last].length - word.length);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const letters = el.querySelectorAll(".taste-letter");
      const band = el.querySelector<HTMLElement>(".taste-band");
      const offsets = [0, 14, -6, 22, 4, -10];
      const mobile = innerWidth < 720;
      let measured = false;

      const guide = gsap
        .timeline({ paused: true })
        .to(el.querySelector(".taste-measure"), { opacity: 1, duration: 0.2, ease: "power2.out" })
        .to(el.querySelector(".taste-measure"), { opacity: 0, duration: 0.35, ease: "power2.out" }, "+=0.7");

      gsap
        .timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: el,
            start: "top 82%",
            end: "center 45%",
            scrub: 0.75,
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
          { x: i => ((offsets[i % offsets.length] * innerWidth) / 1400) * (mobile ? 0.55 : 1), y: i => (i % 2 ? -(1 + (i % 3)) : 1 + (i % 3)) },
          { x: 0, y: 0, duration: 1 },
          0,
        )
        .fromTo(el.querySelector(".taste-first-line"), { yPercent: 110 }, { yPercent: 0, duration: 0.7 }, 0)
        .fromTo(el.querySelector(".taste-body"), { y: mobile ? 16 : 28, opacity: 0 }, { y: mobile ? -4 : -8, opacity: 1, duration: 0.6 }, 0.4);

      // Compositor-only transform/opacity settle avoids per-frame clip-path repaints.
      if (band) {
        gsap.fromTo(
          band,
          { y: mobile ? 14 : 20, scaleX: 0.96, opacity: 0.5 },
          {
            y: 0,
            scaleX: 1,
            opacity: 1,
            ease: "none",
            scrollTrigger: {
              trigger: band,
              start: "top 92%",
              end: "top 55%",
              scrub: 0.85,
            },
          },
        );
      }
    });

    return () => media.revert();
  }, []);

  return (
    <section id="taste" className="home-section taste" aria-labelledby="taste-heading" ref={root}>
      <SectionReveal>
        <h2 id="taste-heading" className="sr-only">
          {TASTE.label}
        </h2>
        <p className="t-display-l section-heading" data-custom-reveal aria-label={TASTE.lines.join(" ")}>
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
                              <span>{copy.measureLabel}</span>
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
          <p className="t-body section-body taste-body" data-custom-reveal>
            {TASTE.body}
          </p>
        </div>
      </SectionReveal>
    </section>
  );
}
