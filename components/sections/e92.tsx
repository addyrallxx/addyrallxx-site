// E92 photo, parallax and build details for the home page.
"use client";

import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CAR } from "@/lib/content";
import { onWarm } from "@/lib/warm";
import "./e92.css";

/** Renders the E92 section and sets up its motion during the opening. */
export function E92() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const section = root.current!;
    const media = gsap.matchMedia();
    let disposed = false;
    const unregister = onWarm(() => {
      if (disposed) return;
      gsap.registerPlugin(ScrollTrigger);
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const photo = section.querySelector<HTMLElement>(".car-slide-inner")!;
        gsap.fromTo(photo, { scale: 1.08, yPercent: 4 }, { scale: 1, yPercent: -4, ease: "none", scrollTrigger: {
          trigger: section.querySelector(".car-photo"), start: "top bottom", end: "bottom top", scrub: .7,
          // The hidden tour moves faster than the live scrub can settle.
          onUpdate: self => {
            if (document.documentElement.dataset.intro === "running") self.getTween()?.progress(1);
          },
          onToggle: self => { photo.style.willChange = self.isActive ? "transform" : ""; },
        } });
        gsap.fromTo(section.querySelector(".e92-stripe"), { scaleX: 0 }, { scaleX: 1, duration: .4, ease: "power3.out", scrollTrigger: { trigger: section, start: "top 70%", once: true } });
      });
      return section.querySelector<HTMLImageElement>(".car-picture img")?.decode();
    });
    return () => {
      disposed = true;
      unregister();
      media.revert();
    };
  }, []);

  return (
    <section id="e92" ref={root} className="e92" aria-labelledby="e92-heading">
      <div className="e92-stage">
        <span className="e92-part t-display-xl" aria-hidden="true">
          N54
        </span>
        <div className="e92-track">
          <div className="car-photo">
            <div className="car-slide car-slide-profile"><div className="car-slide-inner">
              <picture className="car-picture">
                {/* The same pixels, without the sides a portrait phone never shows. */}
                <source media="(max-width: 719px) and (orientation: portrait)" srcSet="/e92/hero-v2-phone.webp" type="image/webp" />
                <source srcSet="/e92/hero-v2.webp" type="image/webp" />
                <img src="/e92/hero-v2.webp" width={2880} height={1620} alt={CAR.title} decoding="async" loading="eager" />
              </picture>
            </div></div>
            <span className="m-stripe e92-stripe" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <div className="car-caption">
              <h2 id="e92-heading" className="t-display-l" aria-label={CAR.lines.join(" ")}>
                {CAR.lines.map(line => (
                  <span key={line}>
                    {line}{" "}
                  </span>
                ))}
              </h2>
            </div>
          </div>
          <div className="car-details editorial-grid">
            <div className="car-intro">
              <h3 className="t-title">{CAR.title}</h3>
              <p className="t-body car-lead">{CAR.lead}</p>
              <p className="t-display-m car-signoff">
                <span className="sr-only">{CAR.signOff}</span>
                {CAR.signOff.split(/(\s+)/).map((word, i) =>
                  word.trim() ? (
                    <span className="work-word-mask" key={i} aria-hidden="true">
                      <span className="car-signoff-word">{word}</span>
                    </span>
                  ) : (
                    word
                  )
                )}
              </p>
            </div>
            <dl className="car-specs t-small">
              {CAR.specs.map(spec => (
                <div key={spec.label}>
                  <span className="car-spec-line" aria-hidden="true" />
                  <dt>{spec.label}</dt>
                  <dd>{spec.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
