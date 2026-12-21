"use client";
// The TotalTex 2027 flipbook, opened from the notebook on the desk. Used by components/room/room-scene.tsx.
// One continuous move: the camera dives at the cover, this overlay puts the same cover at the same place on screen,
// carries it forward to where the real book sits, then the live book takes over underneath it.
// The iframe is mounted and loaded long before it is needed, so nothing pops in at the end.
import { useEffect, useRef, useState } from "react";
import { ROOM } from "@/lib/content";

export type CoverRect = { x: number; y: number; w: number; h: number };
const GROW = "cubic-bezier(.16, .8, .24, 1)";
const SHRINK = "cubic-bezier(.5, 0, .2, 1)";

/** Transform that places an element of rect a exactly over rect b. */
const over = (a: CoverRect, b: CoverRect) => `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(${b.w / a.w}, ${b.h / a.h})`;

export function NotebookOverlay({ open, from, onClose }: { open: boolean; from: CoverRect | null; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const cover = useRef<HTMLImageElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [shown, setShown] = useState(false);
  const leaving = useRef(false);

  /** Where the closed book's front cover sits inside the reader, or a centred page if it has been turned. */
  const landing = (): CoverRect => {
    const img = frame.current?.contentDocument?.querySelector<HTMLImageElement>('img[alt="Front cover"]');
    const r = img?.getBoundingClientRect();
    if (r && r.width > 40) return { x: r.left, y: r.top, w: r.width, h: r.height };
    const h = innerHeight * 0.78, w = h * ((from?.w ?? 0.7) / (from?.h ?? 1));
    return { x: (innerWidth - w) / 2, y: (innerHeight - h) / 2 - 20, w, h };
  };

  // Carry the cover forward, then reveal the live book once it has loaded.
  useEffect(() => {
    if (!open || shown) return;
    const img = cover.current!, bg = back.current!, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stop = false;
    const to = landing(), start = from ?? to, ms = still ? 0 : 1250;
    root.current!.dataset.open = "";
    Object.assign(img.style, { left: to.x + "px", top: to.y + "px", width: to.w + "px", height: to.h + "px" });
    img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 0 : 200, fill: "forwards" });
    bg.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.8, easing: "ease-out", fill: "forwards" });
    const move = img.animate([{ transform: over(to, start) }, { transform: "none" }], { duration: ms, easing: GROW, fill: "both" });
    void move.finished.then(() => { if (!stop) setShown(true); }).catch(() => {});
    return () => { stop = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per opening; the rectangles are read at that moment
  }, [open]);

  useEffect(() => {
    if (!shown || !loaded || leaving.current) return;
    frame.current!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: "ease-out", fill: "forwards" });
    const fade = cover.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 320, fill: "forwards" });
    close.current?.focus();
    return () => fade.cancel();
  }, [shown, loaded]);

  /** The same move backwards: the cover settles onto the desk, then the camera pulls away. */
  const leave = async () => {
    if (leaving.current) return;
    leaving.current = true;
    const img = cover.current!, bg = back.current!, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = landing(), end = from ?? at, ms = still ? 0 : 950;
    Object.assign(img.style, { left: at.x + "px", top: at.y + "px", width: at.w + "px", height: at.h + "px" });
    await img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: still ? 0 : 260, fill: "forwards" }).finished;
    frame.current!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 0 : 260, fill: "forwards" });
    bg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: "ease-in", fill: "forwards" });
    await img.animate([{ transform: "none" }, { transform: over(at, end) }], { duration: ms, easing: SHRINK, fill: "both" }).finished;
    onClose();
    await img.animate([{ opacity: 1 }, { opacity: 0 }], { duration: still ? 0 : 260, fill: "forwards" }).finished;
    [img, bg, frame.current!].forEach(n => n.getAnimations().forEach(a => a.cancel()));
    delete root.current?.dataset.open;
    leaving.current = false;
    setShown(false);
  };
  const leaveRef = useRef(leave);
  useEffect(() => { leaveRef.current = leave; });
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); void leaveRef.current(); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [open]);

  return <div ref={root} className="notebook-overlay" role="dialog" aria-modal="true" aria-label={ROOM.cards.notebook.title} inert={!open}>
    <div ref={back} className="notebook-back" />
    <iframe ref={frame} className="notebook-frame" src="/notebook/index.html" title={ROOM.cards.notebook.title} onLoad={() => setLoaded(true)} />
    {/* eslint-disable-next-line @next/next/no-img-element -- must be the exact file the 3D cover and the reader use, already in cache */}
    <img ref={cover} className="notebook-cover" src="/notebook/pages/front.webp" alt="" decoding="async" />
    <button ref={close} type="button" className="notebook-close" onClick={() => void leave()}>{ROOM.close}</button>
  </div>;
}
