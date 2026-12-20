// Cycles Work screenshots after the carousel requests an active or upcoming slide.
import { useEffect, useState } from "react";
import Image from "next/image";

// Cross-fades screenshots with the existing carousel CSS.
export default function SlideDeck({ slides, label, active, reduced }: { slides: string[]; label: string; active: boolean; reduced: boolean }) {
  const [idx, setIdx] = useState(0);
  const count = slides.length;

  useEffect(() => {
    if (!active || reduced || count <= 1) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIdx(prev => (prev + 1) % count);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [active, reduced, count]);

  return (
    <div className="wc-slideshow" data-active={active && !reduced ? "true" : "false"}>
      {slides.map((src, i) => {
        const isCurrent = i === idx;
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

