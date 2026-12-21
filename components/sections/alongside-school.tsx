"use client";

/*
 * AlongsideSchool section: four full-width editorial magazine scenes linking to
 * each project, with alternating layouts, varied image proportions (16:9, wide
 * factory, tall phone peak for Handled AI, overlapping layered studio shot),
 * compositor-only inset-to-full image reveals, two-speed parallax, and WordReveal.
 * Rendered by app/page.tsx.
 */
import { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SIDE } from "@/lib/content";
import { WordReveal, runOnWarm } from "@/components/ui/word-reveal";
import "./alongside-school.css";

const IMAGE_SIZES: Record<string, string> = {
  puzzled: "(max-width: 719px) 92vw, 56vw",
  totaltex: "(max-width: 719px) 92vw, 62vw",
  handled: "(max-width: 719px) 72vw, 28vw",
  studio: "(max-width: 719px) 92vw, 54vw",
};

/** Renders the four Alongside school projects as staggered editorial scenes. */
export function AlongsideSchool() {
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;

    let media: gsap.MatchMedia | undefined;
    const cancel = runOnWarm(() => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const scenes = Array.from(el.querySelectorAll<HTMLElement>(".aside-scene"));
        const mobile = innerWidth < 720;

        scenes.forEach(scene => {
          const copy = scene.querySelector<HTMLElement>(".aside-copy");
          const frame = scene.querySelector<HTMLElement>(".aside-media-frame");
          const photo = scene.querySelector<HTMLElement>(".aside-media-photo");
          const backing = scene.querySelector<HTMLElement>(".aside-layer-back");

          // Image opens from a rounded inset to full scale as it enters.
          if (frame) {
            gsap.fromTo(
              frame,
              { scale: mobile ? 0.92 : 0.88, y: mobile ? 14 : 26 },
              {
                scale: 1,
                y: mobile ? -6 : -14,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top 92%",
                  end: "top 38%",
                  scrub: 0.45,
                },
              },
            );
          }

          // Subtle inner counter-scale keeps the reveal tactile without repainting.
          if (photo) {
            gsap.fromTo(
              photo,
              { scale: 1.09 },
              {
                scale: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top 92%",
                  end: "bottom 30%",
                  scrub: 0.55,
                },
              },
            );
          }

          // Copy travels at a slightly slower vertical pace than the media.
          if (copy) {
            gsap.fromTo(
              copy,
              { y: mobile ? 16 : 36 },
              {
                y: mobile ? -6 : -22,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top 94%",
                  end: "bottom 25%",
                  scrub: 0.5,
                },
              },
            );
          }

          // Offset backing plate on the studio scene drifts independently for depth.
          if (backing) {
            gsap.fromTo(
              backing,
              { y: mobile ? 12 : 28, x: mobile ? -6 : -12 },
              {
                y: mobile ? -8 : -20,
                x: 0,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top 94%",
                  end: "bottom 25%",
                  scrub: 0.6,
                },
              },
            );
          }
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
      ref={root}
      id="alongside"
      className="home-section alongside-section"
      aria-labelledby="side-heading"
    >
      <h2 id="side-heading" className="sr-only">
        {SIDE.label}
      </h2>
      <div className="aside-stack">
        {SIDE.items.map(item => (
          <Link
            key={item.id}
            href={item.href}
            className={`aside-scene aside-scene--${item.id}`}
          >
            <div className="aside-copy">
              <h3 className="aside-name">{item.name}</h3>
              <p className="aside-role">{item.role}</p>
              <WordReveal as="p" text={item.line} className="t-body aside-line" />
            </div>

            <div className="aside-media">
              {item.id === "studio" && (
                <span className="aside-layer-back" aria-hidden="true" />
              )}
              <div className="aside-media-frame">
                <div className="aside-media-photo">
                  <Image
                    src={item.image}
                    alt={`${item.name}: ${item.role}`}
                    fill
                    quality={90}
                    sizes={IMAGE_SIZES[item.id] ?? "(max-width: 719px) 92vw, 56vw"}
                  />
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
