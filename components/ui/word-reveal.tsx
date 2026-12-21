"use client";

/*
 * Scroll-scrubbed word-by-word opacity reveal.
 * Splits text into word spans once, keeps a single unsplit screen-reader copy,
 * and scrubs word opacity from 18 percent to full ink as the block crosses
 * 85 to 45 percent of the viewport.
 * Called by: alongside-school.tsx, info.tsx, taste.tsx, method.tsx.
 */
import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { onWarm } from "@/lib/warm";
import "./word-reveal.css";

type WordRevealTag = "p" | "div" | "span" | "blockquote" | "h2" | "h3";

export type WordRevealProps = {
  as?: WordRevealTag;
  text: string;
  className?: string;
  /** When true, parent timeline drives .wr-word spans (e.g. desktop pinned chapters). */
  manual?: boolean;
};

/** Section setup runs behind the opening loader. Kept as a name because every story section imports it. */
export const runOnWarm = onWarm;

/** Renders text split into word spans that brighten in reading order on scroll. */
export function WordReveal({ as = "p", text, className, manual = false }: WordRevealProps) {
  const ref = useRef<HTMLElement>(null);
  const words = useMemo(() => text.trim().split(/\s+/).filter(Boolean), [text]);
  const Tag = as;

  useEffect(() => {
    const el = ref.current;
    if (!el || manual) return;

    let media: gsap.MatchMedia | undefined;
    const cancel = runOnWarm(() => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const spans = el.querySelectorAll<HTMLElement>(".wr-word");
        if (!spans.length) return;

        // One ScrollTrigger + one staggered tween per block; compositor-only opacity.
        gsap.fromTo(
          spans,
          { opacity: 0.18 },
          {
            opacity: 1,
            ease: "none",
            stagger: 0.04,
            scrollTrigger: {
              trigger: el,
              start: "top 85%",
              end: "bottom 45%",
              scrub: 0.25,
            },
          },
        );
      });
    });

    return () => {
      cancel();
      media?.revert();
    };
  }, [manual, words]);

  return (
    <Tag
      ref={ref as never}
      className={className ? `wr-block ${className}` : "wr-block"}
      data-custom-reveal
    >
      <span className="sr-only">{text}</span>
      <span className="wr-visual" aria-hidden="true">
        {words.map((word, index) => (
          <span key={index} className="wr-word">
            {word}
            {index < words.length - 1 ? " " : ""}
          </span>
        ))}
      </span>
    </Tag>
  );
}
