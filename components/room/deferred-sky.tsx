"use client";
// The document sky can wait while the opaque room covers the first viewport.
import { useEffect, useState } from "react";
import type { ComponentType } from "react";



/** Start the shared sky after the room stops covering the viewport. */
export function DeferredSky() {
  const [Sky, setSky] = useState<ComponentType | null>(null);
  useEffect(() => {
    let disposed = false;
    const load = () => { void import("@/components/sky/sky").then(({ Sky }) => { if (!disposed) setSky(() => Sky); }).catch(() => {}); };
    const room = document.querySelector(".room-scene");
    if (!room) {
      const frame = requestAnimationFrame(load);
      return () => { disposed = true; cancelAnimationFrame(frame); };
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio > .8) return;
      observer.disconnect();
      load();
    }, { threshold: .8 });
    observer.observe(room);
    return () => { disposed = true; observer.disconnect(); };
  }, []);
  return Sky ? <Sky /> : <div className="sky" aria-hidden="true" />;
}
