"use client";

/*
 * Info section: sticky profile column with scrubbed graduation year parallax,
 * timeline progress line, gentle section clip-path morph, and chapter depth reveals.
 * Rendered by app/page.tsx.
 * Vault techniques: I03 Parallax, I01 gentle container morph, and scrubbed rule draw.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { INFO } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./info.css";

/** Renders the Info bio and timeline chapters with scrubbed depth and sticky framing. */
export function Info() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    // Hidden states are armed inside the client effect so failed hydration leaves copy visible.
    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const chars = Array.from(el.querySelectorAll<HTMLElement>(".info-char"));
      const rules = Array.from(el.querySelectorAll<HTMLElement>(".info-rule"));
      const chapters = Array.from(el.querySelectorAll<HTMLElement>(".info-chapter"));
      const mobile = innerWidth < 720;

      // Compositor-only transform settle avoids per-frame clip-path repaints on phone.
      gsap.fromTo(
        el,
        { y: mobile ? 14 : 24, scale: mobile ? 0.99 : 0.985 },
        {
          y: 0,
          scale: 1,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top 95%", end: "top 50%", scrub: 0.75 },
        },
      );

      // Staggered vertical parallax on the oversized graduation year digits.
      gsap.fromTo(
        el.querySelectorAll(".info-year-digit"),
        { yPercent: mobile ? 12 : 22 },
        {
          yPercent: mobile ? -4 : -8,
          stagger: 0.05,
          ease: "none",
          scrollTrigger: { trigger: el, start: "top bottom", end: "center center", scrub: 0.75 },
        },
      );

      // Timeline spine fills in sync with scroll through the chapters.
      gsap.fromTo(
        el.querySelector(".info-timeline-progress"),
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: "none",
          scrollTrigger: { trigger: el.querySelector(".info-lists"), start: "top 72%", end: "bottom 58%", scrub: 0.65 },
        },
      );

      // Each chapter settles upward with subtle opacity lift.
      chapters.forEach(chapter => {
        gsap.fromTo(
          chapter,
          { y: mobile ? 16 : 28, opacity: 0.25 },
          {
            y: 0,
            opacity: 1,
            ease: "none",
            scrollTrigger: { trigger: chapter, start: "top 92%", end: "top 62%", scrub: 0.8 },
          },
        );
      });

      gsap.set(chars, { yPercent: 105 });
      gsap.set(rules, { scaleX: 0 });
      const observer = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            if (!entry.isIntersecting) return;
            observer.unobserve(entry.target);
            if (entry.target.classList.contains("info-title")) {
              gsap.to(chars, { yPercent: 0, duration: 0.7, ease: "power3.out", stagger: 0.03, overwrite: "auto" });
            } else {
              gsap.to(entry.target.querySelector(".info-rule"), {
                scaleX: 1,
                duration: 0.7,
                ease: "power3.out",
                overwrite: "auto",
              });
            }
          });
        },
        { rootMargin: "0px 0px -10% 0px" },
      );

      const title = el.querySelector(".info-title");
      if (title) observer.observe(title);
      el.querySelectorAll(".info-row").forEach(row => observer.observe(row));

      return () => {
        observer.disconnect();
        gsap.killTweensOf([...chars, ...rules]);
        gsap.set([...chars, ...rules], { clearProps: "transform" });
      };
    });

    return () => media.revert();
  }, []);

  return (
    <section id="info" ref={root} className="home-section info-section" aria-labelledby="info-heading">
      <SectionReveal>
        <h2 id="info-heading" className="sr-only info-title">
          {INFO.label}
        </h2>
        <div className="editorial-grid info-grid">
          <div className="info-profile">
            <div className="info-year" aria-label={INFO.year}>
              <span aria-hidden="true">
                {Array.from(INFO.year).map((digit, i) => (
                  <span className="info-year-digit" key={i}>
                    {digit}
                  </span>
                ))}
              </span>
            </div>
            <p className="t-label info-year-label">{INFO.yearLabel}</p>
            <p className="t-body section-body info-bio">{INFO.bio}</p>
          </div>
          <div className="info-lists">
            <span className="info-timeline" aria-hidden="true">
              <span className="info-timeline-progress" />
            </span>
            {INFO.lists.map((list, i) => (
              <div className="info-chapter" key={list.label}>
                <span className="info-node" aria-hidden="true" />
                <h3 className="t-label">
                  <span className="info-index" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {list.label}
                </h3>
                <ul>
                  {list.items.map(item => (
                    <li className="t-small info-row" key={item}>
                      <span className="info-rule" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </SectionReveal>
    </section>
  );
}
