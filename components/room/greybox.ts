// Greybox pieces for the 3D room (docs/ROOM.md section 4). Called by room-engine.ts.
// Every builder returns a THREE.Group that follows the GLB contract (named nodes, fan_* spinners,
// rgb_* / led_* / screen_* materials) so a real GLB can replace it later with no engine change.
// Static geometry is merged per material (Batch) to keep draw calls low.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { DESK_CONE } from "@/lib/room/manifest";

type V3 = [number, number, number];

/** Ash Form palette (#18): charcoal, mist, copper. */
export const PAL = { charcoal: 0x242329, mist: 0xbecfd4, copper: 0xdf855d } as const;

/** Lit, shadowless material. */
const lam = (name: string, color: number, extra: THREE.MeshLambertMaterialParameters = {}) => {
  const m = new THREE.MeshLambertMaterial({ color, ...extra });
  m.name = name;
  return m;
};
/** Unlit emissive-looking material (LED strips, RGB parts, screens). */
const glow = (name: string, color: number) => {
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  m.name = name;
  return m;
};
/** Screen material; the engine swaps in a texture. userData.aspect lets it cover-crop images. */
const screen = (name: string, aspect: number) => {
  const m = new THREE.MeshBasicMaterial({ color: 0x15141a, toneMapped: false });
  m.name = name;
  m.userData.aspect = aspect;
  return m;
};

/** Collects primitives with baked transforms, then merges them into one mesh per material. */
class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private one = new THREE.Vector3(1, 1, 1);
  private p = new THREE.Vector3();

  /** Add any geometry at a position and Euler rotation. */
  add(m: THREE.Material, g: THREE.BufferGeometry, p: V3, r: V3 = [0, 0, 0]) {
    this.e.set(r[0], r[1], r[2]);
    this.q.setFromEuler(this.e);
    g.applyMatrix4(this.m4.compose(this.p.set(p[0], p[1], p[2]), this.q, this.one));
    const list = this.parts.get(m) ?? [];
    list.push(g);
    this.parts.set(m, list);
    return this;
  }
  box(m: THREE.Material, d: V3, p: V3, r?: V3) { return this.add(m, new THREE.BoxGeometry(d[0], d[1], d[2]), p, r); }
  cyl(m: THREE.Material, rt: number, rb: number, h: number, p: V3, r?: V3, seg = 18) { return this.add(m, new THREE.CylinderGeometry(rt, rb, h, seg), p, r); }
  plane(m: THREE.Material, w: number, h: number, p: V3, r?: V3) { return this.add(m, new THREE.PlaneGeometry(w, h), p, r); }
  ball(m: THREE.Material, rad: number, p: V3, seg = 10) { return this.add(m, new THREE.SphereGeometry(rad, seg, seg), p); }
  torus(m: THREE.Material, rad: number, tube: number, p: V3, r?: V3) { return this.add(m, new THREE.TorusGeometry(rad, tube, 8, 28), p, r); }

  /** Merge per material into one group; hs tags it as a clickable hotspot object. */
  build(name: string, hs?: string) {
    const g = new THREE.Group();
    g.name = name;
    if (hs) g.userData.hs = hs;
    this.parts.forEach((list, m) => {
      const geo = list.length > 1 ? mergeGeometries(list, false) : list[0];
      if (geo) { const mesh = new THREE.Mesh(geo, m); mesh.name = m.name; g.add(mesh); }
      if (list.length > 1) list.forEach(x => x.dispose());
    });
    return g;
  }
}

/** Vertical walnut slat texture for the wall behind the desk. */
function slatTexture() {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const x = c.getContext("2d")!;
  const shades = ["#5c4130", "#654735", "#563c2c", "#6a4c38"];
  for (let i = 0; i < 8; i++) {
    x.fillStyle = shades[i % 4];
    x.fillRect(i * 32, 0, 29, 256);
    x.fillStyle = "#1a1512";
    x.fillRect(i * 32 + 29, 0, 3, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

/** Lights for greybox only (a baked GLB must not be lit twice). No shadows. */
export function buildLights() {
  const g = new THREE.Group();
  g.name = "lights";
  g.add(new THREE.HemisphereLight(0x8aa0c0, 0x4a3c34, 1.5));
  const win = new THREE.DirectionalLight(0x9db8e8, 1.6); // window, 7000 K
  win.position.set(-3, 2.5, 1.5);
  win.target.position.set(0.6, 1, 0.4);
  g.add(win, win.target);
  const strip = (x: number, y: number) => { const l = new THREE.PointLight(0xffb36b, 1.1, 3.5, 2); l.position.set(x, y, 0.25); return l; };
  g.add(strip(0.4, 1.45), strip(1.3, 1.45), strip(0.4, 1.85), strip(1.3, 1.85));
  const lamp = new THREE.PointLight(0xffc38a, 1.4, 3.5, 2); // desk lamp, 3500 K
  lamp.position.set(-0.05, 1.15, 0.3);
  g.add(lamp);
  return g;
}

/** Room shell, desk, furniture, shelves, window frame, monitor, puzzled, handled, fittrack. */
export function buildShell() {
  const root = new THREE.Group();
  root.name = "room";
  const wall = lam("wall", 0x403f48, { side: THREE.DoubleSide });
  const floor = lam("floor", 0x3a3129);
  const walnut = lam("walnut", 0x6b4a35);
  const dark = lam("dark", 0x17161b);
  const metal = lam("metal", 0x8c9399);
  const fabric = lam("fabric", 0x3b3a45);
  const mistM = lam("mist", PAL.mist);
  const leaf = lam("leaf", 0x4a6b57);
  const led = glow("led_shelf", 0xffb36b);
  const lampGlow = glow("led_lamp", 0xffc98f);
  const b = new Batch();

  // Room box: floor, ceiling, side walls, back wall with a window hole x -2..-0.8, y 1..2.2.
  b.box(floor, [4.2, 0.02, 4.4], [0, -0.01, 2.1]);
  b.box(wall, [4.2, 0.02, 4.4], [0, 2.71, 2.1]);
  b.box(wall, [0.02, 2.7, 4.4], [-2.11, 1.35, 2.1]);
  b.box(wall, [0.02, 2.7, 4.4], [2.11, 1.35, 2.1]);
  b.box(wall, [2.9, 2.7, 0.1], [0.65, 1.35, -0.05]);
  b.box(wall, [0.1, 2.7, 0.1], [-2.05, 1.35, -0.05]);
  b.box(wall, [1.2, 1, 0.1], [-1.4, 0.5, -0.05]);
  b.box(wall, [1.2, 0.5, 0.1], [-1.4, 2.45, -0.05]);

  // Walnut slat wall, shelves, LED strips.
  const slat = new THREE.MeshLambertMaterial({ map: slatTexture() });
  slat.name = "slat_wall";
  b.plane(slat, 2.4, 2.4, [0.8, 1.3, 0.012]);
  for (const y of [1.55, 1.95]) {
    b.box(walnut, [1.8, 0.03, 0.25], [0.8, y, 0.125]);
    b.box(led, [1.7, 0.006, 0.012], [0.8, y - 0.019, 0.225]);
  }

  // Desk, mat, keyboard, mouse, mug, lamp.
  b.box(walnut, [2, 0.04, 0.7], [0.8, 0.72, 0.35]);
  for (const x of [-0.15, 1.75]) for (const z of [0.06, 0.64]) b.box(metal, [0.04, 0.7, 0.04], [x, 0.35, z]);
  b.box(fabric, [1, 0.006, 0.42], [0.85, 0.743, 0.5]);
  b.box(dark, [0.42, 0.018, 0.14], [0.85, 0.755, 0.52]);
  b.box(dark, [0.06, 0.03, 0.1], [1.25, 0.76, 0.52]);
  b.cyl(mistM, 0.035, 0.035, 0.09, [1.5, 0.785, 0.5]);
  b.cyl(metal, 0.06, 0.07, 0.015, [-0.05, 0.75, 0.2]);
  b.cyl(metal, 0.006, 0.006, 0.34, [-0.05, 0.92, 0.2], [0, 0, 0.3]);
  b.cyl(lampGlow, 0.02, 0.07, 0.07, [0.04, 1.1, 0.2], [0, 0, 0.3]);

  // Chair (cropped lower left), plant by the window, floor lamp in the right corner.
  b.box(fabric, [0.5, 0.06, 0.5], [-0.35, 0.5, 1.0]);
  b.box(fabric, [0.46, 0.34, 0.05], [-0.35, 0.74, 0.77], [-0.1, 0, 0]);
  b.cyl(metal, 0.03, 0.03, 0.45, [-0.35, 0.25, 1.0]);
  b.box(metal, [0.5, 0.03, 0.05], [-0.35, 0.02, 1.0]);
  b.box(metal, [0.05, 0.03, 0.5], [-0.35, 0.02, 1.0]);
  b.cyl(mistM, 0.1, 0.07, 0.18, [-0.65, 0.09, 0.4]);
  b.ball(leaf, 0.16, [-0.65, 0.38, 0.4]); b.ball(leaf, 0.12, [-0.55, 0.52, 0.38]); b.ball(leaf, 0.11, [-0.75, 0.5, 0.42]);
  b.cyl(metal, 0.1, 0.1, 0.02, [1.95, 0.01, 0.35]);
  b.cyl(metal, 0.01, 0.01, 1.5, [1.95, 0.76, 0.35]);
  b.cyl(lampGlow, 0.09, 0.12, 0.2, [1.95, 1.58, 0.35]);
  root.add(b.build("shell"));

  // Window frame (hotspot "window"): sill and mullions.
  const wf = new Batch();
  wf.box(dark, [1.3, 0.04, 0.14], [-1.4, 1.0, 0.03]);
  wf.box(dark, [0.03, 1.2, 0.04], [-1.4, 1.6, -0.02]);
  wf.box(dark, [1.2, 0.03, 0.04], [-1.4, 1.6, -0.02]);
  wf.box(dark, [0.03, 1.2, 0.05], [-0.8, 1.6, -0.02]);
  wf.box(dark, [0.03, 1.2, 0.05], [-2, 1.6, -0.02]);
  root.add(wf.build("window", "window"));

  // Monitor: 34 in ultrawide (79.4 x 34 cm), bezel plus Meridian screen.
  const mon = new Batch();
  mon.box(dark, [0.82, 0.36, 0.03], [0, 0, 0]);
  mon.plane(screen("screen_monitor", 0.794 / 0.34), 0.794, 0.34, [0, 0, 0.0155]);
  mon.box(metal, [0.05, 0.2, 0.03], [0, -0.28, -0.03]);
  mon.box(metal, [0.3, 0.015, 0.18], [0, -0.365, 0]);
  const monitor = mon.build("monitor", "monitor");
  monitor.position.set(0.75, 1.12, 0.22);
  root.add(monitor);

  // Puzzled: small vertical display on the lower shelf.
  const pz = new Batch();
  pz.box(dark, [0.13, 0.23, 0.02], [0, 0.125, 0]);
  pz.plane(screen("screen_puzzled", 0.12 / 0.215), 0.12, 0.215, [0, 0.125, 0.0105]);
  pz.box(metal, [0.1, 0.01, 0.07], [0, 0.005, 0]);
  const puzzled = pz.build("puzzled", "puzzled");
  puzzled.position.set(0.35, 1.565, 0.1);
  root.add(puzzled);

  // Handled: phone on a stand, leaning back 0.25 rad.
  const ph = new Batch();
  ph.box(dark, [0.072, 0.152, 0.009], [0, 0.076, 0]);
  ph.plane(screen("screen_phone", 0.066 / 0.146), 0.066, 0.146, [0, 0.076, 0.0047]);
  const phone = new THREE.Group();
  phone.name = "handled";
  phone.userData.hs = "handled";
  const phBody = ph.build("handled_body");
  phBody.rotation.x = -0.25;
  phBody.position.y = 0.012;
  const stand = new Batch().box(metal, [0.06, 0.012, 0.06], [0, 0.006, -0.01]).build("handled_stand");
  phone.add(phBody, stand);
  phone.position.set(1.22, 0.743, 0.35);
  root.add(phone);

  // FitTrack: tablet on the desk left, tilted back 0.35 rad.
  const tb = new Batch();
  tb.box(dark, [0.22, 0.155, 0.008], [0, 0.0775, 0]);
  tb.plane(screen("screen_tablet", 0.21 / 0.145), 0.21, 0.145, [0, 0.0775, 0.0042]);
  const tablet = new THREE.Group();
  tablet.name = "fittrack";
  tablet.userData.hs = "fittrack";
  const tbBody = tb.build("fittrack_body");
  tbBody.rotation.x = -0.35;
  tbBody.position.y = 0.008;
  tablet.add(tbBody, new Batch().box(metal, [0.2, 0.01, 0.05], [0, 0.005, -0.02]).build("fittrack_stand"));
  tablet.position.set(0.02, 0.743, 0.38);
  root.add(tablet);
  return root;
}

/** E92 at 1:18, front three-quarter to camera, on the upper shelf. Bernina Grey, M3 style. */
export function buildE92() {
  const b = new Batch();
  const body = lam("e92_paint", 0x8d9196);
  const glass = lam("e92_glass", 0x1a1c20);
  const tyre = lam("e92_tyre", 0x111114);
  const rim = lam("e92_rim", 0xb8bcc0);
  const eyes = glow("angel_eyes", 0xe8f2ff);
  const tail = glow("tail_lights", 0xff2a22);
  b.box(body, [0.255, 0.032, 0.098], [0, 0.03, 0]);
  b.box(body, [0.12, 0.028, 0.088], [-0.012, 0.06, 0], [0, 0, 0]);
  b.box(glass, [0.11, 0.02, 0.09], [-0.012, 0.062, 0]);
  b.box(body, [0.09, 0.006, 0.07], [0.075, 0.048, 0]);
  for (const [x, z] of [[0.08, 0.05], [0.08, -0.05], [-0.08, 0.05], [-0.08, -0.05]] as const) {
    b.cyl(tyre, 0.019, 0.019, 0.015, [x, 0.019, z], [Math.PI / 2, 0, 0], 16);
    b.cyl(rim, 0.012, 0.012, 0.016, [x, 0.019, z + Math.sign(z) * 0.001], [Math.PI / 2, 0, 0], 12);
  }
  for (const z of [-0.032, 0.032]) {
    b.cyl(eyes, 0.008, 0.008, 0.003, [0.1285, 0.04, z], [0, 0, Math.PI / 2], 14);
    b.box(tail, [0.003, 0.008, 0.026], [-0.1285, 0.04, z]);
  }
  const g = b.build("e92", "e92");
  g.rotation.y = -2.5;
  g.position.set(1.25, 1.965, 0.12);
  return g;
}

/** Five TotalTex thread cones on a stand, upper shelf left (the sixth is on the desk). */
export function buildTotaltex() {
  const b = new Batch();
  const wood = lam("tt_stand", 0x5c4130);
  b.box(wood, [0.34, 0.02, 0.1], [0, 0.01, 0]);
  const cols = [0xc9c2b4, 0x4f7a78, 0x9aa7a0, PAL.copper, 0x7a2f3b];
  cols.forEach((c, i) => b.cyl(lam("tt_cone_" + i, c), 0.012, 0.03, 0.085, [(i - 2) * 0.07, 0.0625, 0]));
  const g = b.build("totaltex", "totaltex");
  g.position.set(0.3, 1.965, 0.12);
  return g;
}

/** The sixth cone, on the desk, plus the copper thread that runs from it around the tablet into the notebook. */
export function buildDeskCone(top = 0.743, withCone = true) {
  const g = new THREE.Group();
  g.name = "desk_cone";
  g.userData.hs = "totaltex";
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.04, 0.15, 18), lam("tt_cone_desk", PAL.copper));
  cone.position.set(DESK_CONE[0], top + 0.075, DESK_CONE[2]);
  if (withCone) g.add(cone);
  // Thread: from the cone, left of and around the tablet's left edge (x -0.11), into the binding at (0.35,0.77,0.55).
  const pts = [
    new THREE.Vector3(DESK_CONE[0], top + 0.057, DESK_CONE[2]),
    new THREE.Vector3(-0.14, top + 0.005, 0.3),
    new THREE.Vector3(-0.13, top + 0.004, 0.42),
    new THREE.Vector3(-0.02, top + 0.004, 0.52),
    new THREE.Vector3(0.18, top + 0.007, 0.55),
    new THREE.Vector3(0.36, top + 0.022, 0.55),
  ];
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 64, 0.0011, 5), glow("thread_copper", PAL.copper));
  tube.name = "thread";
  tube.userData.hs = "notebook";
  g.add(tube);
  return g;
}

/** TotalTex notebook, front of the desk, slightly open, copper binding. */
export function buildNotebook() {
  const b = new Batch();
  b.box(lam("nb_cover", PAL.mist), [0.2, 0.016, 0.27], [0, 0.008, 0]);
  b.box(lam("nb_pages", 0xe8e6df), [0.185, 0.012, 0.255], [0.005, 0.022, 0]);
  b.box(lam("nb_binding", PAL.copper), [0.012, 0.02, 0.27], [-0.1, 0.012, 0]);
  const g = b.build("notebook", "notebook");
  g.rotation.y = 0.15;
  g.position.set(0.45, 0.743, 0.55);
  return g;
}

/** Glass-sided RGB tower on the desk, right end. Fans spin (fan_*), parts named rgb_* drift colour. */
export function buildPc() {
  const root = new THREE.Group();
  root.name = "pc";
  root.userData.hs = "pc";
  const b = new Batch();
  const steel = lam("pc_steel", 0x1b1b21);
  const board = lam("pc_board", 0x0e0e12);
  const rgbRing = glow("rgb_pump", PAL.copper);
  const rgbGpu = glow("rgb_gpu", PAL.copper);
  const rgbRam = glow("rgb_ram", PAL.copper);
  b.box(steel, [0.46, 0.48, 0.01], [0, 0.24, -0.105]);
  b.box(steel, [0.46, 0.012, 0.22], [0, 0.474, 0]);
  b.box(steel, [0.46, 0.012, 0.22], [0, 0.006, 0]);
  b.box(steel, [0.012, 0.48, 0.22], [-0.224, 0.24, 0]);
  b.box(steel, [0.012, 0.48, 0.22], [0.224, 0.24, 0]);
  b.box(board, [0.4, 0.42, 0.004], [0.02, 0.24, -0.095]);
  b.box(steel, [0.26, 0.045, 0.1], [0.04, 0.14, -0.04]);
  b.box(rgbGpu, [0.26, 0.004, 0.01], [0.04, 0.165, 0.012]);
  b.cyl(steel, 0.035, 0.035, 0.02, [0.1, 0.3, -0.06], [Math.PI / 2, 0, 0]);
  b.torus(rgbRing, 0.03, 0.003, [0.1, 0.3, -0.049]);
  for (let i = 0; i < 4; i++) b.box(rgbRam, [0.006, 0.09, 0.012], [0.16 + i * 0.012, 0.36, -0.07]);
  b.box(steel, [0.36, 0.03, 0.12], [0.02, 0.45, -0.04]);
  const glass = new THREE.MeshBasicMaterial({ color: 0x0a0a0d, transparent: true, opacity: 0.2, depthWrite: false });
  glass.name = "pc_glass";
  b.plane(glass, 0.436, 0.468, [0, 0.24, 0.11]);
  root.add(b.build("pc_body"));
  // Three fans down the left edge, facing the camera.
  const blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const g = new THREE.BoxGeometry(0.034, 0.022, 0.002);
    g.translate(0.026, 0, 0);
    g.rotateZ((i / 7) * Math.PI * 2);
    blades.push(g);
  }
  const bladeGeo = mergeGeometries(blades, false)!;
  const ringGeo = new THREE.TorusGeometry(0.056, 0.004, 8, 28);
  const bladeMat = lam("fan_blade", 0x2a2a32);
  const ringMat = glow("rgb_fan", PAL.copper);
  for (let i = 0; i < 3; i++) {
    const fan = new THREE.Group();
    fan.name = "fan_" + i;
    fan.add(new THREE.Mesh(bladeGeo, bladeMat), new THREE.Mesh(ringGeo, ringMat));
    fan.position.set(-0.15, 0.1 + i * 0.14, 0.06);
    root.add(fan);
  }
  root.position.set(1.6, 0.74, 0.3);
  return root;
}
