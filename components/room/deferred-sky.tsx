"use client";
// The document sky starts while the opening covers the page, so its WebGL set-up never lands inside a scroll.
import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { onWarm } from "@/lib/warm";

/** Load the shared sky during warm-up. */
export function DeferredSky() {
  const [Sky, setSky] = useState<ComponentType | null>(null);
  useEffect(() => onWarm(() => import("@/components/sky/sky").then(({ Sky }) => setSky(() => Sky))), []);
  return Sky ? <Sky /> : <div className="sky" aria-hidden="true" />;
}
