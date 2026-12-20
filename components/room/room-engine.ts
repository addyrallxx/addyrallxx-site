// Imperative three.js engine for the room hero (docs/ROOM.md). Dynamically imported by room-scene.tsx so
// three stays out of the first bundle. No React state is touched per frame; hotspot buttons are moved by
// writing style.transform directly. Greybox renders first, optional GLBs swap in progressively.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { gsap } from "gsap";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { ROOM_CAMERAS, ROOM_HOTSPOTS, type RoomCamera, type RoomHotspotId, type Vec3 } from "@/lib/room/manifest";
import { buildE92, buildLights, buildNotebook, buildPc, buildShell, buildTotaltex, PAL } from "./greybox";
import { createWindowLayer } from "./window-layer";

let decodingRooms = 0;
const { useWorkers: setMeshoptWorkerCount } = MeshoptDecoder;

export type EngineOpts = {
  canvas: HTMLCanvasElement;
  hotspots: Map<string, HTMLElement>;
  /** One still frame unless the user interacts (reduced motion). */
  staticMode: boolean;
  lowPower: boolean;
  isVisible: () => boolean;
  onPick: (id: RoomHotspotId) => void;
  onHome?: () => void;
};
export type RoomEngine = {
  live: boolean;
  frame: () => "phone" | "phoneRight";
  flyTo: (id: RoomHotspotId | null, onDone?: () => void) => void;
  panTo: (f: "phone" | "phoneRight") => void;
  setScroll: (s: number) => void;
  setVisible: (v: boolean) => void;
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
  notebook: { pos: [0.41, 1.24, 1.04], target: [NOTEBOOK_DESK_POS.x, 0.76, NOTEBOOK_DESK_POS.z], fov: 40 },
};

const SCREEN_ASPECT: Record<string, number> = {
  screen_monitor: 0.794 / 0.34,
  screen_phone: 0.066 / 0.146,
  screen_tablet: 0.21 / 0.145,
  screen_puzzled: 0.12 / 0.215,
};
type FanItem = { obj: THREE.Object3D; axis: "y" | "z" };
type RgbItem = { mat: THREE.MeshBasicMaterial | THREE.MeshStandardMaterial; scale: number; isStd: boolean; phase: number; period: number };
type TagItem = { obj: THREE.Object3D; baseZ: number; phase: number };

// Shared 4-stop RGB palette (copper -> violet -> teal -> magenta) with smooth shortest-arc HSL interpolation.
const RGB_STOPS = [
  { h: 0, s: 0, l: 0 },
  { h: 0, s: 0, l: 0 },
  { h: 0, s: 0, l: 0 },
  { h: 0, s: 0, l: 0 },
];
[PAL.copper, 0x7a5cff, 0x1f9e95, 0xd6407a].forEach((hex, i) => new THREE.Color(hex).getHSL(RGB_STOPS[i]));

function sampleRgbPalette(norm: number, out: THREE.Color) {
  const n = ((norm % 1) + 1) % 1;
  const f = n * RGB_STOPS.length;
  const i0 = Math.floor(f) % RGB_STOPS.length;
  const i1 = (i0 + 1) % RGB_STOPS.length;
  const lin = f - Math.floor(f);
  const k = lin * lin * (3 - 2 * lin);
  const a = RGB_STOPS[i0], b = RGB_STOPS[i1];
  let dh = b.h - a.h;
  if (dh > 0.5) dh -= 1;
  if (dh < -0.5) dh += 1;
  const h = (((a.h + dh * k) % 1) + 1) % 1;
  out.setHSL(h, a.s + (b.s - a.s) * k, a.l + (b.l - a.l) * k);
}

// Travelling wave phase offset (0..1) per PC RGB zone in order: top fans -> side fans -> GPU -> cable -> RAM 1..4 -> edge 1..8.
const PC_WAVE_ORDER = [
  "rgb_fan_ring_4", "rgb_fan_ring_5", "rgb_fan_ring_6",
  "rgb_fan_ring_3", "rgb_fan_ring_2", "rgb_fan_ring_1",
  "rgb_gpu", "rgb_cable",
  "rgb_ram_1", "rgb_ram_2", "rgb_ram_3", "rgb_ram_4",
  "rgb_edge_1", "rgb_edge_2", "rgb_edge_3", "rgb_edge_4",
  "rgb_edge_5", "rgb_edge_6", "rgb_edge_7", "rgb_edge_8",
];
function rgbZonePhase(name: string): { phase: number; period: number; scale: number } {
  if (name === "led_cove") return { phase: 0.15, period: 12, scale: 0.35 };
  if (name === "rgb_lamp") return { phase: 0.0, period: 12, scale: 0.55 };
  if (name.startsWith("rgb_keys_c")) {
    const col = Number(name.slice(10)) || 0;
    // Gentle 4.5 s wave left to right with smooth eased falloff across ~5 columns.
    return { phase: -(col / 16), period: 4.5, scale: 1.25 };
  }
  const idx = PC_WAVE_ORDER.indexOf(name);
  if (idx >= 0) return { phase: -(idx / PC_WAVE_ORDER.length), period: 6.4, scale: 1.2 };
  // Legacy v1 PC / greybox fallback offsets.
  if (name === "rgb_fan" || name === "rgb_pump") return { phase: 0.0, period: 8, scale: 1.0 };
  if (name === "rgb_gpu") return { phase: -0.25, period: 8, scale: 1.0 };
  if (name === "rgb_ram") return { phase: -0.5, period: 8, scale: 1.0 };
  if (name === "rgb_edge") return { phase: -0.75, period: 8, scale: 1.0 };
  return { phase: 0, period: 12, scale: 1.0 };
}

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

/** Build procedural design books and framed Handled print to populate the second shelf (backlog 10). */
function buildShelfProps(shelfY: number, handledTexUrl: string): THREE.Group {
  const g = new THREE.Group();
  g.name = "shelf_props";
  // Small stack of 4 design books (Ash Form muted covers, copper accent spine).
  const bookSpecs: [number, number, number, number, number][] = [
    [0.21, 0.022, 0.15, 0x2d2c33, 0.04],
    [0.195, 0.020, 0.145, 0x43464f, -0.05],
    [0.185, 0.018, 0.14, 0xbecfd4, 0.03],
    [0.175, 0.016, 0.132, 0xdf855d, -0.06],
  ];
  let by = shelfY;
  bookSpecs.forEach(([w, h, d, col, ry], i) => {
    const cover = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85, metalness: 0.05 })
    );
    cover.name = "shelf_book_" + i;
    cover.position.set(1.18, by + h / 2, 0.13);
    cover.rotation.y = ry;
    g.add(cover);
    by += h;
  });
  // Framed Handled print resting flush on the shelf next to the books.
  const frameG = new THREE.Group();
  frameG.name = "shelf_handled_print";
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1b1a1f, roughness: 0.6, metalness: 0.2 });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.195, 0.012), frameMat);
  backing.position.set(0, 0.0975, 0);
  const matte = new THREE.Mesh(new THREE.PlaneGeometry(0.129, 0.179), new THREE.MeshBasicMaterial({ color: 0xe6e5e0, toneMapped: false }));
  matte.position.set(0, 0.0975, 0.0064);
  const artMat = new THREE.MeshBasicMaterial({ color: 0x242329, toneMapped: false });
  artMat.name = "handled_print_art";
  const art = new THREE.Mesh(new THREE.PlaneGeometry(0.098, 0.148), artMat);
  art.position.set(0, 0.0975, 0.0069);
  const loader = new THREE.TextureLoader();
  loader.load(handledTexUrl, t => {
    t.colorSpace = THREE.SRGBColorSpace;
    artMat.map = t;
    artMat.color.set(0xffffff);
    artMat.needsUpdate = true;
  });
  frameG.add(backing, matte, art);
  frameG.position.set(1.44, shelfY, 0.12);
  frameG.rotation.set(-0.14, -0.22, 0);
  // Seat bottom edge on shelfY after tilt.
  frameG.updateMatrixWorld(true);
  const fb = new THREE.Box3().setFromObject(frameG);
  frameG.position.y += shelfY - fb.min.y;
  g.add(frameG);
  return g;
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
  const yieldFrame = () => new Promise<void>(resolve => {
    if (document.hidden) window.setTimeout(resolve, 0);
    else requestAnimationFrame(() => window.setTimeout(resolve, 0));
  });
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
    renderer.setClearColor(PAL.charcoal);
  }
  progress(0.15);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PAL.charcoal);
  const camera = new THREE.PerspectiveCamera(40, 1.6, 0.05, 40);

  // Which optional GLBs exist (public/room/available.json), so a missing file never hits the network as a 404.
  const avail: string[] = await fetch("/room/available.json").then(r => (r.ok ? r.json() : [])).catch(() => []);
  const has = (n: string) => avail.includes(n);
  await yieldFrame();
  const lights = buildLights();
  const win = createWindowLayer(o.lowPower);
  await yieldFrame();
  let shell: THREE.Object3D | null = has("room") ? null : buildShell();
  const pieces: Record<string, THREE.Object3D | undefined> = { e92: buildE92(), pc: buildPc(), notebook: buildNotebook(), totaltex: has("totaltex") ? undefined : buildTotaltex() };
  let shelfTop = 1.965, shelfLowerTop = 1.565, deskTop = 0.743;
  let shelfProps: THREE.Group | null = null;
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
  scene.add(barSpot, barSpot.target, pool);
  /** Apply the eased wake factor (0..1) to screen, light bar, spot and pool. */
  const setWake = (e: number) => {
    barSpot.intensity = BAR_SPOT_I * e; poolMat.opacity = POOL_OP * e;
    lbMats.forEach(m => { m.emissiveIntensity = 2.2 * e; });
    const mon = screenMats.get("screen_monitor");
    if (mon) mon.color.setScalar(e);
  };

  // Scene bookkeeping rebuilt after any swap.
  const solid: THREE.Mesh[] = [];
  const occluders: THREE.Mesh[] = [];
  const fans: FanItem[] = [];
  const rgb: RgbItem[] = [];
  const rgbSeen = new Set<THREE.Material>();
  const tags: TagItem[] = [];
  const screenMats = new Map<string, THREE.MeshBasicMaterial | THREE.MeshStandardMaterial>();
  const FAN_RE = /^fan_\d+$/;
  const collect = () => {
    solid.length = 0; occluders.length = 0; fans.length = 0; rgb.length = 0; rgbSeen.clear(); tags.length = 0; screenMats.clear();
    const pcIsV2 = Boolean(pieces.pc?.getObjectByName("rgb_fan_ring_1"));
    scene.traverse(n => {
      if (!n.visible) return;
      if (FAN_RE.test(n.name) || n.name === "rear_fan_rotor") {
        // PC v2 exports rotors with spin axis on glTF local +Z; PC v1 uses local Y; greybox uses local Z.
        const glbV1Fan = !pcIsV2 && (n.name === "rear_fan_rotor" || Math.abs(n.quaternion.x) + Math.abs(n.quaternion.z) > 0.5);
        fans.push({ obj: n, axis: glbV1Fan ? "y" : "z" });
      }
      if (/^hang_tag_[1-3]$/.test(n.name)) {
        if (typeof n.userData.baseZ !== "number") n.userData.baseZ = n.rotation.z;
        const idx = Number(n.name.slice(-1)) - 1;
        tags.push({ obj: n, baseZ: n.userData.baseZ as number, phase: idx * 1.15 });
      }
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.Material;
      if (mat.name === "Room baked sheer") return; // curtain: never blocks picks or hotspots
      solid.push(mesh);
      if (mesh.name !== "thread" && !(mesh.parent?.name === "window_layers")) occluders.push(mesh);
      const m = mesh.material as THREE.Material;
      if ((m.name.startsWith("rgb_") || m.name === "led_cove") && !rgbSeen.has(m)) {
        rgbSeen.add(m);
        const isStd = (m as THREE.MeshStandardMaterial).isMeshStandardMaterial === true;
        const cfg = rgbZonePhase(m.name);
        rgb.push({ mat: m as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial, scale: cfg.scale, isStd, phase: cfg.phase, period: cfg.period });
      }
      if (m.name.startsWith("screen_")) { m.toneMapped = false; screenMats.set(m.name, m as THREE.MeshBasicMaterial | THREE.MeshStandardMaterial); }
    });
  };

  // Monitor screen: OLED Claude Code style chat box + blinking caret + cycling prompt + macOS dock wave.
  const mc = document.createElement("canvas");
  mc.width = o.lowPower ? 1280 : 2560; mc.height = o.lowPower ? 540 : 1080;
  const monSx = mc.width / 1024, monSy = mc.height / 430;
  const mx = mc.getContext("2d")!;
  const MON_PROMPTS = [
    "Show me how Puzzled grew to 20k users",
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
  const drawMonitor = (timeSec = 0) => {
    mx.setTransform(monSx, 0, 0, monSy, 0, 0);
    mx.fillStyle = "#000000"; mx.fillRect(0, 0, 1024, 430); // OLED: true black, unlit pixels

    // Subtle top window indicator line.
    mx.fillStyle = "rgba(190,207,212,0.28)";
    mx.beginPath(); mx.arc(38, 28, 5, 0, Math.PI * 2); mx.arc(58, 28, 5, 0, Math.PI * 2); mx.arc(78, 28, 5, 0, Math.PI * 2); mx.fill();

    // Centred headline: "Dive into my work" with blinking copper caret.
    const headline = "Dive into my work";
    mx.font = "600 44px sans-serif"; mx.textAlign = "center"; mx.textBaseline = "middle";
    mx.fillStyle = "#F3F4F2";
    mx.fillText(headline, 504, 118);
    const hw = mx.measureText(headline).width;
    if (Math.floor(timeSec * 1.8) % 2 === 0) {
      mx.fillStyle = "#DF855D";
      mx.fillRect(504 + hw / 2 + 10, 96, 4, 44);
    }

    // Claude Code style centred chat input box.
    const bx = 222, by = 166, bw = 580, bh = 86;
    rrect(mx, bx, by, bw, bh, 18);
    mx.fillStyle = "#0E0E12"; mx.fill();
    mx.strokeStyle = "rgba(190,207,212,0.18)"; mx.lineWidth = 1.5; mx.stroke();

    // Cycling typed placeholder prompt inside the box.
    const cycle = timeSec / 4.8;
    const pIdx = Math.floor(cycle) % MON_PROMPTS.length;
    const phase = cycle - Math.floor(cycle);
    const full = MON_PROMPTS[pIdx];
    const shownLen = phase < 0.72 ? Math.max(1, Math.floor((phase / 0.55) * full.length)) : Math.max(0, Math.floor(((1 - phase) / 0.28) * full.length));
    const typed = full.slice(0, Math.min(full.length, shownLen));
    mx.font = "400 22px monospace"; mx.textAlign = "left"; mx.textBaseline = "middle";
    mx.fillStyle = "rgba(190,207,212,0.86)";
    mx.fillText(typed, bx + 26, by + bh / 2);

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
      const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.25 - i * 0.72);
      const sz = 46 + wave * 13;
      const lift = wave * 8;
      drawDockGlyph(mx, kind, startX + i * gap, dy + dockH / 2 - lift, sz);
    });
  };
  drawMonitor(0);
  const monitorTex = new THREE.CanvasTexture(mc);
  monitorTex.colorSpace = THREE.SRGBColorSpace;
  monitorTex.generateMipmaps = true;
  monitorTex.minFilter = THREE.LinearMipmapLinearFilter;
  monitorTex.magFilter = THREE.LinearFilter;
  monitorTex.anisotropy = 8;
  // Redraw monitor once web fonts finish loading so text renders sharply.
  if (typeof document !== "undefined" && document.fonts?.ready) {
    void document.fonts.ready.then(() => { if (!disposed) { drawMonitor(t); monitorTex.needsUpdate = true; invalidate(); } });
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
    const mon = screenMats.get("screen_monitor");
    if (mon) { mon.map = monitorTex; mon.color.setScalar(wake); (mon as THREE.MeshStandardMaterial).emissive?.set(0x000000); mon.toneMapped = false; mon.needsUpdate = true; }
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
    const imgs: [string, string][] = [["screen_phone", "/work-media/handled-shot-1.webp"], ["screen_tablet", "/fittrack/fittrack-home-v2.webp"], ["screen_puzzled", "/puzzled/poster.webp"]];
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
      // Screen (79.4 cm) matches viewport width, bezel stays.
      const d = Math.max(0.5, (0.794 * 1.04) / (2 * Math.tan((c.fov * Math.PI) / 360) * a));
      return { fov: c.fov, target: c.target, pos: [c.target[0], c.target[1], c.target[2] + d] };
    }
    return pulled(c, a >= 1.3 ? 1 : 1 + (1.3 - a) * 1.6);
  };

  // Hotspots (apply v2 anchor overrides for moved objects without modifying lib/room/manifest.ts).
  const HS = ROOM_HOTSPOTS.map(h => ({ h, anchor: new THREE.Vector3(...(V2_HOTSPOT_ANCHORS[h.id] ?? h.anchor)), el: o.hotspots.get(h.id), shown: false, occ: false, lx: NaN, ly: NaN }));
  const proj = new THREE.Vector3();
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3();
  const mouse = new THREE.Vector2();
  const rr = 0;
  /** Occlusion test for one hotspot: any solid between camera and anchor hides it. */
  const testOcc = (s: (typeof HS)[number]) => {
    dir.copy(s.anchor).sub(camera.position);
    const d = dir.length();
    ray.set(camera.position, dir.normalize());
    ray.far = d - 0.06;
    s.occ = ray.intersectObjects(occluders, false).length > 0;
  };
  const place = (s: (typeof HS)[number]) => {
    if (!s.el) return;
    proj.copy(s.anchor).project(camera);
    const x = (proj.x * 0.5 + 0.5) * W, y = (-proj.y * 0.5 + 0.5) * H;
    const inFrame = proj.z < 1 && x > 8 && x < W - 8 && y > 8 && y < H - 8;
    const show = inFrame && !s.occ;
    if (show !== s.shown) { s.shown = show; s.el.classList.toggle("is-shown", show); }
    if (show && !(Math.abs(x - s.lx) <= 0.1 && Math.abs(y - s.ly) <= 0.1)) { s.lx = x; s.ly = y; s.el.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)"; }
  };

  // Parallax and scroll state.
  const pt = { x: 0, y: 0 }, par = { x: 0, y: 0 };
  let scroll = 0;
  let visible = o.isVisible();
  const apply = () => {
    const amt = focusId ? 0.25 : 1;
    // Cut pointer parallax to ~1/3 (max 2.5 cm x, 1 cm y, 0.7 deg yaw).
    const offX = par.x * 0.025 * amt, offY = par.y * 0.01 * amt;
    const px = rig.px + offX, py = rig.py + offY - scroll * 0.1;
    const tx = rig.tx + (NB_TARGET[0] - rig.tx) * scroll * 0.9, ty = rig.ty + (NB_TARGET[1] - rig.ty) * scroll * 0.9, tz = rig.tz + (NB_TARGET[2] - rig.tz) * scroll * 0.9;
    const yaw = par.x * 0.0122 * amt; // 0.7 degrees
    const dx = tx - px, dz = tz - rig.pz, c = Math.cos(yaw), s = Math.sin(yaw);
    camera.position.set(px, py, rig.pz);
    camera.lookAt(px + dx * c + dz * s, ty, rig.pz - dx * s + dz * c);
    if (camera.fov !== rig.fov) { camera.fov = rig.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    // Subtle camera-coupled parallax on the frosted hero facts panel (zero React state).
    host.style.setProperty("--facts-px", (par.x * 3 * amt).toFixed(2) + "px");
    host.style.setProperty("--facts-py", (-par.y * 1.5 * amt).toFixed(2) + "px");
  };

  // Idle life: fans, RGB travelling waves (copper/violet/teal/magenta), hang tag sway, screens, backdrop.
  const tmpC = new THREE.Color();
  const TAG_AMP = (2 * Math.PI) / 180;
  const TAG_OMEGA = (Math.PI * 2) / 3.5;
  let monTimer = 0.25;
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
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i];
      if (f.axis === "y") f.obj.rotation.y -= dt * 0.35 * Math.PI * 2;
      else f.obj.rotation.z -= dt * 0.35 * Math.PI * 2;
    }
    for (let i = 0; i < rgb.length; i++) {
      const r = rgb[i];
      const isKb = r.mat.name.startsWith("rgb_keys_c");
      const phasePos = t / r.period + r.phase;
      sampleRgbPalette(phasePos, tmpC);
      // Gentle eased crest falloff across ~5 columns for the keyboard wave.
      let kbMul = 1;
      if (isKb) {
        const u = ((phasePos % 1) + 1) % 1;
        const d = Math.min(u, 1 - u); // 0..0.5 circular distance from crest
        const w = Math.max(0, 1 - d / (5 / 16));
        kbMul = 0.28 + 0.72 * (w * w * (3 - 2 * w));
      }
      if (r.isStd) {
        const sm = r.mat as THREE.MeshStandardMaterial;
        sm.emissive.copy(tmpC);
        sm.emissiveIntensity = r.scale * kbMul;
        sm.color.copy(tmpC).multiplyScalar(r.scale * kbMul * 0.45);
      } else {
        r.mat.color.copy(tmpC).multiplyScalar(kbMul);
      }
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
    // Defer heavy 2560x1080 canvas + mipmap texture uploads during active camera glides or scroll.
    const busy = isGliding || performance.now() < scrollBusyUntil;
    monTimer -= dt;
    if (!busy && monTimer <= 0) {
      monTimer = 0.45;
      drawMonitor(t); monitorTex.needsUpdate = true;
    }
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
    const dpr = Math.min(window.devicePixelRatio || 1, o.lowPower || W < 720 ? 1 : 1.5);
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
  const hotspotFrames = HS.length;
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
    if (last && now - last < 1000 / 60 - .6) { raf = requestAnimationFrame(run); return; }
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    const k = 1 - Math.exp(-dt / 0.24); // ~600 ms settle damping
    const moving = Math.abs(pt.x - par.x) + Math.abs(pt.y - par.y) > .002;
    if (moving) { par.x += (pt.x - par.x) * k; par.y += (pt.y - par.y) * k; dirty = true; }
    idle(dt);
    draw();
    if (!o.lowPower || moving || hotspotFrames) raf = requestAnimationFrame(run);
  };
  if (process.env.NODE_ENV !== "production") (window as unknown as { __room?: object }).__room = { scene, camera, THREE };
  const live = !!renderer && !o.staticMode;
  const sync = () => { if (prepared && live && visible && !document.hidden && !raf && !disposed) { last = 0; raf = requestAnimationFrame(run); } };
  /** Static mode (and no-WebGL): draw one frame when something changed. */
  function invalidate() {
    dirty = true;
    if (live) { sync(); return; }
    if (!prepared || pending || disposed || !o.isVisible() || document.hidden) return;
    pending = requestAnimationFrame(() => { pending = 0; draw(); });
  }

  // Camera moves along an eased slight arc (~1.4 s, power3.inOut) in and back out.
  const arcTween = { p: 0 };
  const flyRig = (c: Cam, dur: number, done?: () => void) => {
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
      ease: "power3.inOut",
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
    const dur = still ? 0 : id === null ? 1.4 : prev ? 1.15 : 1.4;
    const need = h && phoneMode() ? (h.phoneFrame ?? "phone") : null;
    if (need && !prev && need !== frame) {
      // Phone: pan to the right framing first (450 ms), then fly to the object.
      frame = need;
      flyRig(homeCam(), still ? 0 : 0.45, () => flyRig(camFor(id), dur, onDone));
    } else flyRig(camFor(id), dur, onDone);
  };
  const panTo = (f: "phone" | "phoneRight") => {
    if (focusId || f === frame) return;
    frame = f;
    flyRig(homeCam(), still ? 0 : 0.45);
  };

  // Picking and pointer.
  const hsOf = (n: THREE.Object3D | null): RoomHotspotId | null => { for (let p = n; p; p = p.parent) if (p.userData.hs) return p.userData.hs as RoomHotspotId; return null; };
  const pick = (e: PointerEvent) => {
    const r = o.canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    ray.far = 60;
    const hit = ray.intersectObjects(solid, false)[0];
    return hit ? hsOf(hit.object) : null;
  };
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
          if (!m || m.name.startsWith("Room baked") || m.name.startsWith("rgb_") || m.name.startsWith("led_")) return;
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
  const onMove = (e: PointerEvent) => { if (e.pointerType === "mouse") setHover(pick(e)); };
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const dx = e.clientX - down.x, dy = e.clientY - down.y;
    down = null;
    if (phoneMode() && !focusId && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { panTo(dx < 0 ? "phoneRight" : "phone"); return; }
    if (Math.abs(dx) + Math.abs(dy) > 10) return;
    const id = pick(e);
    if (id) o.onPick(id);
    else if (focusId) o.onHome?.();
  };
  const onWinMove = (e: PointerEvent) => {
    if (!o.isVisible() || document.hidden) return;
    pt.x = (e.clientX / innerWidth) * 2 - 1; pt.y = -((e.clientY / innerHeight) * 2 - 1); sync();
  };
  const onVis = () => { if (live) sync(); else invalidate(); };
  o.canvas.addEventListener("pointermove", onMove);
  o.canvas.addEventListener("pointerdown", onDown);
  o.canvas.addEventListener("pointerup", onUp);
  o.canvas.addEventListener("pointerleave", () => setHover(null));
  if (!o.staticMode) window.addEventListener("pointermove", onWinMove, { passive: true });
  document.addEventListener("visibilitychange", onVis);
  const ro = new ResizeObserver(resize);

  // Place shelf and desk props per backlog 1, 2, 10 (desk cone & thread removed).
  const box = new THREE.Box3();
  const layout = () => {
    if (shell?.name === "room") {
      const up = shell.getObjectByName("UpperShelf"), lo = shell.getObjectByName("LowerShelf"), dk = shell.getObjectByName("StandingDesk");
      if (up) shelfTop = box.setFromObject(up).max.y;
      if (lo) shelfLowerTop = box.setFromObject(lo).max.y;
      if (dk) {
        box.setFromObject(dk);
        deskTop = box.max.y;
        // High-definition 2048x2048 walnut PBR desktop overlay; also covers stale baked prop shadow marks.
        const prevWalnut = scene.getObjectByName("walnut_desk_top") as THREE.Mesh | undefined;
        if (prevWalnut) { prevWalnut.removeFromParent(); disposeTree(prevWalnut); }
        const deskW = box.max.x - box.min.x, deskD = box.max.z - box.min.z;
        const dCx = (box.min.x + box.max.x) / 2, dCz = (box.min.z + box.max.z) / 2;
        const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
        const wLoader = new THREE.TextureLoader();
        const wAlbedo = wLoader.load("/room/walnut-albedo-2048.webp", () => invalidate());
        const wNormal = wLoader.load("/room/walnut-normal-2048.webp", () => invalidate());
        const wRough = wLoader.load("/room/walnut-rough-2048.webp", () => invalidate());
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
      const puzzled = shell.getObjectByName("obj_puzzled");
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

    // Procedural fallback only when shelfprops.glb is absent.
    if (!pieces.shelfprops && !shelfProps) {
      shelfProps = buildShelfProps(shelfLowerTop, "/work-media/handled-shot-1.webp");
      scene.add(shelfProps);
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
            addHalo(pL, Math.max(sz.y * 2.6, 0.04));
            addHalo(pR, Math.max(sz.y * 2.6, 0.04));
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
      // Clone rgb_keys per column key_c00..key_c15 so the keyboard wave animates left to right (1.6 s period).
      root.traverse(n => {
        if (/^key_c\d{2}$/.test(n.name)) {
          n.traverse(ch => {
            const mesh = ch as THREE.Mesh;
            if (!mesh.isMesh) return;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const next = mats.map(mt => {
              if (mt.name === "rgb_keys") {
                const clone = mt.clone();
                clone.name = "rgb_keys_" + n.name.slice(4);
                return clone;
              }
              return mt;
            });
            mesh.material = Array.isArray(mesh.material) ? next : next[0];
          });
        }
      });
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
  const names = ["room", "totaltex", "shelfprops", "e92", "pc", "notebook", "deskkit", "lightbar", "ipad"].filter(has);
  // totaltex and shelfprops in /room/opt/ are Draco-compressed; load their uncompressed WebP GLBs from /room/.
  const UNOPT_GLBS = new Set(["totaltex", "shelfprops"]);
  const glbUrl = (name: string) => UNOPT_GLBS.has(name) ? `/room/${name}.glb` : `/room/opt/${name}.glb`;
  const loads = names.map(name => fetch(glbUrl(name), { priority: o.lowPower ? "low" : "auto" })
    .then(response => response.ok ? response.arrayBuffer() : null).catch(() => null));
  const backdrop = win.loadRealBackdrop(invalidate);
  for (const [index, name] of names.entries()) {
    try {
      const bytes = await loads[index];
      if (!bytes) continue;
      await yieldFrame();
      const parseStart = performance.now();
      const parsing = loader.parseAsync(bytes, UNOPT_GLBS.has(name) ? "/room/" : "/room/opt/");
      performance.measure("room:gltf-submit", { start: parseStart });
      const g = await parsing;
      await yieldFrame();
      const installStart = performance.now();
      install(name, g.scene);
      performance.measure("room:gltf-install", { start: installStart });
      progress(0.3 + 0.65 * (index + 1) / names.length);
    } catch { /* keep the greybox piece */ }
  }
  if (--decodingRooms === 0 && MeshoptDecoder.supported) setMeshoptWorkerCount(0);
  if (!shell) { shell = buildShell(); scene.add(shell); }
  layout();
  await yieldFrame();
  collect();
  await Promise.all([backdrop, applyScreens()]);
  await yieldFrame();
  resize();
  if (renderer) {
    const meshes: THREE.Object3D[] = [];
    scene.traverseVisible(object => {
      const { material } = object as THREE.Mesh;
      if (!material) return;
      meshes.push(object);
    });
    // Prepare small shader groups against the final lights, then upload textures separately.
    const batch = new THREE.Group();
    for (let i = 0; i < meshes.length; i += 8) {
      await yieldFrame();
      batch.children = meshes.slice(i, i + 8);
      const start = performance.now();
      const ready = renderer.compileAsync(batch, camera, scene);
      performance.measure("room:shader-submit", { start });
      await ready;
    }
    const textures = new Set(meshes.flatMap(object => {
      const material = (object as THREE.Mesh).material;
      return (Array.isArray(material) ? material : [material]).flatMap(materialTextures);
    }));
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
      if (Math.abs(s - scroll) > 0.0005) scrollBusyUntil = performance.now() + 200;
      scroll = s;
      // Pause WebGL draws immediately once the hero has scrolled completely out of view.
      if (s < 0.995) invalidate();
    },
    setVisible: v => { visible = v; if (v && !live) invalidate(); sync(); },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf); cancelAnimationFrame(pending);
      gsap.killTweensOf(rig);
      ro.disconnect();
      o.canvas.removeEventListener("pointermove", onMove);
      o.canvas.removeEventListener("pointerdown", onDown);
      o.canvas.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointermove", onWinMove);
      document.removeEventListener("visibilitychange", onVis);
      win.dispose();
      disposeTree(scene);
      monitorTex.dispose();
      pcScreenTex.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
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
