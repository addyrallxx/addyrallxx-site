// Room hero manifest: hotspot ids, anchors and camera targets for the 3D room on the home page.
// Pinned interface (docs/ROOM.md section 5). Read by components/room/*. GLB empties hs_<id> and
// cam_<id> override these numbers when present. Copy lives in lib/content.ts ROOM, never here.

export type Vec3 = [number, number, number];
export type RoomCamera = { pos: Vec3; target: Vec3; fov: number };
export type RoomAction = "card" | "os" | "notebook";
export type RoomHotspotId = "monitor" | "pc" | "e92" | "totaltex" | "puzzled" | "handled" | "fittrack" | "notebook" | "window";
/** phoneFrame: which phone framing shows this hotspot (default "phone"; "phoneRight" pans there first). */
export type RoomHotspot = { id: RoomHotspotId; anchor: Vec3; camera: RoomCamera; action: RoomAction; phoneFrame?: "phone" | "phoneRight" };

/** Home framing. Phones get two deliberate framings (left: window, desk, shelves; right: PC and phone
 *  stand) joined by a 450 ms horizontal pan, never a centre crop of the desktop shot. */
export const ROOM_CAMERAS: { desktop: RoomCamera; phone: RoomCamera; phoneRight: RoomCamera } = {
  desktop: { pos: [0.2, 1.45, 3.4], target: [0.2, 1.31, 0], fov: 42 },
  phone: { pos: [0.25, 1.4, 3.5], target: [0.25, 1.3, 0], fov: 56 },
  phoneRight: { pos: [1.0, 1.4, 3.5], target: [1.0, 1.3, 0], fov: 56 },
};

/** Where the sixth thread cone sits on the desk; the copper thread runs from it, around the tablet's
 *  left edge, into the notebook binding. */
export const DESK_CONE: Vec3 = [-0.1, 0.815, 0.22];

/** Every clickable thing in the room, in tab order. phone:false hides it on phones (merged elsewhere). */
export const ROOM_HOTSPOTS: RoomHotspot[] = [
  { id: "monitor", anchor: [0.75, 1.36, 0.22], camera: { pos: [0.75, 1.12, 0.9], target: [0.75, 1.12, 0.2], fov: 40 }, action: "os" },
  { id: "notebook", anchor: [0.45, 0.88, 0.55], camera: { pos: [0.45, 1.25, 1.05], target: [0.45, 0.76, 0.5], fov: 40 }, action: "notebook" },
  { id: "totaltex", anchor: [0.3, 2.18, 0.14], camera: { pos: [0.4, 1.95, 0.95], target: [0.3, 2.0, 0.12], fov: 38 }, action: "card" },
  { id: "e92", anchor: [1.25, 2.12, 0.14], camera: { pos: [1.05, 1.95, 0.95], target: [1.25, 2.0, 0.12], fov: 35 }, action: "card" },
  { id: "puzzled", anchor: [0.35, 1.86, 0.12], camera: { pos: [0.45, 1.6, 0.95], target: [0.35, 1.66, 0.1], fov: 38 }, action: "card" },
  { id: "handled", anchor: [1.22, 0.98, 0.35], camera: { pos: [1.1, 1.05, 0.95], target: [1.22, 0.84, 0.35], fov: 38 }, action: "card", phoneFrame: "phoneRight" },
  { id: "fittrack", anchor: [0.02, 0.96, 0.38], camera: { pos: [0.15, 1.05, 0.98], target: [0.02, 0.8, 0.38], fov: 38 }, action: "card" },
  { id: "pc", anchor: [1.6, 1.28, 0.3], camera: { pos: [1.15, 1.15, 1.35], target: [1.6, 0.98, 0.3], fov: 40 }, action: "card", phoneFrame: "phoneRight" },
  { id: "window", anchor: [-1.4, 2.3, 0.05], camera: { pos: [-0.9, 1.55, 1.6], target: [-1.4, 1.55, 0], fov: 42 }, action: "card" },
];
