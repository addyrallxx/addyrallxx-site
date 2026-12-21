"use client";

/*
 * Info section: opens with display-size WordReveal bio, then a huge "2028"
 * numeral whose fill rises via compositor-only counter-transform with
 * INFO.yearLabel beside it, followed by the four life chapters as a single
 * pinned cross-dissolve sequence on desktop and a vertical flow on phones.
 * Rendered by app/page.tsx.
 */
import { useEffect, useRef } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { INFO } from "@/lib/content";
import { WordReveal, runOnWarm } from "@/components/ui/word-reveal";
import "./info.css";

/** Renders the Info bio, rising 2028 numeral, and pinned/vertical chapters. */
export function Info() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    let media: gsap.MatchMedia | undefined;
    const cancel = runOnWarm(() => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();

      // Rising fill on the 2028 numeral (clip by counter-transform, no clip-path repaint).
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const yearBand = el.querySelector<HTMLElement>(".info-year-band");
        const fillClip = el.querySelector<HTMLElement>(".info-year-fill-clip");
        const fillInner = el.querySelector<HTMLElement>(".info-year-fill-inner");

        if (yearBand && fillClip && fillInner) {
          gsap
            .timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: yearBand,
                start: "top 86%",
                end: "top 34%",
                scrub: 0.35,
              },
            })
            .fromTo(fillClip, { yPercent: 100 }, { yPercent: 0, duration: 1 }, 0)
            .fromTo(fillInner, { yPercent: -100 }, { yPercent: 0, duration: 1 }, 0);
        }
      });

      // Desktop: one pinned sequence where image cross-dissolves/drifts and chapter copy swaps cleanly.
      media.add("(min-width: 720px) and (prefers-reduced-motion: no-preference)", () => {
        const stage = el.querySelector<HTMLElement>(".info-chapters-stage");
        const medias = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-media"));
        const copies = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-copy"));
        if (!stage || medias.length === 0 || copies.length === 0) return;

        const wordGroups = copies.map(copy =>
          Array.from(copy.querySelectorAll<HTMLElement>(".wr-word")),
        );

        // Initial settled state for chapter 0; chapters 1..n start hidden.
        medias.forEach((node, i) => {
          gsap.set(node, {
            opacity: i === 0 ? 1 : 0,
            y: i === 0 ? 0 : 20,
            scale: i === 0 ? 1 : 1.04,
            zIndex: i + 1,
          });
        });
        copies.forEach((node, i) => {
          gsap.set(node, {
            opacity: i === 0 ? 1 : 0,
            y: i === 0 ? 0 : 20,
          });
          if (wordGroups[i].length) {
            gsap.set(wordGroups[i], { opacity: 0.18 });
          }
        });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: stage,
            start: "top top",
            end: "+=300%",
            pin: true,
            scrub: 0.35,
            anticipatePin: 1,
          },
        });

        const count = medias.length;
        for (let i = 0; i < count; i++) {
          const start = i * 1.0;
          const words = wordGroups[i];

          if (i === 0) {
            if (words.length) {
              tl.to(words, { opacity: 1, stagger: 0.45 / words.length, duration: 0.12 }, 0.04);
            }
            tl.to(medias[0], { y: -14, duration: 0.78 }, 0);
          } else {
            // Image cross-dissolves while incoming copy enters only after previous copy clears.
            tl.to(medias[i], { opacity: 1, y: 0, scale: 1, duration: 0.22 }, start - 0.1);
            tl.to(copies[i], { opacity: 1, y: 0, duration: 0.16 }, start + 0.02);
            if (words.length) {
              tl.to(
                words,
                { opacity: 1, stagger: 0.45 / words.length, duration: 0.12 },
                start + 0.14,
              );
            }
            tl.to(medias[i], { y: -14, duration: 0.72 }, start + 0.12);
          }

          if (i < count - 1) {
            const exitAt = start + 0.82;
            tl.to(copies[i], { opacity: 0, y: -14, duration: 0.14 }, exitAt);
            tl.to(medias[i], { opacity: 0, duration: 0.22 }, exitAt + 0.04);
          }
        }
      });

      // Mobile: normal vertical flow with per-chapter WordReveal scrub.
      media.add("(max-width: 719px) and (prefers-reduced-motion: no-preference)", () => {
        const copies = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-copy"));
        copies.forEach(copy => {
          const words = copy.querySelectorAll<HTMLElement>(".wr-word");
          if (!words.length) return;
          gsap.fromTo(
            words,
            { opacity: 0.18 },
            {
              opacity: 1,
              ease: "none",
              stagger: 0.04,
              scrollTrigger: {
                trigger: copy,
                start: "top 85%",
                end: "bottom 45%",
                scrub: 0.25,
              },
            },
          );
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
      id="info"
      ref={root}
      className="home-section info-section"
      aria-labelledby="info-heading"
    >
      <h2 id="info-heading" className="sr-only">
        {INFO.label}
      </h2>

      <div className="info-container">
        <div className="info-bio-wrap">
          <WordReveal as="p" text={INFO.bio} className="info-bio-display" />
        </div>

        <div className="info-year-band">
          <div className="info-year-numeral">
            <span className="sr-only">{INFO.year}</span>
            <span className="info-year-base" aria-hidden="true">
              {INFO.year}
            </span>
            <span className="info-year-fill-clip" aria-hidden="true">
              <span className="info-year-fill-inner">{INFO.year}</span>
            </span>
          </div>
          <p className="info-year-label">{INFO.yearLabel}</p>
        </div>
      </div>

      <div className="info-chapters-stage">
        <div className="info-chapters-grid">
          {INFO.chapters.map(chapter => (
            <article className="info-chapter" key={chapter.id}>
              <div className="info-chapter-media">
                <div className="info-chapter-frame">
                  <Image
                    src={chapter.image}
                    alt={`${chapter.label}: ${chapter.title}`}
                    fill
                    quality={90}
                    sizes="(max-width: 719px) 92vw, 46vw"
                  />
                </div>
              </div>
              <div className="info-chapter-copy">
                <p className="info-chapter-label">{chapter.label}</p>
                <h3 className="info-chapter-title">{chapter.title}</h3>
                <WordReveal
                  as="p"
                  text={chapter.body}
                  className="t-body info-chapter-body"
                  manual
                />
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
