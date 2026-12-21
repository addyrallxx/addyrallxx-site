// Lighting state for the desktop PC in the room hero. Pinned contract between the panel (components/room/pc-menu.tsx)
// and the engine (components/room/room-engine.ts, which turns it into shader uniforms).

export type RgbMode = "flow" | "breathe" | "comet" | "pulse" | "solid";
export type RgbZone = "fans" | "gpu" | "ram" | "strips" | "case";
export type RgbState = {
  on: boolean;
  preset: string;
  /** Four colour stops, blended end to end as one seamless loop. */
  colors: [string, string, string, string];
  mode: RgbMode;
  /** 0 to 2, 1 is the default pace. */
  speed: number;
  /** 0 to 1. */
  brightness: number;
  /** 0 to 2, 1 is the default spin. */
  fanSpeed: number;
  zones: Record<RgbZone, boolean>;
};

export const RGB_ZONES: RgbZone[] = ["fans", "gpu", "ram", "strips", "case"];
export const RGB_MODES: RgbMode[] = ["flow", "breathe", "comet", "pulse", "solid"];

export const RGB_PRESETS: { id: string; name: string; colors: RgbState["colors"]; mode: RgbMode; speed: number }[] = [
  { id: "room", name: "Room", colors: ["#df855d", "#7a5cff", "#1f9e95", "#d6407a"], mode: "flow", speed: 1 },
  { id: "copper", name: "Copper", colors: ["#df855d", "#ffb37a", "#8a3b1e", "#ff6a3d"], mode: "flow", speed: 0.7 },
  { id: "aurora", name: "Aurora", colors: ["#19e3a2", "#1fa8ff", "#7a5cff", "#22d3c5"], mode: "flow", speed: 0.8 },
  { id: "chinook", name: "Chinook", colors: ["#ffd9a0", "#ff8f5a", "#c2477f", "#5a4fcf"], mode: "breathe", speed: 0.8 },
  { id: "ice", name: "Ice", colors: ["#eaf6ff", "#9fd4ff", "#4f9dff", "#cfe9ff"], mode: "comet", speed: 1 },
  { id: "boost", name: "Boost", colors: ["#1c69d4", "#0a1f5c", "#e22718", "#ff5a3d"], mode: "pulse", speed: 1.2 },
  { id: "spectrum", name: "Spectrum", colors: ["#ff2d55", "#ffd60a", "#30d158", "#0a84ff"], mode: "flow", speed: 1.3 },
  { id: "white", name: "White", colors: ["#ffffff", "#fff3e2", "#ffffff", "#e8f1ff"], mode: "solid", speed: 1 },
];

export const RGB_DEFAULT: RgbState = {
  on: true, preset: "room", colors: RGB_PRESETS[0].colors, mode: "flow", speed: 1, brightness: 0.85, fanSpeed: 1,
  zones: { fans: true, gpu: true, ram: true, strips: true, case: true },
};
