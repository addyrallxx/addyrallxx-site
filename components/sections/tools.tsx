"use client";

/*
 * Tools section: interactive 3D skill sphere paired with the grouped skills
 * panel. Both cards run oversized GPU-composited drifting gradients paused
 * offscreen and under reduced motion. ScrollTriggers and sphere motion load
 * inside onWarm() before the opening loader clears.
 * Rendered by app/page.tsx.
 */
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SKILLS } from "@/lib/content";
import { skillColors } from "@/lib/skill-colors";
import { runOnWarm } from "@/components/ui/word-reveal";
import "./tools.css";

const items = SKILLS.groups.flatMap((group, groupIndex) =>
  group.items
    .filter(item => item.slug && skillColors[item.slug])
    .map(item => ({ ...item, group: groupIndex, disc: needsDisc(item.slug!) })),
);

/** Adds a dark backing disc only when an icon's brand colour has low contrast on mist. */
function needsDisc(slug: string) {
  const hex = skillColors[slug];
  const channels = [0, 2, 4]
    .map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255)
    .map(channel =>
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    );
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return (0.72 + 0.05) / (luminance + 0.05) < 2;
}

const positions = new Float64Array(items.length * 3);
for (let i = 0; i < items.length; i++) {
  const y = 1 - (2 * (i + 0.5)) / items.length;
  const r = Math.sqrt(1 - y * y);
  const theta = i * Math.PI * (3 - Math.sqrt(5));
  positions[i * 3] = r * Math.cos(theta);
  positions[i * 3 + 1] = y;
  positions[i * 3 + 2] = r * Math.sin(theta);
}

const tilt = (18 * Math.PI) / 180;

/** Projects one sphere item to initial server-rendered 2D coordinates and depth. */
function projection(i: number, rx: number, ry: number) {
  const x = positions[i * 3];
  const y = positions[i * 3 + 1] * Math.cos(rx) - positions[i * 3 + 2] * Math.sin(rx);
  const z = positions[i * 3 + 1] * Math.sin(rx) + positions[i * 3 + 2] * Math.cos(rx);
  return {
    x: x * Math.cos(ry) + z * Math.sin(ry),
    y,
    z: -x * Math.sin(ry) + z * Math.cos(ry),
  };
}

/** Renders the skill sphere and grouped skills panel with warm-up motion hooks. */
export function Tools() {
  const sphere = useRef<HTMLDivElement>(null);
  const sphereCard = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = list.current;
    const sphereEl = sphere.current;
    const cardEl = sphereCard.current;
    if (!panel || !sphereEl || !cardEl) return;

    let media: gsap.MatchMedia | undefined;
    let disposed = false;
    let detachSphere: (() => void) | undefined;

    // Pause both gradient loops offscreen or when the tab is hidden.
    let panelVisible = false;
    let cardVisible = false;
    const syncVisibility = () => {
      const hidden = document.hidden;
      panel.dataset.visible = String(panelVisible);
      panel.dataset.paused = String(!panelVisible || hidden);
      cardEl.dataset.visible = String(cardVisible);
      cardEl.dataset.paused = String(!cardVisible || hidden);
    };

    const panelObserver = new IntersectionObserver(([entry]) => {
      panelVisible = entry.isIntersecting;
      syncVisibility();
    });
    const cardObserver = new IntersectionObserver(([entry]) => {
      cardVisible = entry.isIntersecting;
      syncVisibility();
    });
    panelObserver.observe(panel);
    cardObserver.observe(cardEl);
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);

    const cancel = runOnWarm(async () => {
      gsap.registerPlugin(ScrollTrigger);
      media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        let lastWidth = 100;
        const widthTo = gsap.quickTo(panel, "--row-wdth", {
          duration: 0.4,
          ease: "power2.out",
          onComplete: () => {
            if (lastWidth === 100) delete panel.dataset.breathing;
          },
        });
        const settle = gsap
          .delayedCall(0.12, () => {
            lastWidth = 100;
            widthTo(100);
          })
          .pause();

        ScrollTrigger.create({
          trigger: panel,
          start: "top bottom",
          end: "bottom top",
          onUpdate: self => {
            if (!panelVisible || document.hidden) return;
            const width = 100 + Math.min(Math.abs(self.getVelocity()) * 0.02, 18);
            settle.restart(true);
            if (Math.abs(width - lastWidth) < 0.2) return;
            panel.dataset.breathing = "true";
            lastWidth = width;
            widthTo(width);
          },
          onLeave: () => {
            lastWidth = 100;
            widthTo(100);
          },
          onLeaveBack: () => {
            lastWidth = 100;
            widthTo(100);
          },
        });

        panel.querySelectorAll<HTMLElement>(".skill-group").forEach(group => {
          gsap.fromTo(
            group.querySelectorAll(".skill-ink"),
            { y: 14 },
            {
              y: 0,
              duration: 0.7,
              stagger: 0.04,
              ease: "expo.out",
              scrollTrigger: { trigger: group, start: "top 90%", once: true },
            },
          );
        });

        return () => {
          settle.kill();
          delete panel.dataset.breathing;
        };
      }, panel);

      try {
        const { attachSphere } = await import("./tools-motion");
        if (!disposed) {
          detachSphere = attachSphere(
            sphereEl,
            panel,
            cardEl,
            items,
            positions,
            tilt,
            SKILLS.groups.length,
          );
        }
      } catch {
        // Sphere remains visible in its static server-rendered projection.
      }
    });

    return () => {
      disposed = true;
      cancel();
      media?.revert();
      detachSphere?.();
      panelObserver.disconnect();
      cardObserver.disconnect();
      document.removeEventListener("visibilitychange", syncVisibility);
      delete panel.dataset.visible;
      delete panel.dataset.paused;
      delete cardEl.dataset.visible;
      delete cardEl.dataset.paused;
    };
  }, []);

  return (
    <section className="home-section tools" aria-labelledby="tools-heading">
      <div className="tools-container">
        <h2 className="sr-only" id="tools-heading">
          {SKILLS.label}
        </h2>
        <div className="tools-grid">
          <div className="sphere-column" ref={sphereCard}>
            <div className="skill-sphere" ref={sphere} data-sphere>
              {items.map((item, i) => {
                const p = projection(i, tilt, (25 * Math.PI) / 180);
                const depth = (p.z + 1) / 2;
                return (
                  <div
                    key={item.name}
                    data-sphere-item
                    data-group={item.group}
                    data-slug={item.slug}
                    data-disc={item.disc}
                    className="sphere-item"
                    role="img"
                    aria-label={item.name}
                    title={item.name}
                    style={{
                      transform: `translate3d(calc(${p.x.toFixed(4)} * var(--globe-radius)),calc(${p.y.toFixed(4)} * var(--globe-radius)),0) translate(-50%,-50%) scale(${(0.65 + 0.35 * depth).toFixed(4)})`,
                      opacity: Number((0.45 + 0.55 * depth).toFixed(4)),
                    }}
                  >
                    <span
                      className="skill-icon"
                      style={{
                        maskImage: `url(/icons/${item.slug}.svg)`,
                        backgroundColor: `#${skillColors[item.slug!]}`,
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <p className="t-label">{SKILLS.hint}</p>
          </div>
          <div className="skills-list" ref={list}>
            <div className="skills-flow">
              {SKILLS.groups.map(group => (
                <div key={group.title} className="skill-group">
                  <h3>
                    <button type="button" className="t-label" aria-pressed="false">
                      {group.title}
                    </button>
                  </h3>
                  <ul>
                    {group.items.map(item => (
                      <li className="t-small" key={item.name}>
                        <span className="skill-ink">{item.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
