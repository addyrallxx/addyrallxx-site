"use client";

// The server-rendered skill sphere and panel, with motion attached near the viewport.
import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SKILLS } from "@/lib/content";
import { skillColors } from "@/lib/skill-colors";
import { SectionReveal } from "@/components/ui/section-reveal";
import { whenNearby } from "@/components/ui/when-nearby";
import "./tools.css";

const items = SKILLS.groups.flatMap((group, groupIndex) => group.items.filter(item => item.slug && skillColors[item.slug]).map(item => ({ ...item, group: groupIndex, disc: needsDisc(item.slug!) })));
// Full brand colour always. A charcoal backing disc is added only when the mark would
// vanish on the light mist ground (contrast under 2:1 against the ground's luminance of about .72).
function needsDisc(slug: string) {
  const hex = skillColors[slug];
  const channels = [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16) / 255).map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
  const luminance = channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  return (.72 + .05) / (luminance + .05) < 2;
}
const positions = new Float64Array(items.length * 3);
for (let i = 0; i < items.length; i++) {
  const y = 1 - 2 * (i + .5) / items.length, r = Math.sqrt(1 - y * y), theta = i * Math.PI * (3 - Math.sqrt(5));
  positions[i * 3] = r * Math.cos(theta); positions[i * 3 + 1] = y; positions[i * 3 + 2] = r * Math.sin(theta);
}
const tilt = 18 * Math.PI / 180;
function projection(i: number, rx: number, ry: number) {
  const x = positions[i * 3], y = positions[i * 3 + 1] * Math.cos(rx) - positions[i * 3 + 2] * Math.sin(rx);
  const z = positions[i * 3 + 1] * Math.sin(rx) + positions[i * 3 + 2] * Math.cos(rx);
  return { x: x * Math.cos(ry) + z * Math.sin(ry), y, z: -x * Math.sin(ry) + z * Math.cos(ry) };
}

export function Tools() {
  const sphere = useRef<HTMLDivElement>(null);
  const sphereCard = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = list.current!;
    return whenNearby(panel, () => {
      gsap.registerPlugin(ScrollTrigger);
      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        let lastWidth = 100, visible = false;
        const widthTo = gsap.quickTo(panel, "--row-wdth", { duration: .4, ease: "power2.out", onComplete: () => { if (lastWidth === 100) delete panel.dataset.breathing; } });
        const settle = gsap.delayedCall(.12, () => { lastWidth = 100; widthTo(100); }).pause();
        ScrollTrigger.create({ trigger: panel, start: "top bottom", end: "bottom top", onUpdate: self => {
          if (!visible || document.hidden) return;
          const width = 100 + Math.min(Math.abs(self.getVelocity()) * .02, 18);
          settle.restart(true);
          if (Math.abs(width - lastWidth) < .2) return;
          panel.dataset.breathing = "true"; lastWidth = width; widthTo(width);
        }, onLeave: () => { lastWidth = 100; widthTo(100); }, onLeaveBack: () => { lastWidth = 100; widthTo(100); } });
        panel.querySelectorAll<HTMLElement>(".skill-group").forEach(group => {
          gsap.fromTo(group.querySelectorAll(".skill-ink"), { y: 14 }, { y: 0, duration: .7, stagger: .04, ease: "expo.out", scrollTrigger: { trigger: group, start: "top 90%", once: true } });
        });
        const sync = () => {
          const paused = !visible || document.hidden;
          panel.dataset.visible = String(visible);
          panel.dataset.paused = String(paused);
          if (paused) { settle.pause(); widthTo.tween.pause(); }
          else if (lastWidth !== 100) settle.restart(true);
        };
        const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
        observer.observe(panel); sync(); document.addEventListener("visibilitychange", sync);
        return () => { settle.kill(); observer.disconnect(); document.removeEventListener("visibilitychange", sync); delete panel.dataset.visible; delete panel.dataset.paused; delete panel.dataset.breathing; };

      }, panel);
      return () => media.revert();
    });
  }, []);
  useEffect(() => {
    return whenNearby(sphere.current!, () => {
      let disposed = false;
      let detach: (() => void) | undefined;
      void import("./tools-motion").then(({ attachSphere }) => {
        if (!disposed) detach = attachSphere(sphere.current!, list.current!, sphereCard.current!, items, positions, tilt, SKILLS.groups.length);
      }).catch(() => {});
      return () => { disposed = true; detach?.(); };
    });
  }, []);
  return <section className="home-section tools" aria-labelledby="tools-heading"><SectionReveal>
    <h2 className="sr-only" id="tools-heading">{SKILLS.label}</h2>
    <div className="tools-grid">
      <div className="sphere-column" ref={sphereCard}><div className="skill-sphere" ref={sphere} data-sphere>
        {items.map((item, i) => { const p = projection(i, tilt, 25 * Math.PI / 180), depth = (p.z + 1) / 2; return <div key={item.name} data-sphere-item data-group={item.group} data-slug={item.slug} data-disc={item.disc} className="sphere-item" role="img" aria-label={item.name} title={item.name} style={{ transform: `translate3d(calc(${p.x.toFixed(4)} * var(--globe-radius)),calc(${p.y.toFixed(4)} * var(--globe-radius)),0) translate(-50%,-50%) scale(${(.65 + .35 * depth).toFixed(4)})`, opacity: Number((.45 + .55 * depth).toFixed(4)) }}>
          <span className="skill-icon" style={{ maskImage: `url(/icons/${item.slug}.svg)`, backgroundColor: `#${skillColors[item.slug!]}` }} />
        </div>; })}
      </div><p className="t-label">{SKILLS.hint}</p></div>
      <div className="skills-list" ref={list}><div className="skills-flow">{SKILLS.groups.map(group => <div key={group.title} className="skill-group"><h3><button type="button" className="t-label" aria-pressed="false">{group.title}</button></h3><ul>{group.items.map(item => <li className="t-small" key={item.name}><span className="skill-ink">{item.name}</span></li>)}</ul></div>)}</div></div>
    </div>
  </SectionReveal></section>;
}
