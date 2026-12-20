"use client";

/*
 * Site footer in Ash Form (#18) charcoal, mist, and copper.
 * Rendered by components/sections/contact.tsx on "/" and by
 * components/page-transition.tsx on subpages so every route shares one footer.
 * Vault techniques: F04 Parallax footer entrance, F01 frosted panels for
 * Credits / Privacy / Terms, and B05 quiet arrow shift on links.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { TransitionLink as Link } from "@/components/page-transition";
import { CHROME, FOOTER, NAV, SITE } from "@/lib/content";
import { Clocks } from "./clocks";
import { FOOTER_DRAFT } from "./footer-strings";
import "./footer.css";

/** Rich, quiet site footer with F04 parallax reveal, live clocks, credits, privacy and terms. */
export function SiteFooter({ standalone = false }: { standalone?: boolean }) {
  const root = useRef<HTMLElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const el = root.current;
    const content = inner.current;
    const wordmark = mark.current;
    if (!el || !content || !wordmark) return;

    // While any of the footer is on screen, fade the fixed clocks and availability pill (see footer.css).
    const seen = new IntersectionObserver(([entry]) => { document.documentElement.dataset.footerView = String(entry.isIntersecting); });
    seen.observe(el);

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      // F04 parallax reveal: footer columns rise gently as the page reaches its end.
      const tl = gsap.timeline({
        defaults: { ease: "none" },
        scrollTrigger: {
          trigger: el,
          start: "top 95%",
          end: "top 45%",
          scrub: 0.85,
          invalidateOnRefresh: true,
        },
      });
      tl.fromTo(content, { y: 36, opacity: 0.35 }, { y: 0, opacity: 1, duration: 1 }, 0)
        .fromTo(wordmark, { yPercent: 28 }, { yPercent: 0, duration: 1 }, 0);

      // Focus safety (F04 rule): tabbing into any footer control snaps it fully settled.
      const onFocusIn = () => {
        if (tl.progress() < 0.99) {
          gsap.to(content, { y: 0, opacity: 1, duration: 0.25, ease: "power3.out", overwrite: "auto" });
          gsap.to(wordmark, { yPercent: 0, duration: 0.25, ease: "power3.out", overwrite: "auto" });
        }
      };
      el.addEventListener("focusin", onFocusIn);
      return () => {
        el.removeEventListener("focusin", onFocusIn);
      };
    });

    return () => {
      seen.disconnect();
      delete document.documentElement.dataset.footerView;
      media.revert();
    };
  }, []);

  /** Scroll back to top smoothly through Lenis when available, else native scrollTo. */
  const scrollToTop = () => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (window.__lenis) {
      window.__lenis.scrollTo(0, { immediate: reduced });
    } else {
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    }
  };

  return (
    <footer
      ref={root}
      className={`rich-footer t-small${standalone ? " rich-footer--standalone" : ""}`}
      aria-label={SITE.name}
    >
      <div className="rich-footer-inner" ref={inner}>
        <div className="rich-footer-grid">
          <div className="rich-footer-col rich-footer-col--nav">
            <h3 className="rich-footer-heading">{FOOTER_DRAFT.navHeading}</h3>
            <ul className="rich-footer-list">
              {NAV.map(link => (
                <li key={link.href}>
                  <Link href={link.href} className="rich-footer-link">
                    <span>{link.label}</span>
                    <span className="rich-footer-arrow" aria-hidden="true">-&gt;</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="rich-footer-col rich-footer-col--connect">
            <h3 className="rich-footer-heading">{FOOTER_DRAFT.connectHeading}</h3>
            <ul className="rich-footer-list">
              <li>
                <a href={`mailto:${SITE.email}`} className="rich-footer-link">
                  <span>{SITE.email}</span>
                  <span className="rich-footer-arrow" aria-hidden="true">-&gt;</span>
                </a>
              </li>
              {SITE.links.filter(link => link.href).map(link => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rich-footer-link"
                  >
                    <span>{link.label}</span>
                    <span className="rich-footer-arrow" aria-hidden="true">-&gt;</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="rich-footer-col rich-footer-col--time">
            <h3 className="rich-footer-heading">{FOOTER_DRAFT.timeHeading}</h3>
            <div className="rich-footer-time-box">
              <Clocks />
              <p className="rich-footer-availability">
                <span className="live-dot" data-day="true" aria-hidden="true" />
                <span>{CHROME.availability}</span>
              </p>
            </div>
          </div>
        </div>

        <div className="rich-footer-notes">
          <details className="rich-footer-panel">
            <summary>
              <span>{FOOTER_DRAFT.creditsTrigger}</span>
              <span className="rich-footer-caret" aria-hidden="true" />
            </summary>
            <div className="rich-footer-panel-body">
              <p>{FOOTER_DRAFT.creditsIntro}</p>
              <ul className="rich-footer-credits">
                {FOOTER_DRAFT.credits.map(credit => (
                  <li className="rich-footer-credit" key={credit.asset}>
                    <span className="rich-footer-credit-title">{credit.asset}</span>
                    <span className="rich-footer-credit-meta">
                      <span>{credit.author}</span>
                      {credit.licenceUrl ? (
                        <a href={credit.licenceUrl} target="_blank" rel="noopener noreferrer">
                          {credit.licence}
                        </a>
                      ) : (
                        <span>{credit.licence}</span>
                      )}
                      {credit.sourceUrl && (
                        <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">
                          Source
                        </a>
                      )}
                    </span>
                    <span className="rich-footer-credit-note">{credit.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </details>

          <div className="rich-footer-legal-row">
            <details className="rich-footer-panel">
              <summary>
                <span>{FOOTER_DRAFT.privacyTrigger}</span>
                <span className="rich-footer-caret" aria-hidden="true" />
              </summary>
              <div className="rich-footer-panel-body">
                <p>{FOOTER_DRAFT.privacyBody}</p>
              </div>
            </details>

            <details className="rich-footer-panel">
              <summary>
                <span>{FOOTER_DRAFT.termsTrigger}</span>
                <span className="rich-footer-caret" aria-hidden="true" />
              </summary>
              <div className="rich-footer-panel-body">
                <p>{FOOTER_DRAFT.termsBody}</p>
              </div>
            </details>
          </div>
        </div>

        <div className="rich-footer-mark-wrap" aria-hidden="true">
          <span className="rich-footer-mark" ref={mark}>
            {SITE.name}
          </span>
        </div>

        <div className="rich-footer-bottom">
          <span>{FOOTER.copyright}</span>
          <span>{FOOTER.made}</span>
          <button type="button" className="rich-footer-top-btn t-small" onClick={scrollToTop}>
            {FOOTER.top}
          </button>
        </div>
      </div>
    </footer>
  );
}
