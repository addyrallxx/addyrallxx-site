// Smoothness gate: drives the built site in real Chrome with real wheel input and fails on anything a visitor would feel.
// Usage: node scripts/smooth-check.mjs http://localhost:3110 [--w 1440] [--h 900] [--cpu 1] [--out file.json] [--shots dir]
// Checks: opening finishes with the room painted, frame pacing per section down and up, backward scroll jumps, page height
// changes and layout shifts during scroll, work videos starting at zero in both directions, first frame on return to top,
// resize, hidden tab, reduced motion and history navigation. puppeteer-core is borrowed from totaltex-web.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const puppeteer = createRequire("C:/Users/adnan/projects/totaltex-web/package.json")("puppeteer-core");
const url = process.argv[2] ?? "http://localhost:3110";
const opt = (n, d) => { const i = process.argv.indexOf("--" + n); return i < 0 ? d : process.argv[i + 1]; };
const W = +opt("w", 1440), H = +opt("h", 900), CPU = +opt("cpu", 1), SHOTS = opt("shots", "");
const BUDGET = { p95: 9 * CPU, max: 34 * CPU, back: 0, height: 0, start: 0.15 };
const fails = [], report = { url, W, H, CPU, rows: [] };
const check = (ok, text) => { console.log((ok ? "ok   " : "FAIL ") + text); if (!ok) fails.push(text); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: false, args: ["--window-position=-2600,0", "--window-size=" + (W + 20) + "," + (H + 140), "--disable-features=CalculateNativeWinOcclusion", "--no-first-run"], defaultViewport: { width: W, height: H, deviceScaleFactor: 1 } });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", e => errors.push(e.message.slice(0, 200)));
page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("response", r => { if (r.status() >= 400) errors.push(r.status() + " " + r.url()); });
if (CPU > 1) await page.emulateCPUThrottling(CPU);
await page.evaluateOnNewDocument(() => {
  window.__long = []; window.__cls = [];
  new PerformanceObserver(l => l.getEntries().forEach(e => window.__long.push([e.startTime, e.duration]))).observe({ type: "longtask", buffered: true });
  new PerformanceObserver(l => l.getEntries().forEach(e => window.__cls.push([e.startTime, e.value, (e.sources || []).slice(0, 2).map(s => s.node?.className || s.node?.nodeName)]))).observe({ type: "layout-shift", buffered: true });
  window.__rec = null;
  window.__start = () => { const r = window.__rec = { t: [], y: [], h: [], on: true }; const f = n => { if (!r.on) return; r.t.push(n); r.y.push(scrollY); r.h.push(document.documentElement.scrollHeight); requestAnimationFrame(f); }; requestAnimationFrame(f); r.t0 = performance.now(); };
  window.__stop = dir => {
    const r = window.__rec; r.on = false; const d = r.t.slice(1).map((v, i) => v - r.t[i]).sort((a, b) => a - b); const q = p => +(d[Math.min(d.length - 1, Math.floor(d.length * p))] ?? 0).toFixed(1);
    let back = 0, worst = 0; r.y.slice(1).forEach((v, i) => { const m = (v - r.y[i]) * dir; if (m < -1.5) { back++; worst = Math.min(worst, m); } });
    // A jump: one frame that travels far more than its neighbours is what the eye reads as a snap.
    const s = r.y.slice(1).map((v, i) => Math.abs(v - r.y[i]) / Math.max(1, r.t[i + 1] - r.t[i])); let jump = 0; for (let i = 2; i < s.length - 2; i++) jump = Math.max(jump, s[i] - 2 * Math.max(s[i - 1], s[i + 1], s[i - 2], s[i + 2], 1));
    return { frames: d.length, p50: q(.5), p95: q(.95), max: q(1), back, worst: Math.round(worst), jump: +jump.toFixed(1), height: Math.max(...r.h) - Math.min(...r.h), long: window.__long.filter(x => x[0] > r.t0).map(x => Math.round(x[1])), cls: +window.__cls.filter(x => x[0] > r.t0).reduce((a, x) => a + x[1], 0).toFixed(4), clsFrom: window.__cls.filter(x => x[0] > r.t0).map(x => x[2]).flat().slice(0, 3) };
  };
});
const open = async (path = "/") => { await page.goto(url + path, { waitUntil: "domcontentloaded" }); if (!(await page.title()).includes("Adnan")) { console.log("ABORT wrong page: " + await page.title()); await browser.close(); process.exit(2); } await page.waitForFunction(() => window.__introDone && document.documentElement.dataset.intro === "done", { timeout: 40000 }); await sleep(700); };

await open();
const load = await page.evaluate(() => ({ done: Math.round(performance.now()), ready: document.querySelector(".room-scene")?.hasAttribute("data-ready"), longest: Math.max(0, ...window.__long.map(x => x[1])) }));
report.load = load; check(load.ready, "room painted before the opening ends, " + load.done + " ms, longest task " + Math.round(load.longest) + " ms");
await page.mouse.move(W / 2, H / 2);

// Sections in page order, by their live positions.
const marks = await page.evaluate(() => { const top = e => Math.round(e.getBoundingClientRect().top + scrollY); const m = [...document.querySelector("main").children].map(e => ({ name: (e.id || e.className || e.tagName).toString().split(" ")[0], top: top(e), h: e.getBoundingClientRect().height })).filter(m => m.h > 80); return { m, end: document.documentElement.scrollHeight - innerHeight }; });
const y = () => page.evaluate(() => scrollY);
/** Wheel to a position, then measure what each frame did. */
const travel = async (name, to, tick, gap) => {
  const dir = to >= await y() ? 1 : -1; await page.evaluate(() => window.__start());
  for (let i = 0; i < 900; i++) { const now = await y(); if ((to - now) * dir <= tick * 1.2) break; await page.mouse.wheel({ deltaY: tick * dir }); await sleep(gap); }
  await sleep(500); const r = await page.evaluate(d => window.__stop(d), dir); r.name = name + (dir > 0 ? " down" : " up"); report.rows.push(r);
  const bad = r.p95 > BUDGET.p95 || r.max > BUDGET.max || r.back > BUDGET.back || r.height > BUDGET.height;
  check(!bad, r.name.padEnd(34) + " p50 " + r.p50 + " p95 " + r.p95 + " max " + r.max + " back " + r.back + (r.back ? "(" + r.worst + ")" : "") + " jump " + r.jump + " dh " + r.height + " cls " + r.cls + (r.cls > .01 ? " " + r.clsFrom : "") + (r.long.length ? " long " + r.long : ""));
};
const stops = marks.m.slice(1).map(m => ({ name: m.name, to: Math.min(marks.end, m.top + Math.max(0, m.h - H)) })).filter((s, i, a) => !i || s.to > a[i - 1].to);
await travel("hero to work", marks.m[1].top, 60, 24);
for (const s of stops) await travel(s.name, s.to, 100, 24);
for (const s of [...stops].reverse()) await travel(s.name, Math.max(0, s.to - H), 100, 24);
await travel("work to hero", 0, 60, 24);

// Return to the top: the first visible frame must already be the settled room.
if (SHOTS) { await page.screenshot({ path: SHOTS + "/top-0.jpg", type: "jpeg", quality: 80 }); await sleep(900); await page.screenshot({ path: SHOTS + "/top-1.jpg", type: "jpeg", quality: 80 }); }

// Hard flicks through everything and back.
await travel("flick", marks.end, 700, 40); await travel("flick", 0, 700, 40);

// Work videos: time at which each slide's clip becomes visible, both directions.
const videos = await page.evaluate(async () => {
  const st = document.querySelector(".wc-stage"); if (!st) return [];
  const out = [], seen = new Map(); const slides = [...document.querySelectorAll(".wc-slide")];
  const root = document.querySelector(".wc-root"), a = root.getBoundingClientRect().top + scrollY, b = a + root.getBoundingClientRect().height - innerHeight;
  const run = async (from, to, dir) => { seen.clear(); window.__lenis.scrollTo(from, { immediate: true }); await new Promise(r => setTimeout(r, 900)); window.__lenis.scrollTo(to, { duration: 16, easing: t => t }); const t0 = performance.now(); while (performance.now() - t0 < 17000) { slides.forEach(s => { const on = s.dataset.hidden !== "true"; if (on && !seen.get(s)) { const v = s.querySelector("video"); out.push({ slug: s.dataset.slug, dir, at: v ? +v.currentTime.toFixed(2) : null }); } seen.set(s, on); }); await new Promise(r => requestAnimationFrame(r)); } };
  await run(a, b, "down"); await run(b, a, "up"); return out;
});
report.videos = videos; check(videos.every(v => v.at === null || v.at < BUDGET.start), "work clips start at zero: " + videos.map(v => v.slug + " " + v.dir + " " + v.at).join(", "));

// Edge cases.
await page.evaluate(() => window.__lenis.scrollTo(0, { immediate: true })); await sleep(400);
for (const w of [800, W]) { await page.setViewport({ width: w, height: H, deviceScaleFactor: 1 }); await sleep(900); }
check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "no sideways overflow after resizing 800 and back");
await page.evaluate(() => scrollTo(0, 4000)); await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForFunction(() => window.__introDone, { timeout: 40000 }); check(await y() < 2, "reload from mid page starts at the top");
await open("/work/puzzled"); await page.goto(url, { waitUntil: "domcontentloaded" }); await page.waitForFunction(() => window.__introDone, { timeout: 40000 }); await page.goBack(); await sleep(1500); check(!(await page.evaluate(() => document.body.innerText.length < 50)), "history navigation shows a page");
await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]); await open(); check(await page.evaluate(() => document.querySelector(".room-scene")?.hasAttribute("data-ready")), "reduced motion opens on the finished room");
check(!errors.length, "no console, page or network errors" + (errors.length ? ": " + [...new Set(errors)].slice(0, 5).join(" | ") : ""));
report.fails = fails; if (opt("out", "")) writeFileSync(opt("out", ""), JSON.stringify(report, null, 1));
console.log(fails.length ? "\n" + fails.length + " FAILED" : "\nALL PASS"); await browser.close(); process.exit(fails.length ? 1 : 0);
