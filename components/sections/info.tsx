"use client";

/*
 * Info section: full-width display WordReveal bio, right-aligned oversized 2028
 * numeral with slow scroll parallax and rising counter-transform fill overlapping
 * the top edge of the chapter stage, and a sticky desktop chapter stage where
 * at most two images overlap via a compositor-only vertical transform wipe.
 * Rendered by app/page.tsx.
 */
import { useEffect, useRef } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { INFO } from "@/lib/content";
import { WordReveal, runOnWarm } from "@/components/ui/word-reveal";
import "./info.css";

/** Renders the Info opening statement, overlapping 2028 numeral, and chapter stage. */
export function Info() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    let media: gsap.MatchMedia | undefined;
    const cancel = runOnWarm(() => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();

      // Rising fill and slower-than-page vertical parallax on the 2028 numeral.
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const yearBand = el.querySelector<HTMLElement>(".info-year-band");
        const yearMotion = el.querySelector<HTMLElement>(".info-year-motion");
        const fillClip = el.querySelector<HTMLElement>(".info-year-fill-clip");
        const fillInner = el.querySelector<HTMLElement>(".info-year-fill-inner");

        if (yearBand && fillClip && fillInner) {
          gsap
            .timeline({
              defaults: { ease: "none" },
              scrollTrigger: {
                trigger: yearBand,
                start: "top 90%",
                end: "top 32%",
                scrub: 0.3,
              },
            })
            .fromTo(fillClip, { yPercent: 100 }, { yPercent: 0, duration: 1 }, 0)
            .fromTo(fillInner, { yPercent: -100 }, { yPercent: 0, duration: 1 }, 0);
        }

        // Positive y travel as the page scrolls up makes 2028 rise slower than the page.
        if (yearBand && yearMotion) {
          const mobile = window.innerWidth < 720;
          gsap.fromTo(
            yearMotion,
            { y: mobile ? -10 : -24 },
            {
              y: mobile ? 24 : 76,
              ease: "none",
              scrollTrigger: {
                trigger: yearBand,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.35,
              },
            },
          );
        }
      });

      // Desktop: CSS-sticky chapter stage driven by one timeline on pre-reserved track height.
      media.add("(min-width: 720px) and (prefers-reduced-motion: no-preference)", () => {
        const track = el.querySelector<HTMLElement>(".info-chapters-track");
        const clips = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-clip"));
        const slides = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-slide"));
        const inners = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-slide-inner"));
        const copies = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter-copy"));
        if (!track || slides.length === 0 || copies.length === 0) return;

        const wordGroups = copies.map(copy =>
          Array.from(copy.querySelectorAll<HTMLElement>(".wr-word")),
        );

        // Chapter 0 starts visible; later slides stay offscreen and hidden until their wipe.
        clips.forEach((clip, i) => {
          gsap.set(clip, { zIndex: i + 1 });
        });
        slides.forEach((slide, i) => {
          gsap.set(slide, {
            yPercent: i === 0 ? 0 : 100,
            opacity: i === 0 ? 1 : 0,
          });
        });
        inners.forEach((inner, i) => {
          gsap.set(inner, {
            yPercent: i === 0 ? 0 : -100,
          });
        });
        copies.forEach((copy, i) => {
          gsap.set(copy, {
            opacity: i === 0 ? 1 : 0,
            y: i === 0 ? 0 : 20,
          });
          if (wordGroups[i].length) {
            gsap.set(wordGroups[i], { opacity: 0.18 });
          }
        });

        // 4 holds of 0.65 units + 3 wipes of 0.35 units = 3.65 total units (matches 365svh travel).
        const HOLD = 0.65;
        const WIPE = 0.35;
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: track,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.25,
          },
        });

        for (let i = 0; i < slides.length; i++) {
          const holdStart = i * (HOLD + WIPE);
          const words = wordGroups[i];

          // Reveal the active chapter's body words across the first half of its hold.
          if (words.length) {
            tl.to(
              words,
              {
                opacity: 1,
                stagger: (HOLD * 0.42) / words.length,
                duration: 0.08,
                ease: "none",
              },
              holdStart + 0.03,
            );
          }

          if (i < slides.length - 1) {
            const wipeStart = holdStart + HOLD;
            const wipeEnd = wipeStart + WIPE;

            // Show incoming slide right as the wipe starts so at most two slides are ever active.
            tl.set(slides[i + 1], { opacity: 1 }, wipeStart);

            // Outer wrapper wipes upward while inner image counter-translates for a clean reveal.
            tl.to(
              slides[i + 1],
              { yPercent: 0, duration: WIPE, ease: "power1.inOut" },
              wipeStart,
            );
            tl.to(
              inners[i + 1],
              { yPercent: 0, duration: WIPE, ease: "power1.inOut" },
              wipeStart,
            );

            // Outgoing slide drifts 4 percent upward while being covered, then hides immediately.
            tl.to(
              slides[i],
              { yPercent: -4, duration: WIPE, ease: "power1.inOut" },
              wipeStart,
            );
            tl.set(slides[i], { opacity: 0 }, wipeEnd);

            // Copy swaps cleanly inside the wipe window without overlapping text.
            tl.to(
              copies[i],
              { opacity: 0, y: -16, duration: WIPE * 0.36, ease: "power1.in" },
              wipeStart,
            );
            tl.to(
              copies[i + 1],
              { opacity: 1, y: 0, duration: WIPE * 0.48, ease: "power1.out" },
              wipeStart + WIPE * 0.44,
            );
          }
        }

        // Pad timeline to exact end so the final chapter holds for the full 65vh.
        const total = slides.length * HOLD + (slides.length - 1) * WIPE;
        tl.to({}, { duration: 0.001 }, total);
      });

      // Mobile: vertical flow with per-chapter WordReveal scrub.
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
          <div className="info-year-motion">
            <p className="info-year-label">{INFO.yearLabel}</p>
            <div className="info-year-numeral info-year">
              <span className="sr-only">{INFO.year}</span>
              <span className="info-year-base" aria-hidden="true">
                {INFO.year}
              </span>
              <span className="info-year-fill-clip" aria-hidden="true">
                <span className="info-year-fill-inner">{INFO.year}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="info-chapters-track">
        <div className="info-chapters-stage info-stage">
          <div className="info-stage-inner">
            {INFO.chapters.map(chapter => (
              <article className="info-chapter" key={chapter.id}>
                <div className="info-chapter-clip info-stage-media">
                  <div className="info-chapter-slide">
                    <div className="info-chapter-slide-inner">
                      <Image
                        src={chapter.image}
                        alt={`${chapter.label}: ${chapter.title}`}
                        fill
                        quality={90}
                        sizes="(max-width: 719px) 92vw, 58vw"
                      />
                    </div>
                  </div>
                </div>
                <div className="info-chapter-copy">
                  <h3 className="info-chapter-title">{chapter.title}</h3>
                  <WordReveal
                    as="p"
                    text={chapter.body}
                    className="info-chapter-body"
                    manual
                  />
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
