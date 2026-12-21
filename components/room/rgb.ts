// One seamless light for every LED in the room. Colour is a function of world position, not of a zone, so strips that
// touch always agree where they meet and the whole build reads like one diffused COB strip. Used by room-engine.ts;
// state comes from the lighting panel (lib/room/rgb-state.ts).
import * as THREE from "three";
import { RGB_DEFAULT, type RgbMode, type RgbState, type RgbZone } from "@/lib/room/rgb-state";

const MODE: Record<RgbMode, number> = { flow: 0, breathe: 1, comet: 2, pulse: 3, solid: 4 };
type Part = RgbZone | "keys" | "ambient";

const VERT = /* glsl */ `
  varying vec3 vP; varying vec3 vN; varying vec3 vV;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uC[4]; uniform vec3 uCentre; uniform float uPhase, uLevel, uGain, uZone, uKeys, uMode, uBreath;
  varying vec3 vP; varying vec3 vN; varying vec3 vV;
  // Four stops blended end to end in linear light; the loop closes on itself so there is no seam.
  vec3 loop(float s) {
    float f = fract(s) * 4.0; float k = smoothstep(0.0, 1.0, fract(f)); int i = int(f);
    vec3 a = i == 0 ? uC[0] : i == 1 ? uC[1] : i == 2 ? uC[2] : uC[3];
    vec3 b = i == 0 ? uC[1] : i == 1 ? uC[2] : i == 2 ? uC[3] : uC[0];
    return mix(a, b, k);
  }
  void main() {
    vec3 d = vP - uCentre;
    float s = uKeys > .5 ? vP.x * 1.6 : dot(d, vec3(.85, 1.15, .7));
    vec3 c;
    if (uMode < .5) c = loop(s - uPhase);
    else if (uMode < 1.5) c = loop(s * .3 - uPhase * .25) * (.22 + .78 * uBreath);
    else if (uMode < 2.5) { float t = fract(s - uPhase * 1.6); c = loop(s * .5) * (.1 + 1.25 * smoothstep(.45, 1.0, t) * smoothstep(1.0, .965, t)); }
    else if (uMode < 3.5) { float r = length(d) * 1.9; c = loop(r * .5 - uPhase * .5) * (.25 + .85 * pow(.5 + .5 * sin(6.2832 * (r - uPhase * 1.4)), 2.0)); }
    else c = uC[0];
    // A diffuser is brightest where it faces you and rolls off at its edges.
    float face = .72 + .28 * abs(dot(normalize(vN), normalize(vV)));
    c = mix(c, vec3(dot(c, vec3(.3, .55, .15)) + .25), .1 * face) * face;
    gl_FragColor = vec4(c * uLevel * uGain * uZone + vec3(.012), 1.0);
    #include <colorspace_fragment>
  }`;

const GAIN: Record<Part, number> = { fans: 1.25, gpu: 1.2, ram: 1.2, strips: 1.2, case: 1.3, keys: 0.95, ambient: 0.42 };

/** Which part of the build a GLB material belongs to, by its exported name. */
export function rgbPart(name: string): Part | null {
  if (name === "led_cove" || name === "rgb_lamp") return "ambient";
  if (!name.startsWith("rgb_")) return null;
  if (name.startsWith("rgb_keys")) return "keys";
  if (/fan|pump/.test(name)) return "fans";
  if (name.includes("gpu")) return "gpu";
  if (name.includes("ram")) return "ram";
  if (name.includes("edge")) return "case";
  return "strips";
}

/** Create the shared uniforms and one material per part. */
export function createRgb() {
  const shared = { uC: { value: [0, 1, 2, 3].map(() => new THREE.Color()) }, uCentre: { value: new THREE.Vector3(1.6, 1, 0.3) }, uPhase: { value: 0 }, uLevel: { value: 1 }, uMode: { value: 0 }, uBreath: { value: 1 } };
  const parts = {} as Record<Part, THREE.ShaderMaterial>;
  (Object.keys(GAIN) as Part[]).forEach(part => {
    parts[part] = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, toneMapped: false, uniforms: { ...shared, uGain: { value: GAIN[part] }, uZone: { value: 1 }, uKeys: { value: part === "keys" ? 1 : 0 } } });
    parts[part].name = "rgb_part_" + part;
  });
  let state: RgbState = RGB_DEFAULT, t = 0, first = true;
  const goal = [0, 1, 2, 3].map(() => new THREE.Color());
  const zoneGoal = new Map<Part, number>();
  let level = 1;
  /** Take new settings; colours, parts and brightness ease toward them in update(). */
  const set = (next: RgbState) => {
    state = next;
    next.colors.forEach((hex, i) => goal[i].set(hex));
    shared.uMode.value = MODE[next.mode];
    level = next.on ? next.brightness * 1.18 : 0;
    (Object.keys(GAIN) as Part[]).forEach(p => zoneGoal.set(p, p === "keys" || p === "ambient" ? 1 : next.zones[p] ? 1 : 0));
    if (first) { first = false; goal.forEach((c, i) => shared.uC.value[i].copy(c)); shared.uLevel.value = level; }
  };
  /** Advance the light. Returns the fan speed multiplier so rotors follow the panel. */
  const update = (dt: number) => {
    t += dt * state.speed;
    const k = 1 - Math.exp(-dt / 0.22);
    shared.uPhase.value = (t * 0.13) % 1000;
    shared.uBreath.value = 0.5 - 0.5 * Math.cos(t * 1.15);
    shared.uLevel.value += (level - shared.uLevel.value) * k;
    goal.forEach((c, i) => shared.uC.value[i].lerp(c, k));
    zoneGoal.forEach((v, p) => { const u = parts[p].uniforms.uZone; u.value += (v - u.value) * k; });
    return state.fanSpeed;
  };
  set(RGB_DEFAULT);
  return { parts, set, update };
}
