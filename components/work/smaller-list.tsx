"use client";

/**
 * Smaller-projects index for /work. Rows reveal slowly as they enter: each rises 16 px and fades
 * in across a 160 px scroll window, scrubbed, with a 60 ms stagger of scrub lag per row.
 * Rendered by app/work/page.tsx. Data comes from OTHER in lib/content.ts. Hidden state is armed
 * only from this client effect so a failed hydration never leaves rows invisible.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { OTHER } from "@/lib/content";

export function SmallerList() {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const rows = Array.from(list.current!.querySelectorAll<HTMLElement>(".smaller-row"));
      rows.forEach((row, i) => {
        gsap.fromTo(row, { opacity: 0, y: 16 }, {
          opacity: 1, y: 0, ease: "none",
          scrollTrigger: { trigger: row, start: "top 92%", end: "+=160", scrub: 0.4 + i * 0.06 },
        });
      });
    }, list);
    return () => media.revert();
  }, []);
  return <div className="index-list" ref={list}>{OTHER.items.map(item => <div className="index-row smaller-row" key={item.name}><h3 className="t-title">{item.name}</h3><p className="t-body section-body">{item.line}</p></div>)}</div>;
}
