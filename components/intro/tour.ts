// Hidden walk through the whole page while the opening covers it. Called by components/intro/intro.tsx.
// Chrome compiles its paint shaders, decodes images and uploads textures the first time each thing is drawn; doing that
// here instead of under the visitor's first scroll removes 50 to 200 ms stalls. Nothing visible depends on it.
import { ScrollTrigger } from "gsap/ScrollTrigger";

const STEP_MS = 40; // long enough for a screen of tiles to raster before moving on

/** Visit the page from one screen height to another in steps, holding on each, then return to the top with one-shot reveals unplayed. */
export async function tour(cover: HTMLElement, from: number, to: number, step: number, stopped: () => boolean, hold = STEP_MS, back = false) {
  const go = (y: number) => { if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y); };
  const end = Math.min(document.documentElement.scrollHeight - innerHeight, to * innerHeight);
  if (location.hash || end < innerHeight * 0.5) return;
  const once = ScrollTrigger.getAll().filter(t => t.vars.once);
  once.forEach(t => t.disable(false));
  // A fully opaque cover lets Chrome skip drawing what is behind it, which would defeat the point.
  cover.style.opacity = "0.998";
  for (let y = from * innerHeight; y < end && !stopped(); y += innerHeight * step) { go(y); await new Promise(r => setTimeout(r, hold)); }
  // Scrolling up paints some layers for the first time too.
  if (back) for (let y = end; y > from * innerHeight && !stopped(); y -= innerHeight * step) { go(y); await new Promise(r => setTimeout(r, STEP_MS)); }
  go(0);
  once.forEach(t => t.enable(false));
  await new Promise(r => setTimeout(r, 120));
  cover.style.opacity = "";
}
