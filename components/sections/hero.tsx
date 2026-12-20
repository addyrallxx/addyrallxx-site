// Home hero: the live 3D room (components/room/room-scene.tsx) with the resume facts kept readable on top.
// The h1 and lead are screen-reader text; the intro:done / data-intro contract is still honoured by SplitFlap.
import { HERO } from "@/lib/content";
import { RoomScene } from "@/components/room/room-scene";
import { SplitFlap } from "@/components/ui/split-flap";
import "./hero.css";

export function Hero() {
  return <section className="hero hero-room">
    {/* Start the room download before hydration so the preloader never waits on it (React hoists these to head). */}
    <link rel="preload" href="/room/available.json" as="fetch" crossOrigin="anonymous" />
    <link rel="preload" href="/room/opt/room.glb" as="fetch" crossOrigin="anonymous" media="(min-width: 720px)" />
    <link rel="preload" href="/room/opt/deskkit.glb" as="fetch" crossOrigin="anonymous" media="(min-width: 720px)" />
    <link rel="preload" href="/room/opt/e92.glb" as="fetch" crossOrigin="anonymous" media="(min-width: 720px)" />
    <h1 className="sr-only">{HERO.lines.join(" ")}</h1>
    <p className="sr-only">{HERO.lead}</p>
    <RoomScene>
      <dl className="room-facts-list">{HERO.facts.map(fact => <div key={fact.label}><dt className="t-label">{fact.label}</dt><dd className="t-small"><SplitFlap text={fact.value} intro /></dd></div>)}</dl>
    </RoomScene>
  </section>;
}
