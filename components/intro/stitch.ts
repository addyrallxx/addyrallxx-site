// The opening's embroidery renderer: linen, Rockies, Calgary skyline, stars and the name in satin stitch.
// Pure 2D canvas code with no DOM access, so it runs inside components/intro/stitch-worker.ts (off the main thread,
// smooth while the room loads) and directly on the main thread where OffscreenCanvas is missing.
// Every stitch is painted once and stays: a frame costs only the few stitches that landed in it.

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
type Surface = OffscreenCanvas | HTMLCanvasElement;
export type StitchInit = {
  /** CSS size and pixel ratio of both canvases. */
  w: number; h: number; dpr: number;
  /** The name rendered in the page font (alpha only matters), covering the rectangle x, y, mask.width/dpr, mask.height/dpr. */
  mask: ImageData; x: number; y: number; fontSize: number;
  /** Seconds the whole embroidery takes. */
  duration: number;
  /** Reduced motion: paint the finished piece once. */
  still: boolean;
};
/** One stitch: from, to, start time, colour, width and whether the needle follows it. */
type Stitch = { x1: number; y1: number; x2: number; y2: number; t: number; c: string; hi: string; w: number; lead: boolean };

const SHEEN = 1.15; // seconds the light takes to cross the finished name

/** Small seeded random so the piece is identical on every load. */
function rng(seed: number) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const mix = (a: number[], b: number[], k: number) => "rgb(" + a.map((v, i) => Math.round(v + (b[i] - v) * k)).join(",") + ")";
const COPPER_DARK = [168, 84, 52], COPPER = [223, 133, 93], COPPER_LIGHT = [255, 205, 172];
const MIST = [190, 207, 212], SLATE = [96, 112, 126], DEEP = [66, 76, 88];

/** Start the embroidery. finish() lets the light cross the name once stitching is complete, then calls onDone. */
export function startStitch(base: Surface, top: Surface, o: StitchInit, raf: (cb: (t: number) => void) => number, onDone: () => void) {
  const g = base.getContext("2d", { alpha: false }) as Ctx, n = top.getContext("2d") as Ctx;
  const { w, h, dpr } = o, r = rng(29);
  const stitches: Stitch[] = [];
  const horizon = Math.max(h * 0.3, o.y - o.fontSize * 0.26);

  /** Split a polyline into running stitches with small gaps, spread over a time window. */
  const run = (pts: number[][], len: number, gap: number, from: number, to: number, base3: number[], width: number) => {
    const out: Stitch[] = [];
    let carry = 0, on = true;
    for (let i = 1; i < pts.length; i++) {
      let [x, y] = pts[i - 1];
      const [ex, ey] = pts[i];
      let left = Math.hypot(ex - x, ey - y);
      const ux = (ex - x) / (left || 1), uy = (ey - y) / (left || 1);
      while (left > 0.01) {
        const want = (on ? len : gap) - carry, step = Math.min(want, left);
        if (on && step > 1.2) out.push({ x1: x, y1: y, x2: x + ux * step, y2: y + uy * step, t: 0, c: mix(base3, [20, 20, 24], r() * 0.22), hi: mix(base3, [255, 255, 255], 0.35), w: width, lead: false });
        x += ux * step; y += uy * step; left -= step; carry += step;
        if (carry >= (on ? len : gap) - 0.01) { carry = 0; on = !on; }
      }
    }
    out.forEach((s, i) => { s.t = from + (to - from) * (i / out.length); });
    stitches.push(...out);
  };

  const D = o.duration, k = Math.max(0.42, Math.min(1.25, w / 1250)), cx = w / 2;

  // Calgary first, as data: each building's box, so the mountains can stop behind the city.
  const q = rng(17), half = Math.min(w * 0.4, 520 * k), towerX = cx - half * 0.2;
  const blocks: { x: number; w: number; h: number; cut: number }[] = [];
  for (let x = cx - half; x < cx + half;) {
    const near = 1 - Math.abs(x - cx) / half, bw = (20 + q() * 24) * k, bh = (12 + q() * 20 + Math.pow(near, 1.6) * (62 + q() * 58)) * k;
    if (Math.abs(x + bw / 2 - towerX) > bw / 2 + 13 * k) blocks.push({ x, w: bw, h: bh, cut: q() > 0.72 ? 0.84 : 1 });
    x += bw + (3 + q() * 5) * k;
  }
  const cityTop = (x: number) => { let m = Math.abs(x - towerX) < 9 * k ? 122 * k : 0; for (const b of blocks) if (x > b.x - 3 && x < b.x + b.w + 3) m = Math.max(m, b.h); return m; };

  // Rockies: peaks as cones, the skyline of their maximum, a shaded face and snow near each top.
  const pq = rng(41), peaks: { x: number; h: number; l: number; r: number }[] = [];
  for (let x = -60 * k; x < w + 80 * k; x += (74 + pq() * 62) * k) peaks.push({ x, h: (92 + pq() * 118) * k, l: (112 + pq() * 60) * k, r: (92 + pq() * 60) * k });
  const range = (x: number) => {
    let h = 0, p = peaks[0];
    for (const c of peaks) { const v = c.h * (1 - Math.abs(x - c.x) / (x < c.x ? c.l : c.r)); if (v > h) { h = v; p = c; } }
    return { h: Math.max(0, h + Math.sin(x * 0.19 / k) * 1.6 * k + Math.sin(x * 0.071 / k) * 3 * k), p };
  };
  const spread = (x: number) => (x + 20) / (w + 40);
  const place = (x1: number, y1: number, x2: number, y2: number, t: number, c: number[], width: number) => {
    if (horizon - y2 < cityTop(x2) + 3 || horizon - y1 < cityTop(x1) + 3 || y2 > horizon - 3) return;
    stitches.push({ x1, y1, x2, y2, t, c: mix(c, [22, 22, 27], r() * 0.25), hi: mix(c, [255, 255, 255], 0.28), w: width, lead: false });
  };
  for (let x = -20; x < w + 20; x += 5.2 * k) {
    const { h: top, p } = range(x), y0 = horizon - top, t = D * (0.02 + 0.6 * spread(x)), lit = x < p.x;
    // The ridge line itself.
    const nx1 = x + 4 * k; place(x, y0, nx1, horizon - range(nx1).h, t, SLATE, 1.6);
    // The lee side is hatched all the way down, stitch under stitch; the sunny side only carries snow.
    const depth = lit ? top * 0.2 : top * 0.92, step = (lit ? 8 : 10) * k, lean = lit ? -0.42 : 0.5;
    for (let d = 4 * k; d < depth; d += step + 3.5 * k) {
      const snow = top - d > p.h * 0.66 && p.h > 120 * k, a = x + d * lean * 0.5;
      if (lit && !snow) continue;
      if (horizon - (y0 + d) > range(a).h - 1.5) continue;
      place(a, y0 + d, a + step * lean * 0.5, y0 + d + step, t + 0.05 + d * 0.002, snow ? MIST : lit ? SLATE : DEEP, snow ? 1.7 : 1.5);
    }
  }

  // The city, one continuous thread along the river, then its windows in copper.
  const sky: number[][] = [[-10, horizon]], s = k;
  let towered = false;
  const tower = () => {
    towered = true; const m = towerX;
    sky.push([m - 3 * s, horizon], [m - 2.4 * s, horizon - 84 * s], [m - 11 * s, horizon - 90 * s], [m - 9 * s, horizon - 101 * s], [m - 3 * s, horizon - 106 * s], [m, horizon - 134 * s], [m + 3 * s, horizon - 106 * s], [m + 9 * s, horizon - 101 * s], [m + 11 * s, horizon - 90 * s], [m + 2.4 * s, horizon - 84 * s], [m + 3 * s, horizon]);
  };
  for (const b of blocks) {
    if (!towered && b.x > towerX) tower();
    sky.push([b.x, horizon], [b.x, horizon - b.h], [b.x + b.w, horizon - b.h * b.cut], [b.x + b.w, horizon]);
    const when = D * (0.3 + 0.42 * spread(b.x)) + 0.35;
    for (let wx = b.x + 6 * k; wx < b.x + b.w - 5 * k; wx += 6.5 * k) for (let wy = 9 * k; wy < b.h * b.cut - 5 * k; wy += 9 * k)
      if (q() > 0.52) stitches.push({ x1: wx, y1: horizon - wy, x2: wx, y2: horizon - wy - 3.2 * k, t: when + q() * 1.6, c: mix(COPPER, [90, 60, 48], q() * 0.55), hi: mix(COPPER_LIGHT, COPPER, 0.4), w: 1.6 * k, lead: false });
  }
  sky.push([w + 10, horizon]);
  run(sky, 6.5, 2.4, 0.12 * D, 0.74 * D, MIST, 1.9);

  // Stars: tiny crossed stitches over the ridge.
  const star = (t: number) => {
    const x = r() * w, y = r() * Math.max(40, horizon - 215 * k), s = 1.6 + r() * 2.4, a = r() * 1.2;
    for (let i = 0; i < 2; i++) {
      const dx = Math.cos(a + i * 1.571) * s, dy = Math.sin(a + i * 1.571) * s;
      stitches.push({ x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, t: t + i * 0.09, c: mix(MIST, [40, 42, 50], 0.35 + r() * 0.35), hi: mix(MIST, [255, 255, 255], 0.4), w: 1.2, lead: false });
    }
  };
  for (let i = 0; i < 70; i++) star(D * (0.03 + 0.9 * (i / 70)));

  // The name: slanted satin stitches, scanned out of the page font's own letterforms, left to right.
  const mw = o.mask.width, mh = o.mask.height, px = o.mask.data;
  const inside = (x: number, y: number) => { const ix = x | 0, iy = y | 0; return ix >= 0 && iy >= 0 && ix < mw && iy < mh && px[(iy * mw + ix) * 4 + 3] > 120; };
  const satin: Stitch[] = [];
  const pitch = Math.max(1.35, o.fontSize * 0.0175) * dpr, slant = 0.32, longest = o.fontSize * 0.27 * dpr;
  const rows = o.y > 0 && mh > o.fontSize * dpr * 1.7 ? 2 : 1; // phones stack the two words
  for (let row = 0; row < rows; row++) {
    const y0 = Math.floor((mh * row) / rows), y1 = Math.floor((mh * (row + 1)) / rows);
    for (let x = -mh * slant; x < mw + mh * slant; x += pitch) {
      let start = -1;
      for (let y = y0; y <= y1; y++) {
        const hit = y < y1 && inside(x + (y - y0) * slant, y);
        if (hit && start < 0) start = y;
        if (!hit && start >= 0) {
          // Long runs are broken into shorter, staggered stitches the way a machine fills a wide shape.
          let a = start;
          const jitter = longest * (0.55 + r() * 0.45);
          let next = Math.min(y, a + (y - start > longest ? jitter : longest));
          while (a < y - 0.5) {
            const tone = 0.5 + 0.5 * Math.sin(a * 0.02 + x * 0.004), nz = r();
            satin.push({
              x1: o.x + (x + (a - y0) * slant) / dpr, y1: o.y + a / dpr, x2: o.x + (x + (next - y0) * slant) / dpr, y2: o.y + next / dpr, t: 0,
              c: mix(COPPER_DARK, COPPER, 0.35 + 0.5 * tone + nz * 0.15), hi: mix(COPPER, COPPER_LIGHT, 0.35 + 0.45 * tone), w: (pitch / dpr) * 1.12, lead: true,
            });
            a = next; next = Math.min(y, a + longest);
          }
          start = -1;
        }
      }
    }
  }
  const nameFrom = 0.24 * D;
  satin.forEach((s, i) => { const u = i / satin.length; s.t = nameFrom + (D - nameFrom) * (u + 0.035 * Math.sin(u * Math.PI * 2)); });
  stitches.push(...satin);
  stitches.sort((a, b) => a.t - b.t);

  // Linen: a fine twill, painted once.
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = "#201f25"; g.fillRect(0, 0, w, h);
  g.lineWidth = 1;
  for (let i = 0; i < 2; i++) {
    g.strokeStyle = i ? "rgba(0,0,0,.17)" : "rgba(190,207,212,.035)";
    g.beginPath();
    for (let x = -h + i * 2; x < w; x += 4) { g.moveTo(x, h); g.lineTo(x + h, 0); }
    g.stroke();
  }
  const light = g.createRadialGradient(cx, horizon, 0, cx, horizon, Math.max(w, h) * 0.7);
  light.addColorStop(0, "rgba(120,132,146,.14)"); light.addColorStop(1, "rgba(12,12,16,.5)");
  g.fillStyle = light; g.fillRect(0, 0, w, h);
  g.lineCap = "round"; n.lineCap = "round";

  /** Lay one stitch: soft drop into the cloth, the thread, then the light along its middle. */
  const lay = (s: Stitch) => {
    g.lineWidth = s.w * 1.15; g.strokeStyle = "rgba(0,0,0,.34)";
    g.beginPath(); g.moveTo(s.x1 + 0.6, s.y1 + 1.1); g.lineTo(s.x2 + 0.6, s.y2 + 1.1); g.stroke();
    g.lineWidth = s.w; g.strokeStyle = s.c;
    g.beginPath(); g.moveTo(s.x1, s.y1); g.lineTo(s.x2, s.y2); g.stroke();
    g.lineWidth = s.w * 0.42; g.strokeStyle = s.hi;
    g.beginPath(); g.moveTo(s.x1 + (s.x2 - s.x1) * 0.28, s.y1 + (s.y2 - s.y1) * 0.28); g.lineTo(s.x1 + (s.x2 - s.x1) * 0.72, s.y1 + (s.y2 - s.y1) * 0.72); g.stroke();
  };

  let index = 0, t0 = 0, asked = false, sheen = -1, stopped = false, done = false, extra = D;
  let nx = o.x, ny = o.y + o.fontSize * 0.5, seen = false;
  const end = () => { if (!done) { done = true; onDone(); } };

  /** The needle and its thread, on their own canvas so the cloth is never repainted. */
  const needle = (time: number, alpha: number) => {
    n.setTransform(dpr, 0, 0, dpr, 0, 0); n.clearRect(0, 0, w, h);
    if (alpha <= 0.01) return;
    const bob = Math.sin(time * 9) * 5, tx = nx + 6, ty = ny - 6 + bob;
    n.globalAlpha = alpha;
    n.strokeStyle = "rgba(223,133,93,.85)"; n.lineWidth = 1.5;
    n.beginPath(); n.moveTo(tx + 34, ty - 46);
    n.bezierCurveTo(tx + 90, ty - 150 + bob * 2, tx + 150 + Math.sin(time * 0.9) * 30, ty + 20, w + 30, horizon - 190 * k + Math.sin(time * 0.7) * 18); n.stroke();
    n.strokeStyle = "#e9eef0"; n.lineWidth = 2.6; n.beginPath(); n.moveTo(tx + 34, ty - 46); n.lineTo(tx + 6, ty - 8); n.stroke();
    n.lineWidth = 1.3; n.beginPath(); n.moveTo(tx + 6, ty - 8); n.lineTo(tx, ty); n.stroke();
    n.globalAlpha = 1;
  };

  /** Light crossing the finished satin, clipped to the letters. */
  const mask: Surface = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(mw, mh) : Object.assign(document.createElement("canvas"), { width: mw, height: mh });
  (mask.getContext("2d") as Ctx | null)?.putImageData(o.mask, 0, 0);
  const shine = (u: number) => {
    n.setTransform(1, 0, 0, 1, 0, 0); n.clearRect(0, 0, w * dpr, h * dpr);
    if (u <= 0 || u >= 1) return;
    const x = o.x * dpr, y = o.y * dpr, e = u * u * (3 - 2 * u), at = x - mw * 0.3 + mw * 1.6 * e, band = mw * 0.2;
    n.drawImage(mask, x, y);
    n.globalCompositeOperation = "source-in";
    const l = n.createLinearGradient(at - band, y, at + band, y + mh * 0.5);
    l.addColorStop(0, "rgba(255,236,220,0)"); l.addColorStop(0.5, "rgba(255,236,220,.62)"); l.addColorStop(1, "rgba(255,236,220,0)");
    n.fillStyle = l; n.fillRect(x, y, mw, mh);
    n.globalCompositeOperation = "source-over";
  };

  if (o.still) { stitches.forEach(lay); return { finish: end, stop() {} }; }

  const frame = (now: number) => {
    if (stopped) return;
    if (!t0) t0 = now;
    const time = (now - t0) / 1000;
    let lead: Stitch | undefined;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    while (index < stitches.length && stitches[index].t <= time) { const s = stitches[index++]; lay(s); if (s.lead) lead = s; }
    if (lead) {
      if (!seen) { nx = lead.x2; ny = lead.y1; seen = true; }
      nx += (lead.x2 - nx) * 0.22; ny += ((lead.y1 + lead.y2) / 2 - ny) * 0.08;
    }
    if (time < D) needle(time, seen ? Math.min(1, (time - nameFrom) * 2) * Math.min(1, (D - time) * 2.5) : 0);
    else if (!asked && sheen < 0) {
      // Still loading: the sky keeps gaining stars, so the piece never looks stuck.
      n.clearRect(0, 0, w * 2, h * 2);
      if (time > extra) { extra = time + 0.24; star(time); }
    } else {
      if (sheen < 0) sheen = time;
      const u = (time - sheen) / SHEEN;
      shine(u);
      if (u >= 0.72) end();
      if (u >= 1) return;
    }
    raf(frame);
  };
  raf(frame);
  return { finish() { asked = true; }, stop() { stopped = true; } };
}
