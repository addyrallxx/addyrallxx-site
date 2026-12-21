import type { Metadata } from "next";
import { OTHER, WORK_LABEL, WORK } from "@/lib/content";
import { WorkCarousel } from "@/components/work/work-carousel";
import { SmallerList } from "@/components/work/smaller-list";
import { SectionReveal } from "@/components/ui/section-reveal";
import "./work-phone.css";

export const metadata: Metadata = { title: WORK_LABEL, description: WORK.map(project => project.line).join(" ") };

// /work reuses the home carousel (same live media, one linked heading per project), then the smaller-project index.
export default function WorkPage() {
  return <main id="main" className="work-page">
    <section className="home-section page-hero"><SectionReveal><h1 className="t-display-l section-heading" aria-label={WORK_LABEL}><span className="section-line"><span>{WORK_LABEL}</span></span></h1></SectionReveal></section>
    <WorkCarousel />
    <section className="home-section" aria-labelledby="smaller-heading"><SectionReveal>
      <h2 id="smaller-heading" className="t-display-m section-heading">{OTHER.left} {OTHER.right}</h2>
    </SectionReveal><SmallerList /></section>
  </main>;
}
