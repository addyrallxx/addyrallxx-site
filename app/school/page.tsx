// /school: the University of Calgary page. Ash Form charcoal, a drifting blue-hour field, chapters with a copper thread.
// Server-rendered markup; components/school/school-motion.tsx arms every animation from its client effect.
import type { Metadata } from "next";
import Image from "next/image";
import { TransitionLink as Link } from "@/components/page-transition";
import { SCHOOL } from "@/lib/content";
import { CourseTree } from "@/components/school-terminal";
import { SchoolMotion } from "@/components/school/school-motion";
import "@/components/school/school.css";

export const metadata: Metadata = { title: SCHOOL.label, description: SCHOOL.lead };

/** Media per chapter title. Chapters with no media get a plain frosted card. */
function Media({ title }: { title: string }) {
  if (title === "Handled AI") return <div className="sc-media"><video className="sc-media-in" muted loop playsInline preload="none" poster="/work-media/handled-deck.webp" aria-label="Handled AI pitch deck" data-sc-video>
    <source src="/work-media/handled-deck.webm" type="video/webm" /><source src="/work-media/handled-deck.mp4" type="video/mp4" /></video></div>;
  if (title === "Class steward") return <div className="sc-media"><Image className="sc-media-in" src="/other/steward@2x.webp" width={1536} height={864} sizes="(min-width: 900px) 50vw, 100vw" alt="The class steward Discord bot" /></div>;
  return null;
}

export default function School() {
  const count = SCHOOL.sections.length + 1;
  return <main id="main" className="sc-page">
    <SchoolMotion />
    <section className="sc-hero">
      <div className="sc-field" aria-hidden="true"><div className="sc-field-in" /></div>
      <div className="sc-hero-copy">
        <h1 className="sc-display" aria-label={SCHOOL.lines.join(" ")}>{SCHOOL.lines.map(line => <span className="sc-mask" aria-hidden="true" key={line}><span data-sc-rise>{line}</span></span>)}</h1>
        <p className="sc-lead" data-sc-fade>{SCHOOL.lead}</p>
      </div>
      <dl className="sc-facts" data-sc-facts>{SCHOOL.facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>
    </section>
    <div className="sc-chapters">
      <div className="sc-thread" aria-hidden="true"><i /></div>
      {SCHOOL.sections.map((section, i) => <section className="sc-chapter" key={section.title}>
        <div className="sc-left"><h2 className="sc-title"><span className="sc-mask"><span data-sc-title>{section.title}</span></span></h2></div>
        <div className="sc-right"><div className="sc-card" data-sc-card><Media title={section.title} /><p className="sc-body">{section.body}</p></div></div>
      </section>)}
      <section className="sc-chapter" aria-labelledby="courses-heading">
        <div className="sc-left"><h2 id="courses-heading" className="sc-title"><span className="sc-mask"><span data-sc-title>{SCHOOL.coursesLabel}</span></span></h2></div>
        <div className="sc-right"><div className="sc-card sc-card-tree" data-sc-card><CourseTree label={SCHOOL.coursesLabel} groups={SCHOOL.courses} /></div></div>
      </section>
    </div>
    <Link href="/" className="sc-back">{SCHOOL.back}</Link>
  </main>;
}
