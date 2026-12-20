"use client";

/*
 * Contact section on Ash Form (#18) charcoal with scrubbed parallax depth,
 * variable-width display settle, falling glyph pit, and embedded SiteFooter.
 * Rendered by app/page.tsx.
 * Vault techniques: I01 curved seam, I03 Parallax layers, and F04 Parallax footer.
 */
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CONTACT, SITE } from "@/lib/content";
import { SectionReveal } from "@/components/ui/section-reveal";
import { GradientMesh } from "@/components/ui/gradient-mesh";
import { SiteFooter } from "@/components/chrome/footer";
import { GlyphPit } from "./glyph-pit";
import "./contact.css";

/** Renders the Contact section, falling glyph pit, and rich Ash Form footer. */
export function Contact() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    if (!el) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const widthWord = el.querySelector<HTMLElement>(".contact-width");
      const head = el.querySelector<HTMLElement>(".contact-parallax-head");
      const actions = el.querySelector<HTMLElement>(".contact-parallax-actions");
      const pit = el.querySelector<HTMLElement>(".contact-parallax-pit");
      const mobile = innerWidth < 720;

      // Skip per-frame variable-font reflow on phones to keep scrolling at 60 fps.
      if (widthWord && !mobile) {
        gsap
          .timeline({ scrollTrigger: { trigger: widthWord, start: "top 82%", once: true } })
          .fromTo(widthWord, { "--contact-wdth": 75 }, { "--contact-wdth": 125, duration: 0.85, ease: "expo.out" })
          .to(widthWord, { "--contact-wdth": 100, duration: 0.65, ease: "expo.out" });
      }

      // Two-speed parallax between heading, action cluster, and glyph pit.
      if (head) {
        gsap.fromTo(
          head,
          { y: mobile ? 18 : 32 },
          {
            y: mobile ? -8 : -16,
            ease: "none",
            scrollTrigger: { trigger: el, start: "top bottom", end: "center top", scrub: 0.8 },
          },
        );
      }

      if (actions) {
        gsap.fromTo(
          actions,
          { y: mobile ? 14 : 24, opacity: 0.35 },
          {
            y: mobile ? -4 : -6,
            opacity: 1,
            ease: "none",
            scrollTrigger: { trigger: actions, start: "top 92%", end: "top 55%", scrub: 0.75 },
          },
        );
      }

      if (pit) {
        gsap.fromTo(
          pit,
          { y: mobile ? 18 : 36 },
          {
            y: 0,
            ease: "none",
            scrollTrigger: { trigger: pit, start: "top 95%", end: "top 50%", scrub: 0.85 },
          },
        );
      }
    }, root);

    return () => media.revert();
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  /** Copy email address to clipboard with a 2 s confirmation reset. */
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(SITE.email);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section ref={root} id="contact" className="home-section contact seam-curve" aria-labelledby="contact-heading">
      <GradientMesh place="contact" />
      <SectionReveal>
        <div className="contact-parallax-head">
          <h2 id="contact-heading" className="t-display-xl section-heading" aria-label={CONTACT.lines.join(" ")}>
            {CONTACT.lines.map((line, i) => (
              <span className="section-line" aria-hidden="true" key={line} style={{ "--line-index": i } as React.CSSProperties}>
                <span className={i === CONTACT.lines.length - 1 ? "contact-width" : undefined}>{line}</span>
              </span>
            ))}
          </h2>
        </div>
        <p className="t-body section-body">{CONTACT.body}</p>
        <div className="contact-parallax-actions">
          <div className="contact-actions">
            <button
              className="contact-pill email-copy t-small"
              data-cursor="Open"
              type="button"
              aria-label={copied ? CONTACT.copied : CONTACT.copy}
              onClick={copy}
            >
              <span aria-live="polite">{copied ? CONTACT.copied : SITE.email}</span>
            </button>
            <a className="contact-mailto t-small" href={`mailto:${SITE.email}`}>
              {CONTACT.mail}
            </a>
          </div>
          <div className="contact-socials t-small">
            {SITE.links.filter(link => link.href).map(link => (
              <a key={link.label} href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
              </a>
            ))}
          </div>
          <p className="t-body section-body">{CONTACT.availability}</p>
        </div>
      </SectionReveal>
      <div className="contact-parallax-pit">
        <GlyphPit />
      </div>
      <SiteFooter />
    </section>
  );
}
