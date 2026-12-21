// Procedural view through the window (fallback) plus optional photoreal parallax backdrop loader.
// If public/room/backdrop/ has sky.webp, mountains-far.webp, mountains-near.webp, city.webp and
// city-windows-mask.webp, swaps them in behind the corner glass with a GPU twinkle shader on the
// windows mask (2 to 4 percent of lit windows change per 10 s). Called by room-engine.ts.
import * as THREE from "three";

/** Small seeded random so the skyline is the same every load. */
function rng(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const layer = (t: THREE.Texture, w: number, h: number, x: number, y: number, z: number, name: string) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  m.position.set(x, y, z); m.name = name; m.userData.hs = "window";
  return m;
};

type ParallaxItem = { mesh: THREE.Mesh; baseX: number; baseY: number; factorX: number; factorY: number };

const BACKDROP_DIR = "/room/backdrop";
const TWINKLE_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
// Twinkle shader: ~2 to 4% of masked lit windows flip brightness per 10 s.
const TWINKLE_FRAG = /* glsl */ `
  uniform sampler2D uCity;
  uniform sampler2D uMask;
  uniform float uTime;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec4 base = texture2D(uCity, vUv);
    float mask = texture2D(uMask, vUv).r;
    if (mask > 0.35 && base.a > 0.05) {
      vec2 cell = floor(vUv * vec2(320.0, 140.0));
      float h = hash21(cell);
      // Only a small slice of cells cycle actively; each 10 s window flips ~3% of lit windows.
      float cycle = floor(uTime / 10.0);
      float state = hash21(cell + vec2(cycle * 1.37, h * 17.0));
      float on = step(0.03, state);
      float dim = mix(0.28, 1.0, on);
      base.rgb *= dim;
    }
    gl_FragColor = base;
  }
`;

/** Dispose geometry, material and textures of a list of meshes. */
function disposeMeshes(list: THREE.Object3D[]) {
  for (const obj of list) {
    obj.removeFromParent();
    const m = obj as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.MeshBasicMaterial | undefined;
    if (mat) { mat.map?.dispose(); mat.dispose(); }
  }
}

/** Build the layers. Returns the group, a per-frame update, and an optional real-backdrop swap flag. */
export function createWindowLayer(lowPower: boolean, small = false) {
  const group = new THREE.Group();
  group.name = "window_layers";
  const procedural: THREE.Object3D[] = [];
  const parallax: ParallaxItem[] = [];
  let twinkleMat: THREE.ShaderMaterial | null = null;
  let hazePlane: THREE.Mesh | null = null;
  let hazeMap: THREE.Texture | null = null;
  let usingReal = false;

  // Sky: blue hour, copper glow just above the ridge.
  const sc = canvas(8, 512);
  const sx = sc.getContext("2d")!;
  const grad = sx.createLinearGradient(0, 0, 0, 512);
  [[0, "#1d2431"], [0.25, "#303c55"], [0.38, "#5c6684"], [0.46, "#b9806f"], [0.52, "#d9906c"], [1, "#a96a55"]].forEach(([s, c]) => grad.addColorStop(s as number, c as string));
  sx.fillStyle = grad; sx.fillRect(0, 0, 8, 512);
  const skyProc = layer(tex(sc), 14, 3.4, -1.4, 1.9, -4.2, "sky");
  group.add(skyProc); procedural.push(skyProc);

  // Clouds: tileable soft blobs, drifting one full tile per 90 s.
  const cc = canvas(1024, 256);
  const cx = cc.getContext("2d")!;
  const r = rng(7);
  for (let i = 0; i < 16; i++) {
    const x = r() * 1024, y = 40 + r() * 170, rx = 90 + r() * 140, ry = 12 + r() * 20;
    for (const dx of [-1024, 0, 1024]) {
      const g = cx.createRadialGradient(x + dx, y, 0, x + dx, y, rx);
      g.addColorStop(0, "rgba(190,207,212,0.22)"); g.addColorStop(1, "rgba(190,207,212,0)");
      cx.save(); cx.translate(x + dx, y); cx.scale(1, ry / rx); cx.translate(-(x + dx), -y);
      cx.fillStyle = g; cx.beginPath(); cx.arc(x + dx, y, rx, 0, 7); cx.fill(); cx.restore();
    }
  }
  const clouds = tex(cc);
  clouds.wrapS = THREE.RepeatWrapping;
  const cloudsProc = layer(clouds, 14, 1.6, -1.4, 2.5, -3.9, "clouds");
  group.add(cloudsProc); procedural.push(cloudsProc);

  // Rockies: two ridges, far lighter, near darker, solid to the bottom.
  const rc = canvas(2048, 256);
  const rx2 = rc.getContext("2d")!;
  const rr = rng(21);
  const ridge = (base: number, amp: number, color: string, seed: number) => {
    const p1 = seed, p2 = seed * 2.3, p3 = seed * 5.1;
    rx2.fillStyle = color; rx2.beginPath(); rx2.moveTo(0, 256);
    for (let x = 0; x <= 2048; x += 6) {
      const y = base - amp * (0.55 * Math.abs(Math.sin(x * 0.0032 + p1)) + 0.3 * Math.abs(Math.sin(x * 0.009 + p2)) + 0.15 * Math.sin(x * 0.03 + p3)) - rr() * 4;
      rx2.lineTo(x, y);
    }
    rx2.lineTo(2048, 256); rx2.fill();
  };
  ridge(130, 85, "#3a4659", 1.3);
  ridge(175, 60, "#232932", 4.1);
  const rockiesProc = layer(tex(rc), 16, 2, -1.4, 1.4, -3.4, "rockies");
  group.add(rockiesProc); procedural.push(rockiesProc);

  // City: dark skyline, warm windows, a few change state every so often (twinkle).
  const ct = canvas(1024, 128);
  const cy = ct.getContext("2d")!;
  const wins: { x: number; y: number; on: boolean }[] = [];
  const cr = rng(99);
  const COL = ["#ffd7a1", "#f4c27f", "#bcd4e6", "#ffe9c7"];
  for (let x = 0; x < 1024;) {
    const w = 14 + Math.floor(cr() * 28), h = 24 + Math.floor(cr() * (60 + 40 * Math.exp(-(((x - 520) / 220) ** 2))));
    cy.fillStyle = "#111217"; cy.fillRect(x, 128 - h, w, h);
    for (let wy = 128 - h + 5; wy < 124; wy += 7) for (let wx = x + 3; wx < x + w - 4; wx += 6) wins.push({ x: wx, y: wy, on: cr() < 0.4 });
    x += w + 1 + Math.floor(cr() * 3);
  }
  const paint = (w: { x: number; y: number; on: boolean }, i: number) => { cy.fillStyle = w.on ? COL[i % 4] : "#111217"; cy.fillRect(w.x, w.y, 3, 4); };
  wins.forEach(paint);
  const city = tex(ct);
  const cityProc = layer(city, 8, 1, -1.4, 0.85, -1.2, "city");
  group.add(cityProc); procedural.push(cityProc);

  // Dust motes drifting in the window light (GPU vertex shader: zero per-frame CPU or buffer upload cost).
  const N = 28;
  const base = new Float32Array(N * 3);
  const ph = new Float32Array(N);
  const dr = rng(5);
  for (let i = 0; i < N; i++) { base[i * 3] = -1.7 + dr() * 1.6; base[i * 3 + 1] = 0.9 + dr() * 1.4; base[i * 3 + 2] = 0.1 + dr() * 1.5; ph[i] = dr() * 6.28; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(base, 3));
  geo.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(PALE) } },
    vertexShader: /* glsl */ `
      attribute float aPhase;
      uniform float uTime;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.15 + aPhase) * 0.08;
        p.y += sin(uTime * 0.11 + aPhase * 2.0) * 0.06;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = max(1.0, 22.0 / max(0.5, -mv.z));
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        gl_FragColor = vec4(uColor, 0.55);
      }
    `,
  });
  const dust = new THREE.Points(geo, dustMat);
  dust.name = "dust";
  if (!lowPower) group.add(dust);
  else { geo.dispose(); dustMat.dispose(); }

  // Probe public/room/backdrop/; swap in all 5 layers only if the whole set is present.
  let disposed = false;
  const loadRealBackdrop = async (onReady?: () => void) => {
    const loaded: THREE.Texture[] = [];
    try {
      const loader = new THREE.TextureLoader();
      // Decode the file blob directly so large images need no pixel readback from
      // an HTML image element immediately before the GPU upload.
      const bitmaps = typeof createImageBitmap === "function"
        ? new THREE.ImageBitmapLoader().setOptions({ imageOrientation: "flipY", premultiplyAlpha: "none" })
        : null;
      const load = async (file: string, srgb: boolean) => {
        const url = `${BACKDROP_DIR}/${small ? file.replace(".webp", "-sm.webp") : file}`;
        const bitmap = await bitmaps?.loadAsync(url);
        const t = bitmap ? new THREE.Texture(bitmap) : await loader.loadAsync(url);
        if (bitmap) {
          t.flipY = false;
          t.addEventListener("dispose", () => bitmap.close());
        }
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        t.needsUpdate = true;
        loaded.push(t);
        return t;
      };
      const results = await Promise.allSettled([
        load("sky.webp", true),
        lowPower ? null : load("mountains-far.webp", true),
        lowPower ? null : load("mountains-near.webp", true),
        lowPower ? null : load("haze.webp", true),
        load("city.webp", true),
        lowPower ? null : load("city-windows-mask.webp", false),
      ]);
      const [skyTex, farTex, nearTex, hazeTex, cityTex, maskTex] = results.map(result => result.status === "fulfilled" ? result.value : null);
      if (results[0].status === "rejected" || results[4].status === "rejected" || !skyTex || !cityTex) {
        loaded.forEach(texture => texture.dispose());
        return;
      }
      if (disposed) { [skyTex, farTex, nearTex, hazeTex, cityTex, maskTex].forEach(t => t?.dispose()); return; }

      // Depths proportional to 400, 250, 120, 60 m equivalents inside the camera far=40 frustum.
      // Parallax factors are exact depth-correct fractions of the camera offset in metres (sky 0, far 0.05, near 0.1, city 0.18).
      const makePlane = (mat: THREE.Material, w: number, h: number, x: number, y: number, z: number, name: string, fx: number, fy: number) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        m.position.set(x, y, z);
        m.name = name;
        m.userData.hs = "window";
        group.add(m);
        parallax.push({ mesh: m, baseX: x, baseY: y, factorX: fx, factorY: fy });
        return m;
      };
      const basic = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
      twinkleMat = maskTex ? new THREE.ShaderMaterial({
        vertexShader: TWINKLE_VERT,
        fragmentShader: TWINKLE_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: { uCity: { value: cityTex }, uMask: { value: maskTex }, uTime: { value: 0 } },
      }) : null;

      // Sky extends well above the top frustum edge so there is never a grey band under the nav.
      makePlane(basic(skyTex), 42, 28, -2.6, 4.6, -24.0, "backdrop_sky", 0, 0);
      if (farTex) makePlane(basic(farTex), 25, 10.4, -2.1, 1.5, -15.0, "backdrop_mountains_far", 0.05, 0.05);
      if (nearTex) makePlane(basic(nearTex), 15, 6.2, -1.7, 1.35, -7.2, "backdrop_mountains_near", 0.10, 0.10);
      if (hazeTex) {
        hazeTex.wrapS = THREE.RepeatWrapping;
        hazePlane = makePlane(new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, opacity: 0.72, depthWrite: false, toneMapped: false }), 14, 5.2, -1.6, 1.3, -5.2, "backdrop_haze", 0.12, 0.08);
        hazeMap = hazeTex;
      }
      makePlane(twinkleMat ?? basic(cityTex), 10.5, 4.35, -1.45, 1.25, -3.6, "backdrop_city", 0.18, 0.18);

      disposeMeshes(procedural);
      procedural.length = 0;
      usingReal = true;
      onReady?.();
    } catch { loaded.forEach(texture => texture.dispose()); }
  };

  let twinkle = 0;
  /** Per-frame: clouds/twinkle, motes float, and parallax plane offsets (zero allocations). */
  const update = (dt: number, t: number, parX = 0, parY = 0) => {
    if (!lowPower) dustMat.uniforms.uTime.value = t;

    if (usingReal) {
      if (twinkleMat) twinkleMat.uniforms.uTime.value = t;
      if (hazeMap) hazeMap.offset.x = (t / 120) % 1;
      for (let i = 0; i < parallax.length; i++) {
        const p = parallax[i];
        p.mesh.position.x = p.baseX - parX * p.factorX;
        p.mesh.position.y = p.baseY - parY * p.factorY;
      }
      if (hazePlane) hazePlane.position.x += Math.sin(t * 0.06) * 0.12;
      return;
    }

    if (lowPower) return;
    clouds.offset.x = (clouds.offset.x + dt / 90) % 1;
    twinkle += dt;
    if (twinkle > 0.35) {
      twinkle = 0;
      const i = Math.floor(Math.random() * wins.length);
      wins[i].on = !wins[i].on;
      paint(wins[i], i);
      city.needsUpdate = true;
    }
  };

  const dispose = () => { disposed = true; };
  return { group, update, loadRealBackdrop, dispose };
}
const PALE = 0xbecfd4;
