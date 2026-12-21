/**
 * Cross-fading screenshot deck for slides-kind Work projects (TotalTex Ops).
 * Resets back to slide 1 whenever the slide leaves active view so every entry starts from the beginning.
 * Rendered by components/work/work-carousel.tsx.
 */
import { useEffect, useState } from "react";
import Image from "next/image";

/** Cycles through screenshots while active and resets to index 0 when inactive. */
export default function SlideDeck({ slides, label, active, reduced }: { slides: string[]; label: string; active: boolean; reduced: boolean }) {
  const [idx, setIdx] = useState(0);
  const count = slides.length;

  useEffect(() => {
    // Leaving resets through the cleanup below, and currentIdx already reads 0 while inactive.
    if (!active || reduced || count <= 1) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIdx(prev => (prev + 1) % count);
    }, 3200);
    return () => {
      window.clearInterval(timer);
      setIdx(0);
    };
  }, [active, reduced, count]);

  const currentIdx = active && !reduced ? idx : 0;

  return (
    <div className="wc-slideshow" data-active={active && !reduced ? "true" : "false"}>
      {slides.map((src, i) => {
        const isCurrent = i === currentIdx;
        return (
          <Image
            key={src}
            className="wc-slide-img"
            data-current={isCurrent ? "true" : "false"}
            src={src}
            alt={isCurrent ? label : ""}
            fill
            quality={90}
            sizes="(max-width: 767px) 100vw, 920px"
            loading="eager"
          />
        );
      })}
    </div>
  );
}
