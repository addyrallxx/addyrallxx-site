// Resolves hotspot labels and card copy for the room from lib/content.ts (no new strings live here).
// Called by room-scene.tsx.
import { CAR, ROOM, WORK } from "@/lib/content";
import type { RoomHotspotId } from "@/lib/room/manifest";

export type RoomCardData = { kicker: string; title: string; body: string; href?: string };

type CardCopy = { kicker: string; title: string; body: string };
const cards = ROOM.cards as Record<string, CardCopy | undefined>;
const workSlug = ROOM.work as Record<string, string | undefined>;

/** Short name for aria-labels and the hover pill. */
export function roomLabel(id: RoomHotspotId): string {
  if (id === "monitor") return ROOM.enter;
  if (id === "e92") return CAR.card.name;
  const slug = workSlug[id];
  const project = slug ? WORK.find(p => p.slug === slug) : undefined;
  if (project && id !== "totaltex") return project.name;
  return cards[id]?.title ?? id;
}

/** Card copy for an object, or null when it has none (monitor and notebook open overlays instead). */
export function roomCard(id: RoomHotspotId): RoomCardData | null {
  if (id === "e92") return { kicker: CAR.label, title: CAR.card.name, body: CAR.card.line };
  const slug = workSlug[id];
  const href = slug ? "/work/" + slug : undefined;
  if (cards[id]) return { ...cards[id]!, href };
  const project = slug ? WORK.find(p => p.slug === slug) : undefined;
  return project ? { kicker: project.kind, title: project.name, body: project.line, href } : null;
}
