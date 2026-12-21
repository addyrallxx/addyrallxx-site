// Arms section effects while the opening loader covers the page (lib/warm.ts), so no trigger, chunk or measurement
// is created in the middle of a scroll. The name is historical: it used to wait until a section was 1.5 screens away.
import { onWarm } from "@/lib/warm";

/** Run start() during warm-up, one section per task so the main thread keeps breathing. Returns its cleanup. */
export function whenNearby(element: Element, start: () => void | (() => void)) {
  let cleanup: void | (() => void);
  let disposed = false;
  const cancel = onWarm(() => new Promise<void>(resolve => {
    setTimeout(() => { if (!disposed && element.isConnected) cleanup = start(); resolve(); }, 0);
  }));
  return () => { disposed = true; cancel(); cleanup?.(); };
}
