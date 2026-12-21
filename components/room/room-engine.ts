// Imperative three.js engine for the room hero (docs/ROOM.md). Dynamically imported by room-scene.tsx so
// three stays out of the first bundle. No React state is touched per frame; hotspot buttons are moved by
// writing style.transform directly. Greybox renders first, optional GLBs swap in progressively.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { gsap } from "gsap";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ROOM_CAMERAS, ROOM_HOTSPOTS, type RoomCamera, type RoomHotspotId, type Vec3 } from "@/lib/room/manifest";
import { buildLights, buildShell, PAL } from "./greybox";
import { createWindowLayer } from "./window-layer";
import { createRgb, rgbPart } from "./rgb";
import { batchStatic } from "./batch";
import type { RgbState } from "@/lib/room/rgb-state";

let decodingRooms = 0;
const { useWorkers: setMeshoptWorkerCount } = MeshoptDecoder;

export type EngineOpts = {
  canvas: HTMLCanvasElement;
  hotspots: Map<string, HTMLElement>;
  /** One still frame unless the user interacts (reduced motion). */
  staticMode: boolean;
  lowPower: boolean;
  /** Phone-sized screen: same room, textures sized for it. */
  small: boolean;
  isVisible: () => boolean;
  onPick: (id: RoomHotspotId) => void;
  onHome?: () => void;
  /** Aborted when the hero unmounts, also while models are still loading. */
  signal: AbortSignal;
  /** The GPU dropped the context: the shell builds a fresh engine on a fresh canvas. */
  onLost: () => void;
};
export type RoomEngine = {
  live: boolean;
  frame: () => "phone" | "phoneRight";
  flyTo: (id: RoomHotspotId | null, onDone?: () => void) => void;
  panTo: (f: "phone" | "phoneRight") => void;
  setScroll: (s: number) => void;
  setVisible: (v: boolean) => void;
  setRgb: (state: RgbState) => void;
  /** Where the notebook cover sits on screen right now, in viewport pixels. */
  notebookRect: () => { x: number; y: number; w: number; h: number } | null;
  dispose: () => void;
};

const emit = (name: string, detail?: object) => window.dispatchEvent(new CustomEvent(name, { detail }));
let lastP = 0;
/** Real loading progress, monotonic, on window as room:progress. */
const progress = (p: number) => { lastP = Math.max(lastP, p); emit("room:progress", { p: lastP }); };

type Rig = { px: number; py: number; pz: number; tx: number; ty: number; tz: number; fov: number };
type Cam = { pos: Vec3; target: Vec3; fov: number };
const NB_TARGET: Vec3 = [0.41, 0.76, 0.53];

// v5 layout positions (backlog r5).
const E92_DESK_POS = { x: 0.08, z: 0.36, rotY: -0.95, scaleMul: 2.05, steerRad: (18 * Math.PI) / 180 };
const PUZZLED_SHELF_POS = { x: 0.03, z: 0.11 };
const TOTALTEX_SHELF_POS = { x: 0.62, z: 0.14 };
const TABLET_SHELF_POS = { x: 1.60, z: 0.17, rotY: -0.18 };
const NOTEBOOK_DESK_POS = { x: 0.41, z: 0.53 };
const MAT_DESK_POS = { x: 0.82, z: 0.50 };
const KB_DESK_POS = { x: 0.72, z: 0.51 };
const MOUSE_DESK_POS = { x: 1.04, z: 0.51 };
const V2_HOTSPOT_ANCHORS: Partial<Record<RoomHotspotId, Vec3>> = {
  e92: [E92_DESK_POS.x, 0.84, E92_DESK_POS.z],
  puzzled: [PUZZLED_SHELF_POS.x, 1.66, PUZZLED_SHELF_POS.z],
  totaltex: [TOTALTEX_SHELF_POS.x, 1.66, TOTALTEX_SHELF_POS.z],
  fittrack: [TABLET_SHELF_POS.x, 1.70, TABLET_SHELF_POS.z],
  notebook: [NOTEBOOK_DESK_POS.x, 0.86, NOTEBOOK_DESK_POS.z],
};
const V2_CAMERA_OVERRIDES: Partial<Record<RoomHotspotId, RoomCamera>> = {
  // Shift target slightly right so the E92 stays in the left half, opposite the right-side card.
  e92: { pos: [-0.02, 1.04, 1.06], target: [E92_DESK_POS.x + 0.14, 0.82, E92_DESK_POS.z], fov: 38 },
  puzzled: { pos: [PUZZLED_SHELF_POS.x, 1.66, 0.82], target: [PUZZLED_SHELF_POS.x, 1.65, PUZZLED_SHELF_POS.z], fov: 38 },
  totaltex: { pos: [TOTALTEX_SHELF_POS.x, 1.68, 1.15], target: [TOTALTEX_SHELF_POS.x + 0.06, 1.63, TOTALTEX_SHELF_POS.z], fov: 38 },
  fittrack: { pos: [TABLET_SHELF_POS.x - 0.06, 1.72, 0.88], target: [TABLET_SHELF_POS.x, 1.69, TABLET_SHELF_POS.z], fov: 38 },
  // Straight above the cover, square to it, so the page can lift out of the frame without a change of angle.
  notebook: { pos: [NOTEBOOK_DESK_POS.x, 1.3, NOTEBOOK_DESK_POS.z + 0.004], target: [NOTEBOOK_DESK_POS.x, 0.76, NOTEBOOK_DESK_POS.z], fov: 40 },
};

const SCREEN_ASPECT: Record<string, number> = {
  screen_monitor: 0.794 / 0.34,
  screen_phone: 0.066 / 0.146,
  screen_tablet: 0.21 / 0.145,
};
type FanItem = { obj: THREE.Object3D; axis: "y" | "z" };
type TagItem = { obj: THREE.Object3D; baseZ: number; phase: number };

/** Return the exact lowest world-space vertex Y across a subtree (avoids AABB inflation on steered/cambered wheels). */
function minWorldVertexY(root: THREE.Object3D): number {
  const v = new THREE.Vector3();
  let minY = Infinity;
  root.traverse(n => {
    const mesh = n as THREE.Mesh;
    const pos = mesh.isMesh ? mesh.geometry?.attributes?.position : undefined;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (v.y < minY) minY = v.y;
    }
  });
  return minY;
}

/** Bake a soft top-down AO contact shadow canvas texture from the car's silhouette and 4 actual tyre contact patches. */
function buildE92ShadowTexture(e92: THREE.Object3D, deskTop: number): { tex: THREE.CanvasTexture; w: number; l: number; cx: number; cz: number } {
  e92.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(e92.matrixWorld).invert();
  const v = new THREE.Vector3();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const bodyPts: [number, number][] = [];
  e92.traverse(n => {
    const mesh = n as THREE.Mesh;
    const pos = mesh.isMesh ? mesh.geometry?.attributes?.position : undefined;
    if (!pos || mesh.name === "angel_halos") return;
    const mat = new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld);
    // Stride to keep bake under ~6 ms while accurately tracing the full E92 body silhouette.
    const step = Math.max(1, Math.floor(pos.count / 900));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(mat);
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
      bodyPts.push([v.x, v.z]);
    }
  });
  const carW = Math.max(0.05, maxX - minX);
  const carL = Math.max(0.05, maxZ - minZ);
  const padX = carW * 0.24, padZ = carL * 0.16;
  const fullW = carW + padX * 2, fullL = carL + padZ * 2;
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const x0 = cx - fullW / 2, z0 = cz - fullL / 2;

  const S = 512;
  const canvas = document.createElement("canvas");
  canvas.width = S; canvas.height = S;
  const ctx = canvas.getContext("2d")!;
  const toU = (lx: number) => ((lx - x0) / fullW) * S;
  const toV = (lz: number) => ((lz - z0) / fullL) * S;

  // Pass 1: silhouette mask on an offscreen buffer.
  const sil = document.createElement("canvas");
  sil.width = S; sil.height = S;
  const sctx = sil.getContext("2d")!;
  sctx.fillStyle = "#000000";
  const rPt = Math.max(5, S * 0.018);
  for (let i = 0; i < bodyPts.length; i++) {
    const px = toU(bodyPts[i][0]), py = toV(bodyPts[i][1]);
    sctx.fillRect(px - rPt, py - rPt, rPt * 2, rPt * 2);
  }

  // Soft wide ambient bounce under the whole chassis.
  ctx.save();
  ctx.filter = "blur(26px)";
  ctx.globalAlpha = 0.42;
  ctx.drawImage(sil, 0, 0);
  // Tighter darker core shadow directly beneath the sills and bumpers.
  ctx.filter = "blur(10px)";
  ctx.globalAlpha = 0.56;
  ctx.drawImage(sil, 0, 0);
  ctx.restore();

  // Pass 2: dark contact occlusion ellipses directly under each of the 4 actual tyre contact patches.
  const wNames = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
  wNames.forEach(wn => {
    const w = e92.getObjectByName(wn);
    if (!w) return;
    let sx = 0, sz = 0, cnt = 0;
    const band = 0.008;
    const wMat = new THREE.Matrix4().multiplyMatrices(invRoot, w.matrixWorld);
    const wWorld = new THREE.Vector3();
    const wLocal = new THREE.Vector3();
    w.traverse(ch => {
      const mesh = ch as THREE.Mesh;
      const pos = mesh.isMesh ? mesh.geometry?.attributes?.position : undefined;
      if (!pos) return;
      for (let i = 0; i < pos.count; i++) {
        wWorld.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
        if (wWorld.y <= deskTop + band) {
          wLocal.fromBufferAttribute(pos, i).applyMatrix4(wMat);
          sx += wLocal.x; sz += wLocal.z; cnt++;
        }
      }
    });
    if (!cnt) return;
    const wx = toU(sx / cnt), wz = toV(sz / cnt);
    const rx = (0.042 / fullW) * S;
    const rz = (0.056 / fullL) * S;
    // Soft tyre penumbra
    const g = ctx.createRadialGradient(wx, wz, rx * 0.15, wx, wz, Math.max(rx, rz));
    g.addColorStop(0, "rgba(0,0,0,0.92)");
    g.addColorStop(0.55, "rgba(0,0,0,0.52)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.save();
    ctx.translate(wx, wz);
    ctx.scale(rx / Math.max(rx, rz), rz / Math.max(rx, rz));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, rz), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const worldScale = e92.getWorldScale(new THREE.Vector3());
  return {
    tex,
    w: fullW * worldScale.x,
    l: fullL * worldScale.z,
    cx: cx * worldScale.x,
    cz: cz * worldScale.z,
  };
}

/** Soft white radial sprite texture (halo around the angel eyes, light pool on the mat). */
function radialTex(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Cover-crop an image onto a screen material of known aspect. */
function setScreenImage(mat: THREE.MeshBasicMaterial, t: THREE.Texture) {
  const img = t.image as { width: number; height: number };
  const ia = img.width / img.height;
  const pa = (mat.userData.aspect as number | undefined) ?? SCREEN_ASPECT[mat.name] ?? ia;
  if (ia > pa) { t.repeat.set(pa / ia, 1); t.offset.set((1 - pa / ia) / 2, 0); } else { t.repeat.set(1, ia / pa); t.offset.set(0, (1 - ia / pa) / 2); }
  t.colorSpace = THREE.SRGBColorSpace;
  mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true;
}

/** Create the engine. Never throws: without WebGL it still projects hotspots over a flat ground. */
export async function createRoomEngine(o: EngineOpts): Promise<RoomEngine> {
  // Break setup into tasks, yielding a paint between stages on a visible tab.
  // The opening draws in a worker, so this thread may work in 28 ms slices instead of giving up a frame per step.
  let worked = performance.now();
  const yieldFrame = async () => {
    if (o.signal.aborted) throw new Error("room unmounted");
    if (performance.now() - worked < 28) return;
    await new Promise<void>(resolve => {
      if (document.hidden) window.setTimeout(resolve, 0);
      else requestAnimationFrame(() => window.setTimeout(resolve, 0));
    });
    worked = performance.now();
    if (o.signal.aborted) throw new Error("room unmounted");
  };
  performance.mark("room:engine-start");
  progress(0.05);
  const host = o.canvas.parentElement!;
  // Start at the host's CSS size to avoid resizing a freshly created WebGL drawing buffer twice.
  let bufferW = Math.max(1, host.clientWidth), bufferH = Math.max(1, host.clientHeight), bufferDpr = 1;
  o.canvas.width = bufferW;
  o.canvas.height = bufferH;
  let renderer: THREE.WebGLRenderer | null = null;
  const contextStart = performance.now();
  try { renderer = new THREE.WebGLRenderer({ canvas: o.canvas, antialias: !o.lowPower, powerPreference: "high-performance" }); } catch { renderer = null; }
  performance.measure("room:context", { start: contextStart });
  if (renderer) {
    // Baked room materials opt out of tone mapping (toneMapped=false); props and LEDs use ACES.
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.localClippingEnabled = true;
    // Reading compile logs blocks the main thread on every program; development keeps them.
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    renderer.setClearColor(PAL.charcoal);
  }
  // Without WebGL the shell shows its still picture instead of an empty canvas.
  if (!renderer) {
    host.dataset.failed = ""; emit("room:failed");
    const none = () => {};
    return { live: false, frame: () => "phone", flyTo: (_id, done) => done?.(), panTo: none, setScroll: none, setVisible: none, setRgb: none, notebookRect: () => null, dispose: none };
  }
  const onLost = () => { if (!disposed) o.onLost(); };
  o.canvas.addEventListener("webglcontextlost", onLost);
  progress(0.15);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.charcoal);
  const camera = new THREE.PerspectiveCamera(40, 1.6, 0.05, 40);

  // Which optional GLBs exist (public/room/available.json), so a missing file never hits the network as a 404.
  const avail: string[] = await fetch("/room/available.json").then(r => (r.ok ? r.json() : [])).catch(() => []);
  const has = (n: string) => avail.includes(n);
  await yieldFrame();
  const lights = buildLights();
  const win = createWindowLayer(o.lowPower, o.small);
  await yieldFrame();
  let shell: THREE.Object3D | null = has("room") ? null : buildShell();
  // Nothing stands in for a missing model: the loader stays up until the real room is ready.
  const pieces: Record<string, THREE.Object3D | undefined> = {};
  const rgbLight = createRgb();
  let shelfTop = 1.965, shelfLowerTop = 1.565, deskTop = 0.743;
  const deskEdge = { x: -0.3, z: 0.75 };
  scene.add(lights, win.group);
  [shell, ...Object.values(pieces)].forEach(x => x && scene.add(x));
  progress(0.3);

  // Night-work lighting (backlog 18): neutral white light bar light + faint additive pool on the mat. Both eased in on wake.
  let wake = o.staticMode || o.lowPower ? 1 : 0;
  const barSpot = new THREE.SpotLight(0xf4f7fa, 0, 1.4, 0.75, 1, 2);
  barSpot.name = "lightbar_spot";
  const poolMat = new THREE.MeshBasicMaterial({ map: radialTex(), color: 0xf4f7fa, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.5), poolMat);
  pool.name = "lightbar_pool"; pool.rotation.x = -Math.PI / 2; pool.renderOrder = 2;
  const haloTex = radialTex();
  const BAR_SPOT_I = 3.2, POOL_OP = 0.32;
  const lbMats: THREE.MeshStandardMaterial[] = [];
  // The monitor glass: the desktop, the hint line on top of it, and the wake fade.
  const monitorShader = new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { uBase: { value: null }, uHint: { value: null }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uFade: { value: 0 }, uWake: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D uBase, uHint; uniform vec4 uRect; uniform float uFade, uWake; varying vec2 vUv;\nvoid main() { vec3 c = texture2D(uBase, vUv).rgb; vec2 h = (vUv - uRect.xy) / uRect.zw; vec3 t = texture2D(uHint, clamp(h, 0.0, 1.0)).rgb; float on = step(0.0, h.x) * step(h.x, 1.0) * step(0.0, h.y) * step(h.y, 1.0); c = mix(c, t, on * uFade); gl_FragColor = vec4(c * uWake, 1.0);\n#include <colorspace_fragment>\n}",
  });
  monitorShader.name = "screen_monitor";
  scene.add(barSpot, barSpot.target, pool);
  /** Apply the eased wake factor (0..1) to screen, light bar, spot and pool. */
  const setWake = (e: number) => {
    barSpot.intensity = BAR_SPOT_I * e; poolMat.opacity = POOL_OP * e;
    lbMats.forEach(m => { m.emissiveIntensity = 2.2 * e; });
    monitorShader.uniforms.uWake.value = e;
  };

  // Scene bookkeeping, built once after every model is in place.
  const solid: THREE.Mesh[] = [];
  const fans: FanItem[] = [];
  const tags: TagItem[] = [];
  const picks: { id: RoomHotspotId; box: THREE.Box3 }[] = [];
  const screenMats = new Map<string, THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>();
  const FAN_RE = /^fan_\d+$/;
  const isFan = (n: THREE.Object3D) => FAN_RE.test(n.name) || n.name === "rear_fan_rotor";
  const collect = () => {
    const pcIsV2 = Boolean(pieces.pc?.getObjectByName("rgb_fan_ring_1"));
    scene.updateMatrixWorld(true);
    scene.traverseVisible(n => {
      if (isFan(n)) {
        // PC v2 exports rotors with the spin axis on local +Z; v1 uses local Y.
        const v1 = !pcIsV2 && (n.name === "rear_fan_rotor" || Math.abs(n.quaternion.x) + Math.abs(n.quaternion.z) > 0.5);
        fans.push({ obj: n, axis: v1 ? "y" : "z" });
      }
      if (/^hang_tag_[1-3]$/.test(n.name)) tags.push({ obj: n, baseZ: n.rotation.z, phase: (Number(n.name.slice(-1)) - 1) * 1.15 });
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const m = mesh.material as THREE.Material;
      const part = rgbPart(m.name);
      if (part) { mesh.material = rgbLight.parts[part]; if (!mesh.geometry.hasAttribute("normal")) mesh.geometry.computeVertexNormals(); }
      if (m.name.startsWith("screen_")) { m.toneMapped = false; screenMats.set(m.name, m as THREE.MeshBasicMaterial); }
      // Hover and click test small boxes instead of half a million triangles on every pointer move.
      const id = hsOf(mesh);
      if (id && id !== "window") picks.push({ id, box: new THREE.Box3().setFromObject(mesh) });
    });
  };

  // Monitor screen: OLED Claude Code style chat box + blinking caret + cycling prompt + macOS dock wave.
  const mc = document.createElement("canvas");
  mc.width = o.lowPower || o.small ? 1280 : 2560; mc.height = mc.width === 1280 ? 540 : 1080;
  const bodyFont = getComputedStyle(document.body).fontFamily || "sans-serif";
  const monSx = mc.width / 1024, monSy = mc.height / 430;
  const mx = mc.getContext("2d")!;
  const HINTS = [
    "Show me how Puzzled lists a car",
    "Walk through the TotalTex Ops platform",
    "Tell me about the Bernina Grey E92",
  ];
  const rrect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  };
  const drawDockGlyph = (c: CanvasRenderingContext2D, kind: string, cx: number, cy: number, s: number) => {
    c.save(); c.translate(cx, cy);
    if (kind === "claude") {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#1F1714"; c.fill();
      c.strokeStyle = "#DF855D"; c.lineWidth = s * 0.08; c.lineCap = "round";
      for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; c.beginPath(); c.moveTo(Math.cos(a) * s * 0.07, Math.sin(a) * s * 0.07); c.lineTo(Math.cos(a) * s * 0.29, Math.sin(a) * s * 0.29); c.stroke(); }
    } else if (kind === "codex") {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#0F2622"; c.fill();
      c.strokeStyle = "#34C4A4"; c.lineWidth = s * 0.08; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath(); c.moveTo(-s * 0.24, -s * 0.14); c.lineTo(-s * 0.05, 0); c.lineTo(-s * 0.24, s * 0.14); c.stroke();
      c.beginPath(); c.moveTo(s * 0.03, s * 0.15); c.lineTo(s * 0.25, s * 0.15); c.stroke();
    } else if (kind === "gemini") {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#161B31"; c.fill();
      const g = c.createLinearGradient(-s * 0.3, -s * 0.3, s * 0.3, s * 0.3);
      g.addColorStop(0, "#6E8BFF"); g.addColorStop(1, "#A879FF");
      c.fillStyle = g; c.beginPath();
      c.moveTo(0, -s * 0.3); c.quadraticCurveTo(s * 0.06, -s * 0.06, s * 0.3, 0);
      c.quadraticCurveTo(s * 0.06, s * 0.06, 0, s * 0.3); c.quadraticCurveTo(-s * 0.06, s * 0.06, -s * 0.3, 0);
      c.quadraticCurveTo(-s * 0.06, -s * 0.06, 0, -s * 0.3); c.fill();
    } else if (kind === "muse") {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#2A1F10"; c.fill();
      c.fillStyle = "#E8A849";
      [-0.2, -0.065, 0.065, 0.2].forEach((ox, idx) => { const h = (idx === 1 || idx === 2 ? 0.42 : 0.24) * s; rrect(c, ox * s - s * 0.04, -h / 2, s * 0.08, h, s * 0.04); c.fill(); });
    } else if (kind === "blender") {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#261A10"; c.fill();
      c.strokeStyle = "#E87D0D"; c.lineWidth = s * 0.1; c.beginPath(); c.arc(0, s * 0.04, s * 0.22, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.moveTo(-s * 0.29, -s * 0.12); c.lineTo(-s * 0.08, -s * 0.08); c.stroke();
      c.fillStyle = "#3B82F6"; c.beginPath(); c.arc(0, s * 0.04, s * 0.09, 0, Math.PI * 2); c.fill();
    } else if (kind === "figma") {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#1B1B20"; c.fill();
      const ps = s * 0.18;
      c.fillStyle = "#F24E1E"; c.beginPath(); c.arc(-ps * 0.55, -ps * 1.1, ps * 0.55, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#FF7262"; c.beginPath(); c.arc(ps * 0.55, -ps * 1.1, ps * 0.55, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#A259FF"; c.beginPath(); c.arc(-ps * 0.55, 0, ps * 0.55, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#1ABCFE"; c.beginPath(); c.arc(ps * 0.55, 0, ps * 0.55, 0, Math.PI * 2); c.fill();
      c.fillStyle = "#0ACF83"; c.beginPath(); c.arc(-ps * 0.55, ps * 1.1, ps * 0.55, 0, Math.PI * 2); c.fill();
    } else {
      rrect(c, -s / 2, -s / 2, s, s, s * 0.24); c.fillStyle = "#122138"; c.fill();
      c.strokeStyle = "#3B82F6"; c.lineWidth = s * 0.1; c.lineCap = "round"; c.lineJoin = "round";
      c.beginPath(); c.moveTo(-s * 0.12, -s * 0.2); c.lineTo(s * 0.2, 0); c.lineTo(-s * 0.12, s * 0.2); c.stroke();
      c.strokeStyle = "#60A5FA"; c.beginPath(); c.moveTo(-s * 0.25, -s * 0.1); c.lineTo(-s * 0.04, 0); c.lineTo(-s * 0.25, s * 0.1); c.stroke();
    }
    c.restore();
  };
  const DOCK_APPS = ["claude", "codex", "gemini", "muse", "blender", "figma", "code"];
  /** The desktop is painted once. Only the hint line changes, and that lives in its own small texture. */
  const HINT = { x: 236, y: 172, w: 510, h: 74 };
  const drawMonitor = () => {
    mx.setTransform(monSx, 0, 0, monSy, 0, 0);
    mx.fillStyle = "#000000"; mx.fillRect(0, 0, 1024, 430); // OLED: true black, unlit pixels
    mx.fillStyle = "rgba(190,207,212,0.28)";
    mx.beginPath(); mx.arc(38, 28, 5, 0, Math.PI * 2); mx.arc(58, 28, 5, 0, Math.PI * 2); mx.arc(78, 28, 5, 0, Math.PI * 2); mx.fill();
    mx.font = "600 44px " + bodyFont; mx.textAlign = "center"; mx.textBaseline = "middle";
    mx.fillStyle = "#F3F4F2";
    mx.fillText("Dive into my work", 512, 118);
    const bx = 222, by = 166, bw = 580, bh = 86;
    rrect(mx, bx, by, bw, bh, 18);
    mx.fillStyle = "#0E0E12"; mx.fill();
    mx.strokeStyle = "rgba(190,207,212,0.18)"; mx.lineWidth = 1.5; mx.stroke();

    // Copper send button on the right side of the chat box.
    rrect(mx, bx + bw - 56, by + 21, 42, 42, 12);
    mx.fillStyle = "#DF855D"; mx.fill();
    mx.strokeStyle = "#111114"; mx.lineWidth = 3; mx.lineCap = "round"; mx.lineJoin = "round";
    mx.beginPath(); mx.moveTo(bx + bw - 35, by + 51); mx.lineTo(bx + bw - 35, by + 33);
    mx.moveTo(bx + bw - 43, by + 40); mx.lineTo(bx + bw - 35, by + 32); mx.lineTo(bx + bw - 27, by + 40); mx.stroke();

    // Big macOS-style dock with slow magnify wave across colour icons.
    const dockW = 540, dockH = 74, dx = (1024 - dockW) / 2, dy = 330;
    rrect(mx, dx, dy, dockW, dockH, 22);
    mx.fillStyle = "rgba(28,28,34,0.88)"; mx.fill();
    mx.strokeStyle = "rgba(190,207,212,0.16)"; mx.lineWidth = 1.25; mx.stroke();
    const gap = 70, startX = 512 - ((DOCK_APPS.length - 1) * gap) / 2;
    DOCK_APPS.forEach((kind, i) => {
      drawDockGlyph(mx, kind, startX + i * gap, dy + dockH / 2, 50);
    });
  };
  const hc = document.createElement("canvas");
  hc.width = Math.round(HINT.w * monSx); hc.height = Math.round(HINT.h * monSy);
  const hx = hc.getContext("2d")!;
  let hint = 0;
  /** Paint one whole sentence; the shader fades it in and out. */
  const drawHint = () => {
    hx.setTransform(monSx, 0, 0, monSy, 0, 0);
    hx.fillStyle = "#0E0E12"; hx.fillRect(0, 0, HINT.w, HINT.h);
    hx.font = "400 23px " + bodyFont; hx.textAlign = "left"; hx.textBaseline = "middle";
    hx.fillStyle = "rgba(205,219,223,0.95)"; hx.fillText(HINTS[hint], 12, HINT.h / 2);
  };
  drawMonitor(); drawHint();
  const hintTex = new THREE.CanvasTexture(hc);
  hintTex.colorSpace = THREE.SRGBColorSpace; hintTex.anisotropy = 8;
  const monitorTex = new THREE.CanvasTexture(mc);
  monitorTex.colorSpace = THREE.SRGBColorSpace;
  monitorTex.generateMipmaps = true;
  monitorTex.minFilter = THREE.LinearMipmapLinearFilter;
  monitorTex.magFilter = THREE.LinearFilter;
  monitorTex.anisotropy = 8;
  // Redraw monitor once web fonts finish loading so text renders sharply.
  if (typeof document !== "undefined" && document.fonts?.ready) {
    void document.fonts.ready.then(() => { if (!disposed) { drawMonitor(); drawHint(); monitorTex.needsUpdate = hintTex.needsUpdate = true; invalidate(); } });
  }

  // PC AIO LCD screen: compact CPU/GPU temperature readout canvas.
  const pcC = document.createElement("canvas");
  pcC.width = 256; pcC.height = 256;
  const pcX = pcC.getContext("2d")!;
  let cpuTemp = 38;
  const drawPcScreen = () => {
    pcX.fillStyle = "#141418"; pcX.fillRect(0, 0, 256, 256);
    pcX.lineWidth = 10; pcX.strokeStyle = "rgba(190,207,212,0.18)";
    pcX.beginPath(); pcX.arc(128, 128, 94, 0, Math.PI * 2); pcX.stroke();
    pcX.lineWidth = 10; pcX.strokeStyle = "#DF855D";
    const frac = Math.min(1, Math.max(0.15, (cpuTemp - 20) / 70));
    pcX.beginPath(); pcX.arc(128, 128, 94, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); pcX.stroke();
    pcX.textAlign = "center"; pcX.fillStyle = "#BECFD4"; pcX.font = "600 66px monospace";
    pcX.fillText(`${cpuTemp}°`, 128, 146);
    pcX.fillStyle = "#DF855D"; pcX.font = "500 22px sans-serif";
    pcX.fillText("CPU", 128, 186);
  };
  drawPcScreen();
  const pcScreenTex = new THREE.CanvasTexture(pcC);
  pcScreenTex.colorSpace = THREE.SRGBColorSpace;

  // iPad FitTrack screen crossfade state (full-res 1668x2388 WebPs, crossfade every 6 s via ShaderMaterial).
  let ipadShader: THREE.ShaderMaterial | null = null;
  let ipadTexs: THREE.Texture[] = [];
  const IPAD_URLS = ["/work-media/fittrack-ipad-1.webp", "/work-media/fittrack-ipad-2.webp", "/work-media/fittrack-ipad-3.webp"];
  const IPAD_HOLD_S = 6.0;
  const IPAD_FADE_S = 0.9;

  /** Attach the canvases and images to the named screen materials before revealing the room. */
  const applyScreens = async () => {
    const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
    const tuneTex = (tx: THREE.Texture, isColor: boolean) => {
      tx.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tx.anisotropy = maxAniso;
      tx.generateMipmaps = true;
      tx.minFilter = THREE.LinearMipmapLinearFilter;
      tx.magFilter = THREE.LinearFilter;
    };
    monitorShader.uniforms.uBase.value = monitorTex; monitorShader.uniforms.uHint.value = hintTex;
    monitorShader.uniforms.uRect.value.set(HINT.x / 1024, 1 - (HINT.y + HINT.h) / 430, HINT.w / 1024, HINT.h / 430);
    scene.traverse(n => { const m = n as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material)?.name === "screen_monitor") m.material = monitorShader; });
    const pcM = screenMats.get("screen_pc");
    if (pcM) {
      pcM.map = pcScreenTex;
      if ((pcM as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const sm = pcM as THREE.MeshStandardMaterial;
        sm.emissiveMap = pcScreenTex;
        sm.emissive.set(0xffffff);
        sm.emissiveIntensity = 1.0;
      }
      pcM.color.set(0xffffff);
      pcM.needsUpdate = true;
    }
    const loader = new THREE.TextureLoader();
    const imgs: [string, string][] = [["screen_phone", "/work-media/handled-shot-1.webp"], ["screen_tablet", "/fittrack/fittrack-home-v2.webp"]];
    await Promise.allSettled([
      ...imgs.map(async ([name, url]) => {
        const material = screenMats.get(name);
        if (material) {
          const tx = await loader.loadAsync(url);
          tuneTex(tx, true);
          setScreenImage(material as THREE.MeshBasicMaterial, tx);
        }
      }),
      // Desk notebook front cover at full 2048 px resolution from public/notebook/pages/front.webp.
      (async () => {
        const nb = pieces.deskkit?.getObjectByName("notebook");
        if (!nb) return;
        const nbTex = await loader.loadAsync("/notebook/pages/front.webp");
        nbTex.flipY = false;
        tuneTex(nbTex, true);
        nb.traverse(n => {
          const mesh = n as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach(m => {
            const sm = m as THREE.MeshStandardMaterial;
            if (sm.name === "notebook_front_cover") {
              sm.map = nbTex;
              sm.color.set(0xffffff);
              sm.roughness = 0.68;
              sm.needsUpdate = true;
            }
          });
        });
      })(),
      // FitTrack iPad crossfading full-resolution textures.
      (async () => {
        if (!pieces.ipad) return;
        const loaded = await Promise.all(IPAD_URLS.map(u => loader.loadAsync(u)));
        loaded.forEach(tx => {
          tx.flipY = false;
          tuneTex(tx, true);
        });
        ipadTexs = loaded;
        ipadShader = new THREE.ShaderMaterial({
          uniforms: { uA: { value: loaded[0] }, uB: { value: loaded[1] }, uMix: { value: 0 } },
          vertexShader: "varying vec2 vUv;\nvoid main() {\n  vUv = uv;\n  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n}",
          fragmentShader: "uniform sampler2D uA;\nuniform sampler2D uB;\nuniform float uMix;\nvarying vec2 vUv;\nvoid main() {\n  vec4 ca = texture2D(uA, vUv);\n  vec4 cb = texture2D(uB, vUv);\n  gl_FragColor = mix(ca, cb, uMix);\n#include <colorspace_fragment>\n}",
          toneMapped: false,
        });
        ipadShader.name = "screen_ipad";
        pieces.ipad.traverse(n => {
          const mesh = n as THREE.Mesh;
          if (mesh.isMesh && ((mesh.material as THREE.Material)?.name === "screen_ipad" || mesh.name === "screen_ipad")) {
            mesh.material = ipadShader!;
          }
        });
      })(),
    ]);

    // The jigsaw display carries its own art; its UVs follow the glTF convention, so the image is not flipped.
    const face = pieces.puzzled?.getObjectByName("screen_puzzled") as THREE.Mesh | undefined;
    if (face) {
      const art = await loader.loadAsync("/puzzled/shelf.webp");
      art.flipY = false; tuneTex(art, true);
      face.material = new THREE.MeshBasicMaterial({ map: art, color: 0xd8d8d8, toneMapped: false });
    }

    // Texture quality pass: anisotropy 8, mipmaps, and correct colour spaces on all visible mesh textures.
    scene.traverseVisible(n => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach(m => {
        const sm = m as THREE.MeshStandardMaterial;
        const colorMaps = [sm.map, sm.emissiveMap];
        const dataMaps = [sm.normalMap, sm.roughnessMap, sm.metalnessMap];
        colorMaps.forEach(tx => {
          if (!tx) return;
          tx.anisotropy = maxAniso;
          if (tx.colorSpace !== THREE.SRGBColorSpace) tx.colorSpace = THREE.SRGBColorSpace;
          tx.generateMipmaps = true;
          tx.minFilter = THREE.LinearMipmapLinearFilter;
        });
        dataMaps.forEach(tx => {
          if (!tx) return;
          tx.anisotropy = maxAniso;
          if (tx.colorSpace !== THREE.NoColorSpace) tx.colorSpace = THREE.NoColorSpace;
          tx.generateMipmaps = true;
          tx.minFilter = THREE.LinearMipmapLinearFilter;
        });
      });
    });
  };

  // Camera rig.
  const phoneMode = () => W < 720;
  let dprCap = 2; // only ever lowered, and only on a phone that cannot hold its frame rate
  let W = 1, H = 1;
  let frame: "phone" | "phoneRight" = "phone";
  let focusId: RoomHotspotId | null = null;
  const rig: Rig = { px: 0, py: 0, pz: 0, tx: 0, ty: 0, tz: 0, fov: 40 };
  const camOverride: Partial<Record<RoomHotspotId, Cam>> = {};
  const toRig = (c: Cam): Rig => ({ px: c.pos[0], py: c.pos[1], pz: c.pos[2], tx: c.target[0], ty: c.target[1], tz: c.target[2], fov: c.fov });
  /** Pull the camera back on narrow aspects so objects still fit. */
  const pulled = (c: Cam, k: number): Cam => ({ fov: c.fov, target: c.target, pos: [c.target[0] + (c.pos[0] - c.target[0]) * k, c.target[1] + (c.pos[1] - c.target[1]) * k, c.target[2] + (c.pos[2] - c.target[2]) * k] });
  const homeCam = (): Cam => {
    if (phoneMode()) return ROOM_CAMERAS[frame];
    const a = W / H;
    return pulled(ROOM_CAMERAS.desktop, a >= 1.35 ? 1 : 1 + (1.35 - a) * 0.9);
  };
  const camFor = (id: RoomHotspotId | null): Cam => {
    if (!id) return homeCam();
    const h = ROOM_HOTSPOTS.find(x => x.id === id)!;
    const c = camOverride[id] ?? h.camera;
    const a = W / H;
    if (id === "monitor") {
      // Fly until the glass (79.4 by 34 cm) covers the whole viewport, so the desktop takes over edge to edge.
      const half = Math.tan((c.fov * Math.PI) / 360);
      const d = Math.max(0.16, Math.min(0.34 * 0.97 / (2 * half), (0.794 * 0.97) / (2 * half * a)));
      return { fov: c.fov, target: c.target, pos: [c.target[0], c.target[1], c.target[2] + d] };
    }
    if (phoneMode()) {
      // Portrait framing: the lighting sheet covers the lower 58 percent, so the PC sits in the top third; the car is centred
      // above its card.
      if (id === "pc") return { fov: 40, target: [1.56, 0.56, 0.3], pos: [1.2, 1.02, 2.15] };
      if (id === "e92") return { fov: 40, target: [0.1, 0.66, 0.36], pos: [-0.24, 1.06, 1.62] };
    }
    return pulled(c, a >= 1.3 ? 1 : 1 + (1.3 - a) * 1.6);
  };

  // Hotspots (apply v2 anchor overrides for moved objects without modifying lib/room/manifest.ts).
  const HS = ROOM_HOTSPOTS.map(h => ({ h, anchor: new THREE.Vector3(...(V2_HOTSPOT_ANCHORS[h.id] ?? h.anchor)) }));
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  // Parallax and scroll state.
  const pt = { x: 0, y: 0 }, par = { x: 0, y: 0 };
  let scroll = 0;
  let visible = o.isVisible();
  const facts = host.querySelector<HTMLElement>(".room-facts");
  // The room settles toward the visitor as the opening dissolves: 0 is home, 1 is pulled back.
  const intro = { dolly: o.staticMode || document.documentElement.dataset.intro !== "running" ? 0 : 1 };
  const apply = () => {
    const amt = focusId ? 0.25 : 1;
    // Cut pointer parallax to ~1/3 (max 2.5 cm x, 1 cm y, 0.7 deg yaw).
    const offX = par.x * 0.025 * amt, offY = par.y * 0.01 * amt;
    const px = rig.px + offX, py = rig.py + offY - scroll * 0.1;
    const tx = rig.tx + (NB_TARGET[0] - rig.tx) * scroll * 0.9, ty = rig.ty + (NB_TARGET[1] - rig.ty) * scroll * 0.9, tz = rig.tz + (NB_TARGET[2] - rig.tz) * scroll * 0.9;
    const yaw = par.x * 0.0122 * amt; // 0.7 degrees
    const dx = tx - px, dz = tz - rig.pz, c = Math.cos(yaw), s = Math.sin(yaw);
    const back = intro.dolly * 0.55;
    camera.position.set(px, py + back * 0.1, rig.pz + back);
    camera.lookAt(px + dx * c + dz * s, ty, rig.pz - dx * s + dz * c);
    if (camera.fov !== rig.fov) { camera.fov = rig.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    // Subtle camera-coupled parallax on the frosted hero facts panel (zero React state).
    if (facts) facts.style.transform = "translate3d(" + (par.x * 3 * amt).toFixed(2) + "px," + (-par.y * 1.5 * amt).toFixed(2) + "px,0)";
  };

  // Idle life: fans, RGB travelling waves (copper/violet/teal/magenta), hang tag sway, screens, backdrop.
  const TAG_AMP = (2 * Math.PI) / 180;
  const TAG_OMEGA = (Math.PI * 2) / 3.5;
  let hintClock = 0;
  let pcTimer = 6;
  let t = 0;
  let isGliding = false;
  let scrollBusyUntil = 0;
  const idle = (dt: number) => {
    t += dt;
    if (wake < 1 && document.documentElement.dataset.intro !== "running") { wake = Math.min(1, wake + dt / 2); setWake(wake * wake); }
    const amt = focusId ? 0.25 : 1;
    win.update(dt, t, par.x * 0.025 * amt, par.y * 0.01 * amt);
    if (o.lowPower) return;
    const spin = rgbLight.update(dt) * dt * 0.35 * Math.PI * 2;
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i];
      if (f.axis === "y") f.obj.rotation.y -= spin;
      else f.obj.rotation.z -= spin;
    }
    if (ipadShader && ipadTexs.length === 3) {
      const idx = Math.floor(t / IPAD_HOLD_S) % ipadTexs.length;
      const next = (idx + 1) % ipadTexs.length;
      const local = t % IPAD_HOLD_S;
      const mixLin = local > IPAD_HOLD_S - IPAD_FADE_S ? (local - (IPAD_HOLD_S - IPAD_FADE_S)) / IPAD_FADE_S : 0;
      const mix = mixLin * mixLin * (3 - 2 * mixLin);
      ipadShader.uniforms.uA.value = ipadTexs[idx];
      ipadShader.uniforms.uB.value = ipadTexs[next];
      ipadShader.uniforms.uMix.value = mix;
    }
    for (let i = 0; i < tags.length; i++) {
      const tg = tags[i];
      tg.obj.rotation.z = tg.baseZ + Math.sin(t * TAG_OMEGA + tg.phase) * TAG_AMP;
    }
    // One sentence at a time: 1.1 s in, a hold, 1.1 s out, then the next. Texture work happens while it is invisible.
    const busy = isGliding || performance.now() < scrollBusyUntil;
    hintClock += dt;
    if (hintClock >= 6.4 && !busy) { hintClock = 0; hint = (hint + 1) % HINTS.length; drawHint(); hintTex.needsUpdate = true; }
    const fade = Math.max(0, Math.min(1, hintClock / 1.1, (6.2 - hintClock) / 1.1));
    monitorShader.uniforms.uFade.value = fade * fade * (3 - 2 * fade);
    pcTimer -= dt;
    if (!busy && pcTimer <= 0) {
      pcTimer = 6 + Math.random() * 3;
      cpuTemp = 36 + Math.floor(Math.random() * 9);
      drawPcScreen(); pcScreenTex.needsUpdate = true;
    }
  };

  // Sizing.
  const resize = () => {
    W = Math.max(1, host.clientWidth); H = Math.max(1, host.clientHeight);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    // Phones pack more pixels per inch, so 2x there costs the same as 1x on a laptop and is what makes it sharp.
    const dpr = Math.min(window.devicePixelRatio || 1, o.lowPower ? 1 : o.small ? 2 : 1.5, dprCap);
    if (renderer && (W !== bufferW || H !== bufferH || dpr !== bufferDpr)) {
      renderer.setDrawingBufferSize(W, H, dpr);
      bufferW = W; bufferH = H; bufferDpr = dpr;
    }
    if (!focusId) { gsap.killTweensOf(rig); Object.assign(rig, toRig(homeCam())); }
    else { gsap.killTweensOf(rig); Object.assign(rig, toRig(camFor(focusId))); }
    apply(); invalidate();
  };

  // Render loop (live) or single frames (static).
  let raf = 0, last = 0, started = false, disposed = false, pending = 0, dirty = true, prepared = false;
  let refresh = 1000 / 60, seenAt = 0, activeUntil = 0, slow = 0;
  /** Something the visitor did: draw at full rate for a while. */
  const stir = (ms = 1600) => { activeUntil = Math.max(activeUntil, performance.now() + ms); };
  const draw = () => {
    if (dirty) apply();
    dirty = false;
    const firstRender = started ? 0 : performance.now();
    renderer?.render(scene, camera);
    if (firstRender) performance.measure("room:first-render", { start: firstRender });
    if (!started) { started = true; performance.mark("room:first-frame"); progress(1); emit("room:ready"); if (renderer) host.dataset.ready = "1"; }
  };
  const run = (now: number) => {
    raf = 0;
    if (disposed || !live || !visible || !o.isVisible() || document.hidden) return;
    // Full display rate (every other frame on very fast panels) while anything responds to the visitor, 30 fps when
    // the room is only breathing. This is what keeps the GPU quiet with the page left open.
    if (seenAt) refresh += (Math.min(40, now - seenAt) - refresh) * 0.05;
    if (o.small && seenAt && now < activeUntil) {
      // A phone that stays under about 40 fps for a second and a half of real interaction gets fewer pixels, not less room.
      slow = Math.max(0, slow + (now - seenAt > 25 ? now - seenAt : -(now - seenAt)));
      if (slow > 1500 && dprCap > 1) { dprCap = Math.max(1, dprCap - 0.5); slow = 0; resize(); }
    }
    seenAt = now;
    const awake = isGliding || intro.dolly > 0 || now < activeUntil;
    // A phone scrolling past gets the page first: the room keeps 30 fps and the scroll keeps everything else.
    const passing = o.small && now < scrollBusyUntil;
    const budget = awake && !passing ? (refresh < 6.5 ? refresh * 2 : refresh) : 1000 / 30;
    if (last && now - last < budget - refresh * 0.5) { raf = requestAnimationFrame(run); return; }
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const k = 1 - Math.exp(-dt / 0.24); // ~600 ms settle damping
    const moving = Math.abs(pt.x - par.x) + Math.abs(pt.y - par.y) > .002;
    if (moving) { par.x += (pt.x - par.x) * k; par.y += (pt.y - par.y) * k; dirty = true; }
    idle(dt);
    draw();
    raf = requestAnimationFrame(run);
  };
  if (process.env.NODE_ENV !== "production" || location.search.includes("roomdebug")) (window as unknown as { __room?: object }).__room = { scene, camera, THREE };
  const live = !!renderer && !o.staticMode;
  const sync = () => { if (prepared && live && visible && !document.hidden && !raf && !disposed) { last = 0; seenAt = 0; raf = requestAnimationFrame(run); } };
  /** Static mode (and no-WebGL): draw one frame when something changed. */
  function invalidate() {
    dirty = true;
    if (live) { sync(); return; }
    if (!prepared || pending || disposed || !o.isVisible() || document.hidden) return;
    pending = requestAnimationFrame(() => { pending = 0; draw(); });
  }

  // Camera moves along an eased slight arc (~1.4 s, power3.inOut) in and back out.
  const arcTween = { p: 0 };
  const flyRig = (c: Cam, dur: number, done?: () => void, ease = "power3.inOut") => {
    gsap.killTweensOf(rig);
    gsap.killTweensOf(arcTween);
    if (dur <= 0) { isGliding = false; Object.assign(rig, toRig(c)); apply(); invalidate(); done?.(); return; }
    const start = { ...rig };
    const end = toRig(c);
    const dist = Math.hypot(end.px - start.px, end.py - start.py, end.pz - start.pz);
    const liftY = Math.min(0.14, dist * 0.06);
    const pullZ = Math.min(0.18, dist * 0.05);
    arcTween.p = 0;
    isGliding = true;
    gsap.to(arcTween, {
      p: 1,
      duration: dur,
      ease,
      onUpdate: () => {
        const p = arcTween.p;
        const arc = Math.sin(Math.PI * p);
        rig.px = start.px + (end.px - start.px) * p;
        rig.py = start.py + (end.py - start.py) * p + arc * liftY;
        rig.pz = start.pz + (end.pz - start.pz) * p + arc * pullZ;
        rig.tx = start.tx + (end.tx - start.tx) * p;
        rig.ty = start.ty + (end.ty - start.ty) * p;
        rig.tz = start.tz + (end.tz - start.tz) * p;
        rig.fov = start.fov + (end.fov - start.fov) * p;
        invalidate();
      },
      onComplete: () => { isGliding = false; Object.assign(rig, end); invalidate(); done?.(); },
    });
  };
  const still = o.staticMode;
  const flyTo = (id: RoomHotspotId | null, onDone?: () => void) => {
    const h = id ? ROOM_HOTSPOTS.find(x => x.id === id)! : null;
    const prev = focusId;
    focusId = id;
    // Dives accelerate into the object and hand their speed to the overlay that takes over; everything else eases both ends.
    const dive = id === "notebook" || id === "monitor";
    const dur = still ? 0 : dive ? 1.75 : id === null ? 2 : prev ? 1.6 : 1.9;
    const ease = dive ? "power2.in" : "power3.inOut";
    const need = h && phoneMode() ? (h.phoneFrame ?? "phone") : null;
    if (need && !prev && need !== frame) {
      // Phone: pan to the right framing first (450 ms), then fly to the object.
      frame = need;
      flyRig(homeCam(), still ? 0 : 0.45, () => flyRig(camFor(id), dur, onDone, ease));
    } else flyRig(camFor(id), dur, onDone, ease);
  };
  const panTo = (f: "phone" | "phoneRight") => {
    if (focusId || f === frame) return;
    frame = f;
    flyRig(homeCam(), still ? 0 : 0.45);
  };

  // Picking and pointer.
  const hsOf = (n: THREE.Object3D | null): RoomHotspotId | null => { for (let p = n; p; p = p.parent) if (p.userData.hs) return p.userData.hs as RoomHotspotId; return null; };
  const pick = (e: { clientX: number; clientY: number }, exact = false) => {
    const r = o.canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    let best: RoomHotspotId | null = null, near = Infinity;
    for (const p of picks) {
      const hit = ray.ray.intersectBox(p.box, tmpHit);
      const d = hit ? hit.distanceTo(ray.ray.origin) : Infinity;
      if (d < near) { near = d; best = p.id; }
    }
    if (best || !exact) return best;
    // Only a click on empty space pays for a true raycast, to tell the window from the wall beside it.
    ray.far = 60;
    const hit = ray.intersectObjects(solid, false)[0];
    return hit ? hsOf(hit.object) : null;
  };
  const tmpHit = new THREE.Vector3();
  let hovered: RoomHotspotId | null = null;
  const hoverSaved = new Map<THREE.MeshStandardMaterial | THREE.MeshBasicMaterial, { col?: THREE.Color; em?: THREE.Color; emI?: number }>();
  const restoreHover = () => {
    hoverSaved.forEach((sv, mat) => {
      if (sv.col && mat.color) mat.color.copy(sv.col);
      if (sv.em && (mat as THREE.MeshStandardMaterial).emissive) (mat as THREE.MeshStandardMaterial).emissive.copy(sv.em);
      if (typeof sv.emI === "number" && (mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) (mat as THREE.MeshStandardMaterial).emissiveIntensity = sv.emI;
    });
    hoverSaved.clear();
  };
  const setHover = (id: RoomHotspotId | null) => {
    if (id === hovered) return;
    restoreHover();
    hovered = id;
    o.canvas.style.cursor = id ? "pointer" : "";
    if (id && id !== "window") {
      // Subtle 6% brighten on hovered object's non-shared materials (no outlines).
      scene.traverseVisible(n => {
        if (hsOf(n) !== id) return;
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach(m => {
          if (!m || m.name.startsWith("Room baked") || (m as THREE.ShaderMaterial).isShaderMaterial || m.name.startsWith("led_")) return;
          const sm = m as THREE.MeshStandardMaterial;
          if (!sm.color || hoverSaved.has(sm)) return;
          hoverSaved.set(sm, {
            col: sm.color.clone(),
            em: sm.emissive ? sm.emissive.clone() : undefined,
            emI: typeof sm.emissiveIntensity === "number" ? sm.emissiveIntensity : undefined,
          });
          sm.color.multiplyScalar(1.06);
          if (sm.emissive && typeof sm.emissiveIntensity === "number" && sm.emissiveIntensity > 0) {
            sm.emissiveIntensity *= 1.06;
          }
        });
      });
    }
    invalidate();
  };
  let down: { x: number; y: number } | null = null;
  // At most one hover test per frame, however fast the mouse reports.
  let hoverFrame = 0, hoverAt = { clientX: 0, clientY: 0 };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || focusId) return;
    hoverAt = { clientX: e.clientX, clientY: e.clientY };
    hoverFrame ||= requestAnimationFrame(() => { hoverFrame = 0; if (!disposed) setHover(pick(hoverAt)); });
  };
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if (phoneMode() && !focusId && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { panTo(dx < 0 ? "phoneRight" : "phone"); return; }
    if (Math.abs(dx) + Math.abs(dy) > 10) return;
    const id = pick(e, true);
    if (id) o.onPick(id);
    else if (focusId) o.onHome?.();
  };
  const onWinMove = (e: PointerEvent) => {
    if (!o.isVisible() || document.hidden) return;
    stir();
    pt.x = (e.clientX / innerWidth) * 2 - 1; pt.y = -((e.clientY / innerHeight) * 2 - 1); sync();
  };
  const onVis = () => { if (live) sync(); else invalidate(); };
  o.canvas.addEventListener("pointermove", onMove);
  o.canvas.addEventListener("pointerdown", onDown);
  o.canvas.addEventListener("pointerup", onUp);
  const onLeave = () => setHover(null);
  o.canvas.addEventListener("pointerleave", onLeave);
  if (!o.staticMode) window.addEventListener("pointermove", onWinMove, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  const onOpen = () => { gsap.to(intro, { dolly: 0, duration: 3.2, ease: "power3.out", onUpdate: invalidate }); };
  window.addEventListener("intro:exit", onOpen, { once: true });
  const ro = new ResizeObserver(resize);
  /** Release everything. Also runs if the hero unmounts halfway through loading. */
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    delete host.dataset.ready;
    o.canvas.removeEventListener("webglcontextlost", onLost);
    o.canvas.removeEventListener("pointerleave", onLeave);
    gsap.killTweensOf(arcTween);
    ipadTexs.forEach(x => x.dispose());
    cancelAnimationFrame(raf); cancelAnimationFrame(pending);
    gsap.killTweensOf(rig);
    ro.disconnect();
    o.canvas.removeEventListener("pointermove", onMove);
    o.canvas.removeEventListener("pointerdown", onDown);
    o.canvas.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointermove", onWinMove);
    window.removeEventListener("intro:exit", onOpen);
    gsap.killTweensOf(intro); cancelAnimationFrame(hoverFrame);
    document.removeEventListener("visibilitychange", onVis);
    win.dispose();
    disposeTree(scene);
    monitorTex.dispose(); hintTex.dispose(); monitorShader.dispose();
    pcScreenTex.dispose();
    renderer?.dispose();
    renderer?.forceContextLoss();
  };
  o.signal.addEventListener("abort", dispose, { once: true });

  // Place shelf and desk props per backlog 1, 2, 10 (desk cone & thread removed).
  const box = new THREE.Box3();
  let nbBox: THREE.Box3 | null = null;
  const layout = () => {
    if (shell?.name === "room") {
      const up = shell.getObjectByName("UpperShelf"), lo = shell.getObjectByName("LowerShelf"), dk = shell.getObjectByName("StandingDesk");
      if (up) shelfTop = box.setFromObject(up).max.y;
      if (lo) shelfLowerTop = box.setFromObject(lo).max.y;
      if (dk) {
        box.setFromObject(dk);
        deskTop = box.max.y;
        deskEdge.x = box.min.x; deskEdge.z = box.max.z;
        // High-definition 2048x2048 walnut PBR desktop overlay; also covers stale baked prop shadow marks.
        const prevWalnut = scene.getObjectByName("walnut_desk_top") as THREE.Mesh | undefined;
        if (prevWalnut) { prevWalnut.removeFromParent(); disposeTree(prevWalnut); }
        const deskW = box.max.x - box.min.x, deskD = box.max.z - box.min.z;
        const dCx = (box.min.x + box.max.x) / 2, dCz = (box.min.z + box.max.z) / 2;
        const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
        const wLoader = new THREE.TextureLoader();
        const wAlbedo = wLoader.load(`/room/walnut-albedo-${o.small ? 1024 : 2048}.webp`, () => invalidate());
        const wNormal = wLoader.load(`/room/walnut-normal-${o.small ? 1024 : 2048}.webp`, () => invalidate());
        const wRough = wLoader.load(`/room/walnut-rough-${o.small ? 1024 : 2048}.webp`, () => invalidate());
        wAlbedo.colorSpace = THREE.SRGBColorSpace;
        wNormal.colorSpace = THREE.NoColorSpace;
        wRough.colorSpace = THREE.NoColorSpace;
        [wAlbedo, wNormal, wRough].forEach(tx => {
          tx.anisotropy = maxAniso;
          tx.generateMipmaps = true;
          tx.minFilter = THREE.LinearMipmapLinearFilter;
          tx.magFilter = THREE.LinearFilter;
          tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
        });
        const walnutMat = new THREE.MeshPhysicalMaterial({
          map: wAlbedo,
          normalMap: wNormal,
          normalScale: new THREE.Vector2(0.75, 0.75),
          roughnessMap: wRough,
          roughness: 1.0,
          metalness: 0.03,
          clearcoat: 0.34,
          clearcoatRoughness: 0.24,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        walnutMat.name = "walnut_desk_top";
        const walnutMesh = new THREE.Mesh(new THREE.PlaneGeometry(deskW - 0.002, deskD - 0.002), walnutMat);
        walnutMesh.name = "walnut_desk_top";
        walnutMesh.rotation.x = -Math.PI / 2;
        walnutMesh.position.set(dCx, deskTop + 0.00018, dCz);
        walnutMesh.renderOrder = 0;
        scene.add(walnutMesh);
      }

      // Move Puzzled display to the left side of the lower shelf, clear of the TotalTex hang tags.
      const shellPuzzled = shell.getObjectByName("obj_puzzled");
      if (shellPuzzled && pieces.puzzled) shellPuzzled.visible = false;
      const puzzled = pieces.puzzled ?? shellPuzzled;
      if (puzzled) {
        puzzled.updateMatrixWorld(true);
        box.setFromObject(puzzled);
        puzzled.position.x += PUZZLED_SHELF_POS.x - (box.min.x + box.max.x) / 2;
        puzzled.position.y += shelfLowerTop - box.min.y;
        puzzled.position.z += PUZZLED_SHELF_POS.z - (box.min.z + box.max.z) / 2;
      }

      // Hide legacy tablet when ipad.glb is loaded; otherwise keep it on the lower shelf right.
      const tablet = shell.getObjectByName("obj_fittrack") ?? shell.getObjectByName("fittrack");
      if (tablet) {
        if (pieces.ipad) {
          tablet.visible = false;
        } else {
          if (!tablet.userData.moved) { tablet.userData.moved = true; tablet.rotation.y += TABLET_SHELF_POS.rotY; }
          tablet.updateMatrixWorld(true);
          box.setFromObject(tablet);
          tablet.position.x += TABLET_SHELF_POS.x - (box.min.x + box.max.x) / 2;
          tablet.position.y += shelfLowerTop - box.min.y;
          tablet.position.z += TABLET_SHELF_POS.z - (box.min.z + box.max.z) / 2;
        }
      }
    }

    // Seat FitTrack iPad Pro on stand flush on the lower shelf right side.
    if (pieces.ipad) {
      pieces.ipad.rotation.set(0, TABLET_SHELF_POS.rotY, 0);
      pieces.ipad.position.set(0, 0, 0);
      pieces.ipad.updateMatrixWorld(true);
      box.setFromObject(pieces.ipad);
      pieces.ipad.position.set(
        TABLET_SHELF_POS.x - (box.min.x + box.max.x) / 2,
        shelfLowerTop - box.min.y,
        TABLET_SHELF_POS.z - (box.min.z + box.max.z) / 2
      );
      pieces.ipad.userData.hs = "fittrack";
    }

    // E92 moved to desk left, front wheels steered 18 deg, seated strictly on wheel min.y so tyres touch deskTop.
    if (pieces.e92) {
      pieces.e92.scale.setScalar(1);
      pieces.e92.rotation.set(0, 0, 0);
      pieces.e92.position.set(0, 0, 0);
      pieces.e92.updateMatrixWorld(true);
      box.setFromObject(pieces.e92);
      const len = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      pieces.e92.scale.setScalar(len > 1 ? E92_DESK_POS.scaleMul / 18 : E92_DESK_POS.scaleMul);
      pieces.e92.rotation.set(0, len > 1 ? E92_DESK_POS.rotY : -2.3, 0);
      ["wheel_fl", "wheel_fr"].forEach(wn => {
        const w = pieces.e92!.getObjectByName(wn);
        if (w) {
          if (typeof w.userData.baseRotY !== "number") w.userData.baseRotY = w.rotation.y;
          w.rotation.y = (w.userData.baseRotY as number) + E92_DESK_POS.steerRad;
        }
      });
      pieces.e92.updateMatrixWorld(true);
      box.setFromObject(pieces.e92);
      // Compute actual lowest world-space tyre vertex Y (not AABB corners, which float when steered/cambered).
      let minY = Infinity;
      ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"].forEach(wn => {
        const w = pieces.e92!.getObjectByName(wn);
        if (w) {
          const wy = minWorldVertexY(w);
          if (wy < minY) minY = wy;
        }
      });
      if (!Number.isFinite(minY)) minY = box.min.y;
      const seatedY = deskTop + 0.00018;
      pieces.e92.position.set(
        E92_DESK_POS.x - (box.min.x + box.max.x) / 2,
        seatedY - minY,
        E92_DESK_POS.z - (box.min.z + box.max.z) / 2
      );
      pieces.e92.updateMatrixWorld(true);
      // Baked soft AO contact shadow rendered from the E92 silhouette plus dark tyre contact patches.
      const prevSh = scene.getObjectByName("e92_contact_shadow") as THREE.Mesh | undefined;
      if (prevSh) { prevSh.removeFromParent(); disposeTree(prevSh); }
      const shData = buildE92ShadowTexture(pieces.e92, seatedY);
      const shMat = new THREE.MeshBasicMaterial({
        map: shData.tex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const shPlane = new THREE.Mesh(new THREE.PlaneGeometry(shData.w, shData.l), shMat);
      shPlane.name = "e92_contact_shadow";
      shPlane.rotation.order = "YXZ";
      shPlane.rotation.y = pieces.e92.rotation.y;
      shPlane.rotation.x = -Math.PI / 2;
      const cosR = Math.cos(pieces.e92.rotation.y), sinR = Math.sin(pieces.e92.rotation.y);
      shPlane.position.set(
        pieces.e92.position.x + shData.cx * cosR + shData.cz * sinR,
        seatedY + 0.00025,
        pieces.e92.position.z - shData.cx * sinR + shData.cz * cosR
      );
      shPlane.renderOrder = 1;
      scene.add(shPlane);
      // Polished BBS wheels, chrome and clear-coated paint need something to reflect: a small PMREM studio
      // environment applied only to the car (the baked room keeps its own lighting). Built once, 256 px.
      if (renderer) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        pieces.e92.traverse(obj => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
            const std = m as THREE.MeshStandardMaterial;
            if (!std.isMeshStandardMaterial || std.name === "angel_eyes") continue;
            std.envMap = envTex;
            // Mirror-polished parts (wheels, chrome) reflect fully; paint and trim only a little so Bernina Grey stays grey.
            std.envMapIntensity = std.metalness > 0.6 && std.roughness < 0.12 ? 1.1 : 0.28;
            std.needsUpdate = true;
          }
        });
      }
    }

    // Deskkit replacements: mat, keyboard, mouse, chair, plant.
    let matTop = deskTop;
    const dkKit = pieces.deskkit;
    if (dkKit) {
      const matNode = dkKit.getObjectByName("mat");
      if (matNode) {
        matNode.position.set(0, 0, 0); matNode.updateMatrixWorld(true);
        box.setFromObject(matNode);
        matNode.position.set(MAT_DESK_POS.x - (box.min.x + box.max.x) / 2, deskTop - box.min.y + 0.0005, MAT_DESK_POS.z - (box.min.z + box.max.z) / 2);
        matNode.updateMatrixWorld(true);
        matTop = box.setFromObject(matNode).max.y;
      }
      const kbNode = dkKit.getObjectByName("keyboard");
      if (kbNode) {
        kbNode.position.set(0, 0, 0); kbNode.updateMatrixWorld(true);
        box.setFromObject(kbNode);
        kbNode.position.set(KB_DESK_POS.x - (box.min.x + box.max.x) / 2, matTop - box.min.y, KB_DESK_POS.z - (box.min.z + box.max.z) / 2);
      }
      const mouseNode = dkKit.getObjectByName("mouse");
      if (mouseNode) {
        mouseNode.position.set(0, 0, 0); mouseNode.updateMatrixWorld(true);
        box.setFromObject(mouseNode);
        mouseNode.position.set(MOUSE_DESK_POS.x - (box.min.x + box.max.x) / 2, matTop - box.min.y, MOUSE_DESK_POS.z - (box.min.z + box.max.z) / 2);
      }
      const oldChair = shell?.getObjectByName("GamingChair");
      const chairNode = dkKit.getObjectByName("chair");
      if (chairNode) {
        let cx = -0.35, cz = 1.0;
        if (oldChair) {
          oldChair.updateMatrixWorld(true);
          const ob = box.setFromObject(oldChair);
          cx = (ob.min.x + ob.max.x) / 2; cz = (ob.min.z + ob.max.z) / 2;
          oldChair.visible = false;
        }
        chairNode.position.set(0, 0, 0); chairNode.updateMatrixWorld(true);
        box.setFromObject(chairNode);
        chairNode.position.set(cx - (box.min.x + box.max.x) / 2, -box.min.y, cz - (box.min.z + box.max.z) / 2);
      }
      // Position the real TotalTex 2027 hardcover notebook from deskkit v2 on top of the mat.
      const nbNode = dkKit.getObjectByName("notebook");
      if (nbNode) {
        nbNode.userData.hs = "notebook";
        nbNode.position.set(0, 0, 0); nbNode.updateMatrixWorld(true);
        box.setFromObject(nbNode);
        nbNode.position.set(NOTEBOOK_DESK_POS.x - (box.min.x + box.max.x) / 2, matTop - box.min.y, NOTEBOOK_DESK_POS.z - (box.min.z + box.max.z) / 2);
        nbNode.updateMatrixWorld(true);
        nbBox = new THREE.Box3().setFromObject(nbNode);
      }
      const oldPlant = shell?.getObjectByName("WindowPlant");
      const plantNode = dkKit.getObjectByName("plant");
      if (plantNode) {
        let px = -1.75, pz = 0.5;
        if (oldPlant) {
          oldPlant.updateMatrixWorld(true);
          const ob = box.setFromObject(oldPlant);
          px = (ob.min.x + ob.max.x) / 2; pz = (ob.min.z + ob.max.z) / 2;
          oldPlant.visible = false;
        }
        plantNode.position.set(0, 0, 0); plantNode.updateMatrixWorld(true);
        box.setFromObject(plantNode);
        plantNode.position.set(px - (box.min.x + box.max.x) / 2, -box.min.y, pz - (box.min.z + box.max.z) / 2);
      }
    }

    if (pieces.totaltex) {
      pieces.totaltex.position.set(TOTALTEX_SHELF_POS.x, 0, TOTALTEX_SHELF_POS.z);
      pieces.totaltex.updateMatrixWorld(true);
      box.setFromObject(pieces.totaltex);
      pieces.totaltex.position.y += shelfLowerTop - box.min.y;
    }
    if (pieces.shelfprops) {
      pieces.shelfprops.position.set(0.55, 0, 0.13);
      pieces.shelfprops.updateMatrixWorld(true);
      box.setFromObject(pieces.shelfprops);
      pieces.shelfprops.position.y += shelfTop - box.min.y;
    }
    if (pieces.pc) pieces.pc.position.set(1.6, deskTop, 0.3);
    if (pieces.notebook) {
      pieces.notebook.position.set(NOTEBOOK_DESK_POS.x, matTop, NOTEBOOK_DESK_POS.z);
    }

    // Light bar on the monitor top edge, spot aimed at the keyboard/mat, additive pool on the mat (backlog 18).
    const monNode = shell?.getObjectByName("obj_monitor") ?? shell?.getObjectByName("MonitorMesh");
    if (monNode && pieces.lightbar) {
      monNode.updateMatrixWorld(true);
      box.setFromObject(monNode);
      pieces.lightbar.position.set((box.min.x + box.max.x) / 2, box.max.y, (box.min.z + box.max.z) / 2);
      pieces.lightbar.updateMatrixWorld(true);
      barSpot.position.set(pieces.lightbar.position.x, box.max.y - 0.03, pieces.lightbar.position.z + 0.07);
    }
    barSpot.target.position.set(MAT_DESK_POS.x - 0.05, matTop, MAT_DESK_POS.z + 0.05);
    barSpot.target.updateMatrixWorld(true);
    pool.position.set(MAT_DESK_POS.x, matTop + 0.0015, MAT_DESK_POS.z);
    pool.visible = Boolean(pieces.lightbar);
    barSpot.visible = Boolean(pieces.lightbar);
    setWake(wake * wake);

    // Angel eyes: bright white emissive plus a tiny additive halo sprite per ring (no bloom pass).
    if (pieces.e92) {
      const e = pieces.e92;
      e.getObjectByName("angel_halos")?.removeFromParent();
      const halos = new THREE.Group(); halos.name = "angel_halos";
      e.updateMatrixWorld(true);
      const ws = e.getWorldScale(new THREE.Vector3()).x || 1;
      e.traverse(n => {
        if (!/^angel_eyes/.test(n.name)) return;
        const ms = [(n as THREE.Mesh).material].flat().filter(Boolean) as THREE.MeshStandardMaterial[];
        ms.forEach(m => { m.toneMapped = false; m.color?.set(0xffffff); if (m.emissive) { m.emissive.set(0xffffff); m.emissiveIntensity = 6; } });
        box.setFromObject(n);
        if (box.isEmpty()) return;
        const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
        // In e92 v5 all 4 rings are joined into one angel_eyes mesh; emit two balanced halos (left & right).
        const addHalo = (worldPt: THREE.Vector3, dia: number) => {
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.85 }));
          sp.scale.setScalar(dia / ws);
          halos.add(sp); sp.position.copy(e.worldToLocal(worldPt));
        };
        const span = Math.max(sz.x, sz.z);
        if (span > sz.y * 2.5) {
          const lbox = new THREE.Box3();
          e.updateMatrixWorld(true);
          const geo = (n as THREE.Mesh).geometry;
          if (geo) {
            geo.computeBoundingBox();
            if (geo.boundingBox) lbox.copy(geo.boundingBox);
          }
          if (!lbox.isEmpty()) {
            const lc = lbox.getCenter(new THREE.Vector3()), ls = lbox.getSize(new THREE.Vector3());
            const pL = new THREE.Vector3(lbox.min.x + ls.x * 0.18, lc.y, lc.z).applyMatrix4(n.matrixWorld);
            const pR = new THREE.Vector3(lbox.max.x - ls.x * 0.18, lc.y, lc.z).applyMatrix4(n.matrixWorld);
            const mid = pL.clone().add(pR).multiplyScalar(0.5); // before addHalo, which moves both points into the car's space
            addHalo(pL, Math.max(sz.y * 4.2, 0.07));
            addHalo(pR, Math.max(sz.y * 4.2, 0.07));
            // The lamps light the desk ahead of the car: one soft pool, laid flat, no extra light source.
            const ahead = mid.clone().sub(box.setFromObject(e).getCenter(new THREE.Vector3())).setY(0).normalize();
            const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.4), new THREE.MeshBasicMaterial({ map: haloTex, color: 0xffe9cf, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
              // Light stops where the wood does.
              clippingPlanes: [new THREE.Plane(new THREE.Vector3(1, 0, 0), -deskEdge.x), new THREE.Plane(new THREE.Vector3(0, 0, -1), deskEdge.z)] }));
            beam.name = "headlight_pool"; beam.renderOrder = 2;
            beam.rotation.order = "YXZ"; beam.rotation.set(-Math.PI / 2, Math.atan2(ahead.x, ahead.z), 0);
            beam.position.set(mid.x + ahead.x * 0.1, deskTop + 0.0012, mid.z + ahead.z * 0.1);
            scene.add(beam);
          } else {
            addHalo(c, Math.max(sz.x, sz.y, sz.z) * 0.9);
          }
        } else {
          addHalo(c, Math.max(sz.x, sz.y, sz.z) * 2.2);
        }
      });
      e.add(halos);
    }

    // Apply v2 hotspot anchor & camera overrides matching the new object positions.
    (Object.entries(V2_HOTSPOT_ANCHORS) as [RoomHotspotId, Vec3][]).forEach(([id, pos]) => {
      const hs = HS.find(v => v.h.id === id);
      if (hs) hs.anchor.set(pos[0], pos[1], pos[2]);
    });
    (Object.entries(V2_CAMERA_OVERRIDES) as [RoomHotspotId, RoomCamera][]).forEach(([id, cam]) => {
      camOverride[id] = cam;
    });
  };

  /** Swap a loaded GLB into the scene (room shell or an optional prop). */
  const install = (name: string, root: THREE.Object3D) => {
    root.name = name === "room" ? "room" : name;
    const ids = ROOM_HOTSPOTS.map(x => x.id as string);
    // Shell nodes replaced by deskkit v2 (deskkit/report-v2.md).
    const HIDE_SHELL = new Set([
      "DeskAccessories", "DeskAccessoriesMesh",
      "DeskLamp", "DeskLampMesh", "Desk diffuser",
      "GamingChair", "GamingChairMesh",
      "WindowPlant", "WindowPlantMesh",
    ]);
    root.traverse(n => {
      if (name === "room" && HIDE_SHELL.has(n.name)) { n.visible = false; return; }
      const id = ids.find(i => n.name === i || n.name === "obj_" + i);
      if (id) n.userData.hs = id;
      const hs = n.name.startsWith("hs_") ? n.name.slice(3) : "";
      const cam = n.name.startsWith("cam_") ? n.name.slice(4) : "";
      if (hs) { const x = HS.find(v => v.h.id === hs); if (x) n.getWorldPosition(x.anchor); }
      if (cam && ids.includes(cam)) {
        const base = ROOM_HOTSPOTS.find(x => x.id === cam)!.camera;
        const p = n.getWorldPosition(new THREE.Vector3()), d = n.getWorldDirection(new THREE.Vector3()).negate();
        const dist = new THREE.Vector3(...base.pos).distanceTo(new THREE.Vector3(...base.target));
        camOverride[cam as RoomHotspotId] = { fov: base.fov, pos: [p.x, p.y, p.z], target: [p.x + d.x * dist, p.y + d.y * dist, p.z + d.z * dist] };
      }
      const m = (n as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m?.isMaterial) {
        // Transmission makes three render every opaque object a second time into its own buffer, each frame, and compile
        // every shader twice. Clear-coated alpha glass looks the same at this size and costs one draw.
        const glass = m as unknown as THREE.MeshPhysicalMaterial;
        if (glass.transmission > 0) {
          glass.opacity = Math.min(glass.opacity, 1 - glass.transmission * 0.72);
          glass.transmission = 0; glass.thickness = 0; glass.transparent = true; glass.depthWrite = false;
        }
        if (m.name.startsWith("Room baked")) {
          m.toneMapped = false;
          // Three clamps this during upload after the renderer has warmed up.
          if (m.map) m.map.anisotropy = renderer ? 8 : 1;
        }
        if (m.name.startsWith("screen_")) {
          m.userData.glb = true;
          // Meshopt pruning drops UVs when a screen has no baked texture. Restore its local XY projection.
          const geometry = (n as THREE.Mesh).geometry;
          if (geometry && !geometry.hasAttribute("uv")) {
            const position = geometry.getAttribute("position");
            geometry.computeBoundingBox();
            const { min, max } = geometry.boundingBox!;
            const uv = new Float32Array(position.count * 2);
            for (let i = 0; i < position.count; i++) {
              uv[i * 2] = (position.getX(i) - min.x) / (max.x - min.x || 1);
              uv[i * 2 + 1] = (position.getY(i) - min.y) / (max.y - min.y || 1);
            }
            geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
          }
        }
      }
    });
    if (name === "room") {
      if (shell) { scene.remove(shell); disposeTree(shell); }
      shell = root;
    } else if (name === "totaltex") {
      // Lower shelf TotalTex product set; hide desk_cone and copper thread (backlog r4).
      root.userData.hs = "totaltex";
      root.getObjectByName("cone_copper")?.removeFromParent();
      root.getObjectByName("thread_tail")?.removeFromParent();
      root.getObjectByName("desk_cone")?.removeFromParent();
      root.position.set(0.65, shelfLowerTop, 0.14);
      const old = pieces.totaltex; if (old) { scene.remove(old); disposeTree(old); }
      pieces.totaltex = root;
    } else if (name === "shelfprops") {
      // Upper shelf achievements, hobbies and skills (totaltex/report-v4.md).
      root.position.set(0.55, shelfTop, 0.13);
      const old = pieces.shelfprops; if (old) { scene.remove(old); disposeTree(old); }
      pieces.shelfprops = root;
    } else if (name === "lightbar") {
      // Monitor top light bar: emissive strip is driven by setWake; never a hotspot.
      lbMats.length = 0;
      root.traverse(n => { const m = (n as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial && m.name === "lightbar" && !lbMats.includes(m)) { lbMats.push(m); m.emissive.set(0xf4f7fa); m.toneMapped = false; } });
      const old = pieces.lightbar; if (old) { scene.remove(old); disposeTree(old); }
      pieces.lightbar = root;
    } else if (name === "deskkit") {
      // Remove the greybox placeholder notebook now that deskkit v2 supplies the real TotalTex 2027 notebook.
      if (pieces.notebook) { scene.remove(pieces.notebook); disposeTree(pieces.notebook); pieces.notebook = undefined; }
      const old = pieces.deskkit; if (old) { scene.remove(old); disposeTree(old); }
      pieces.deskkit = root;
    } else {
      if (!root.userData.hs) root.userData.hs = name;
      const old = pieces[name]; if (old) { scene.remove(old); disposeTree(old); }
      pieces[name] = root;
    }
    scene.add(root);
    performance.mark("room:installed-" + name);
  };

  // Fetch in parallel, then parse and install one asset per yield to keep the poster responsive.
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  if (decodingRooms++ === 0 && MeshoptDecoder.supported) {
    try { setMeshoptWorkerCount(o.lowPower ? 1 : 2); } catch { /* Decode locally if blob workers are unavailable. */ }
  }
  const names = ["room", "totaltex", "shelfprops", "e92", "pc", "notebook", "deskkit", "lightbar", "ipad", "puzzled"].filter(has);
  const glbUrl = (name: string) => `/room/opt/${name}.glb`;
  const loads = names.map(name => fetch(glbUrl(name), { priority: o.lowPower ? "low" : "auto", signal: o.signal })
    .then(response => response.ok ? response.arrayBuffer() : null).catch(() => null));
  const backdrop = win.loadRealBackdrop(invalidate);
  for (const [index, name] of names.entries()) {
    try {
      const bytes = await loads[index];
      if (!bytes) continue;
      await yieldFrame();
      const parseStart = performance.now();
      const parsing = loader.parseAsync(bytes, "/room/opt/");
      performance.measure("room:gltf-submit", { start: parseStart });
      const g = await parsing;
      await yieldFrame();
      const installStart = performance.now();
      install(name, g.scene);
      performance.measure("room:gltf-install", { start: installStart });
      progress(0.3 + 0.65 * (index + 1) / names.length);
    } catch (error) { if (o.signal.aborted) throw error; /* One missing model never blocks the room. */ }
  }
  if (--decodingRooms === 0 && MeshoptDecoder.supported) setMeshoptWorkerCount(0);
  if (!shell) { shell = buildShell(); scene.add(shell); }
  layout();
  await yieldFrame();
  collect();
  await Promise.all([backdrop, applyScreens()]);
  await yieldFrame();
  // Everything that never moves becomes a few dozen draws instead of more than a thousand.
  const batched = await batchStatic(scene, n => isFan(n) || n === win.group || /^hang_tag_/.test(n.name) || n.name === "angel_halos", hsOf, yieldFrame);
  solid.length = 0;
  scene.traverseVisible(n => { const m = n as THREE.Mesh; if (m.isMesh && m.geometry.attributes.position.count && (!hsOf(m) || hsOf(m) === "window")) solid.push(m); });
  host.dataset.meshes = batched.before + ">" + batched.after;
  resize();
  if (renderer) {
    const meshes: THREE.Object3D[] = [];
    scene.traverseVisible(object => {
      const { material, geometry } = object as THREE.Mesh;
      if (!material || !geometry?.attributes.position?.count) return;
      meshes.push(object);
    });
    // Prepare small shader groups against the final lights, then upload textures separately.
    const batch = new THREE.Group();
    // Submitted together so the driver compiles them side by side; textures upload meanwhile.
    const compiling: Promise<unknown>[] = [];
    for (let i = 0; i < meshes.length; i += 8) {
      await yieldFrame();
      batch.children = meshes.slice(i, i + 8);
      const start = performance.now();
      compiling.push(renderer.compileAsync(batch, camera, scene));
      performance.measure("room:shader-submit", { start });
    }
    const textures = new Set(meshes.flatMap(object => {
      const material = (object as THREE.Mesh).material;
      return (Array.isArray(material) ? material : [material]).flatMap(materialTextures);
    }));
    // The shader only holds two of the iPad screens at a time; the third would otherwise decode on its first cross-fade.
    ipadTexs.forEach(texture => textures.add(texture));
    let queriedAnisotropy = false;
    // Query the anisotropy limit before the large backdrop strips queue GPU work.
    const uploadOrder = [...textures].sort((a, b) => b.anisotropy - a.anisotropy);
    for (const texture of uploadOrder) {
      if (!texture.image) continue;
      if (!queriedAnisotropy && texture.anisotropy > 1) {
        queriedAnisotropy = true;
        // A synchronous capability query can wait on earlier backdrop uploads.
        // Let the GPU drain that work before Three queries the limit.
        await waitForUploads(renderer.getContext(), yieldFrame);
        const start = performance.now();
        renderer.capabilities.getMaxAnisotropy();
        performance.measure("room:anisotropy", { start });
      }
      // Decode image elements before uploading them. The bitmap carries
      // orientation and alpha handling that GL would otherwise apply.
      if (texture.image instanceof HTMLImageElement && typeof createImageBitmap === "function") {
        try {
          const bitmap = await createImageBitmap(texture.image, {
            imageOrientation: texture.flipY ? "flipY" : "from-image",
            premultiplyAlpha: texture.premultiplyAlpha ? "premultiply" : "none",
            colorSpaceConversion: "none",
          });
          texture.image = bitmap;
          texture.flipY = false;
          texture.premultiplyAlpha = false;
          texture.needsUpdate = true;
          texture.addEventListener("dispose", () => bitmap.close());
        } catch { /* Keep the source image when bitmap decoding fails. */ }
      }
      if (typeof ImageBitmap === "function" && texture.image instanceof ImageBitmap && texture.image.width * texture.image.height > 2_097_152) {
        await uploadLargeTexture(renderer, texture, texture.image, yieldFrame);
        continue;
      }
      await yieldFrame();
      const start = performance.now();
      renderer.initTexture(texture);
      performance.measure("room:texture-upload", { start });
    }

    await Promise.all(compiling);
    // Small hidden draws upload geometry and exercise the compiled programs before
    // presenting the complete frame. Lights stay on their original camera layers.
    const masks = meshes.map(mesh => mesh.layers.mask);
    meshes.forEach(mesh => { mesh.layers.mask = 0; });
    renderer.setScissor(0, 0, 1, 1);
    renderer.setScissorTest(true);
    try {
      for (let i = 0; i < meshes.length; i += 8) {
        await yieldFrame();
        const end = Math.min(i + 8, meshes.length);
        for (let j = i; j < end; j++) meshes[j].layers.mask = masks[j];
        const start = performance.now();
        renderer.render(scene, camera);
        performance.measure("room:geometry-warmup", { start });
        for (let j = i; j < end; j++) meshes[j].layers.mask = 0;
      }
    } finally {
      renderer.setScissorTest(false);
      meshes.forEach((mesh, i) => { mesh.layers.mask = masks[i]; });
    }
  }
  await yieldFrame();
  ro.observe(host);
  prepared = true;
  visible = o.isVisible();
  if (!live && visible && !document.hidden) { draw(); } else sync();

  return {
    live,
    frame: () => frame,
    flyTo, panTo,
    setScroll: s => {
      if (Math.abs(s - scroll) > 0.0005) { scrollBusyUntil = performance.now() + 200; stir(400); }
      scroll = s;
      // Pause WebGL draws immediately once the hero has scrolled completely out of view.
      if (s < 0.995) invalidate();
    },
    setVisible: v => { visible = v; if (v) { stir(400); if (!live) invalidate(); } sync(); },
    setRgb: state => { rgbLight.set(state); stir(); if (!live) invalidate(); },
    notebookRect: () => {
      const nb = pieces.deskkit?.getObjectByName("notebook");
      if (!nb || !nbBox) return null;
      const r = o.canvas.getBoundingClientRect(), a = nbBox.min, b = nbBox.max;
      const p = [[a.x, a.z], [b.x, b.z]].map(([x, z]) => new THREE.Vector3(x, b.y, z).project(camera));
      const x = r.left + (p[0].x * 0.5 + 0.5) * r.width, y = r.top + (-p[0].y * 0.5 + 0.5) * r.height;
      return { x, y, w: r.left + (p[1].x * 0.5 + 0.5) * r.width - x, h: r.top + (-p[1].y * 0.5 + 0.5) * r.height - y };
    },
    dispose,
  };
}

/** Wait across frames for queued uploads without blocking on a GPU readback. */
async function waitForUploads(gl: WebGLRenderingContext | WebGL2RenderingContext, yieldFrame: () => Promise<void>) {
  if (!("fenceSync" in gl)) return;
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!fence) return;
  gl.flush();
  try {
    const deadline = performance.now() + 2000;
    do {
      await yieldFrame();
    } while (performance.now() < deadline && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED);
  } finally {
    gl.deleteSync(fence);
  }
}

/** Allocate the full texture once and submit large images in smaller strips. */
async function uploadLargeTexture(renderer: THREE.WebGLRenderer, texture: THREE.Texture, bitmap: ImageBitmap, yieldFrame: () => Promise<void>) {
  const mipmaps = texture.generateMipmaps;
  const strip = Math.max(1, Math.floor(1_048_576 / bitmap.width));
  await yieldFrame();
  texture.source.dataReady = false;
  try {
    renderer.initTexture(texture);
    for (let y = 0; y < bitmap.height; y += strip) {
      const height = Math.min(strip, bitmap.height - y);
      const pixels = await createImageBitmap(bitmap, 0, y, bitmap.width, height);
      const tile = new THREE.Texture(pixels);
      try {
        await yieldFrame();
        texture.generateMipmaps = mipmaps && y + height === bitmap.height;
        const start = performance.now();
        renderer.copyTextureToTexture(tile, texture, null, new THREE.Vector2(0, y));
        performance.measure("room:texture-upload", { start });
      } finally {
        pixels.close();
      }
    }
  } catch {
    // A failed crop leaves the renderer able to retry from the complete source.
    texture.generateMipmaps = mipmaps;
    texture.source.dataReady = true;
    texture.needsUpdate = true;
    renderer.initTexture(texture);
  } finally {
    texture.generateMipmaps = mipmaps;
    texture.source.dataReady = true;
  }
}

/** Find both standard material maps and textures used by custom shaders. */
function materialTextures(mat: THREE.Material): THREE.Texture[] {
  const values = Object.values(mat);
  const uniforms = (mat as THREE.ShaderMaterial).uniforms;
  if (uniforms) values.push(...Object.values(uniforms).map(uniform => uniform.value));
  return values.filter((value): value is THREE.Texture => value instanceof THREE.Texture);
}

/** Free geometries, materials and textures under a node. */
function disposeTree(root: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  root.traverse(n => {
    const m = n as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    mats.forEach(mat => { materialTextures(mat).forEach(texture => textures.add(texture)); mat.dispose(); });
  });
  textures.forEach(texture => texture.dispose());
}
