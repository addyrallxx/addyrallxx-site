"use client";

/*
 * AlongsideSchool section: four tight-rhythm editorial magazine scenes linking
 * to each project, with overlapping scroll motion, <= 12vh inter-scene gap,
 * no hairline dividers, vertically centred text, and Handled AI as the 84vh
 * phone peak overlapping its huge full-ink name with explanation beside it.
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
  totaltex: "(max-width: 719px) 92vw, 58vw",
  handled: "(max-width: 719px) 74vw, 30vw",
  studio: "(max-width: 719px) 92vw, 56vw",
};

/** Renders the four Alongside school projects as overlapping editorial scenes. */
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
        const mobile = window.innerWidth < 720;

        scenes.forEach(scene => {
          const copy = scene.querySelector<HTMLElement>(".aside-copy");
          const frame = scene.querySelector<HTMLElement>(".aside-media-frame");
          const photo = scene.querySelector<HTMLElement>(".aside-media-photo");
          const peakName = scene.querySelector<HTMLElement>(".aside-name--peak");

          // Symmetric entrance/exit motion so next scene enters while previous is still leaving.
          if (frame) {
            gsap.fromTo(
              frame,
              { scale: mobile ? 0.94 : 0.91, y: mobile ? 14 : 24 },
              {
                scale: 1,
                y: mobile ? -14 : -24,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.4,
                },
              },
            );
          }

          // Subtle inner counter-scale keeps the image tactile without repainting.
          if (photo) {
            gsap.fromTo(
              photo,
              { scale: 1.08 },
              {
                scale: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top 95%",
                  end: "bottom 20%",
                  scrub: 0.45,
                },
              },
            );
          }

          // Copy travels symmetrically around 0 at viewport centre so it stays vertically aligned.
          if (copy) {
            gsap.fromTo(
              copy,
              { y: mobile ? 10 : 18 },
              {
                y: mobile ? -10 : -18,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.4,
                },
              },
            );
          }

          // Handled AI background name drifts slower than the phone in front of it.
          if (peakName && !mobile) {
            gsap.fromTo(
              peakName,
              { y: -18 },
              {
                y: 32,
                ease: "none",
                scrollTrigger: {
                  trigger: scene,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.4,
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
        {SIDE.items.map(item => {
          const isHandled = item.id === "handled";
          return (
            <Link
              key={item.id}
              href={item.href}
              data-scene={item.id}
              className={`aside-scene alongside-scene aside-scene--${item.id}`}
            >
              {isHandled && (
                <h3 className="aside-name alongside-name aside-name--peak">
                  {item.name}
                </h3>
              )}

              <div className="aside-copy alongside-copy">
                {!isHandled && (
                  <h3 className="aside-name alongside-name">{item.name}</h3>
                )}
                <p className="aside-role">{item.role}</p>
                <WordReveal as="p" text={item.line} className="aside-line" />
              </div>

              <div className="aside-media alongside-media">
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
          );
        })}
      </div>
    </section>
  );
}
