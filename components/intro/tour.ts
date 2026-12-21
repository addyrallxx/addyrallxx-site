// Hidden walk through the whole page while the opening covers it. Called by components/intro/intro.tsx.
// Chrome compiles its paint shaders, decodes images and uploads textures the first time each thing is drawn; doing that
// here instead of under the visitor's first scroll removes 50 to 200 ms stalls. Nothing visible depends on it.
import { ScrollTrigger } from "gsap/ScrollTrigger";

const STEP_MS = 42; // long enough for a screen of tiles to raster before moving on

/** Visit every screen of the page once, then return to the top with all one-shot reveals still unplayed. */
export async function tour(cover: HTMLElement, stopped: () => boolean) {
  const to = (y: number) => { if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true }); else window.scrollTo(0, y); };
  const end = document.documentElement.scrollHeight - innerHeight;
  if (location.hash || end < innerHeight * 0.5) return;
  const once = ScrollTrigger.getAll().filter(t => t.vars.once);
  once.forEach(t => t.disable(false));
  // A fully opaque cover lets Chrome skip drawing what is behind it, which would defeat the point.
  cover.style.opacity = "0.998";
  for (let y = 0; y < end && !stopped(); y += innerHeight * 0.7) { to(y); await new Promise(r => setTimeout(r, STEP_MS)); }
  if (!stopped()) { to(end); await new Promise(r => setTimeout(r, STEP_MS)); }
  to(0);
  once.forEach(t => t.enable(false));
  await new Promise(r => setTimeout(r, 120));
  cover.style.opacity = "";
}
