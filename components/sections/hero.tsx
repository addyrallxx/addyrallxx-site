// Home hero: the live 3D room (components/room/room-scene.tsx) with the resume facts kept readable on top.
// The h1 and lead are screen-reader text; the facts fade up in order as the opening dissolves (room.css).
import { HERO } from "@/lib/content";
import { RoomScene } from "@/components/room/room-scene";
import "./hero.css";

export function Hero() {
  return <section className="hero hero-room">
    {/* Start the room download before hydration (React hoists these to head). */}
    <link rel="preload" href="/room/available.json" as="fetch" crossOrigin="anonymous" />
    <link rel="preload" href="/room/opt/room.glb" as="fetch" crossOrigin="anonymous" media="(min-width: 720px)" />
    <link rel="preload" href="/room/opt/deskkit.glb" as="fetch" crossOrigin="anonymous" media="(min-width: 720px)" />
    <link rel="preload" href="/room/opt/e92.glb" as="fetch" crossOrigin="anonymous" media="(min-width: 720px)" />
    <h1 className="sr-only">{HERO.lines.join(" ")}</h1>
    <p className="sr-only">{HERO.lead}</p>
    <RoomScene>
      <dl className="room-facts-list">{HERO.facts.map(fact => <div key={fact.label}><dt className="t-label">{fact.label}</dt><dd className="t-small">{fact.value}</dd></div>)}</dl>
    </RoomScene>
  </section>;
}
