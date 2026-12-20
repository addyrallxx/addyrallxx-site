// Other Things card fan (home section). Rendered on the home page; reads OTHER from lib/content.ts.
"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TransitionLink as Link } from "@/components/page-transition";
import { OTHER } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./other-things.css";

// Three equal cards stacked, spreading over 420px of scroll. --p (0 stacked,
// 1 spread) drives every transform from CSS, so reduced motion and no-JS keep
// the settled spread.
export function OtherThings() {
  const fan = useRef<HTMLDivElement>(null);
  const [front, setFront] = useState(-1);
  // Drive --p from scroll progress when motion is allowed.
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const mobile = innerWidth < 720;
      // Shorter scroll travel on phones while keeping the same slow blended curve.
      gsap.fromTo(
        fan.current,
        { "--p": 0 },
        {
          "--p": 1,
          ease: "power3.out",
          scrollTrigger: { trigger: fan.current, start: "top 82%", end: mobile ? "+=260" : "+=420", scrub: 0.65 },
        },
      );
    });
    return () => media.revert();
  }, []);
  // Phone: first tap brings the card forward, second tap follows the link.
  const tap = (i: number) => (event: MouseEvent) => {
    if (!matchMedia("(max-width: 719px)").matches || front === i) return;
    event.preventDefault(); setFront(i);
  };
  return <section className="home-section other-gallery" aria-labelledby="other-heading">
    <SectionReveal>
      <div className="other-band">
        <h2 id="other-heading" className="t-display-l" aria-label={OTHER.left + " " + OTHER.right}><span aria-hidden="true">{OTHER.left}</span></h2>
        <div className="fan-composition"><div className="card-fan" ref={fan}>
          {OTHER.items.map((item, i) => (
            <div className="fan-card" key={item.name} data-front={front === i} style={{ "--i": i } as CSSProperties}>
              <Link href={item.href} prefetch={false} className="fan-link" data-cursor="View" onClick={tap(i)}>
                <span className="fan-face"><Image src={item.image} alt="" width={item.width} height={item.height} quality={90} sizes="(max-width: 719px) 148px, 232px" /></span>
                <span className="fan-meta">
                  <span className="fan-text"><strong>{item.name}</strong><span>{item.line}</span></span>
                </span>
              </Link>
            </div>
          ))}
        </div></div>
        <span className="t-display-l" aria-hidden="true">{OTHER.right}</span>
      </div>
    </SectionReveal>
  </section>;
}
