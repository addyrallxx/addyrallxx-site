"use client";
// The document sky can wait while the opaque room covers the first viewport.
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const Sky = dynamic(() => import("@/components/sky/sky").then(module => module.Sky), { ssr: false });

/** Start the shared sky after the room stops covering the viewport. */
export function DeferredSky() {
  const [needed, setNeeded] = useState(false);
  useEffect(() => {
    const room = document.querySelector(".room-scene");
    if (!room) {
      const frame = requestAnimationFrame(() => setNeeded(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio > .8) return;
      observer.disconnect();
      setNeeded(true);
    }, { threshold: .8 });
    observer.observe(room);
    return () => observer.disconnect();
  }, []);
  return needed ? <Sky /> : <div className="sky" aria-hidden="true" />;
}
