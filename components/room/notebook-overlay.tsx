"use client";
// Full-screen accessible dialog that shows the TotalTex notebook flipbook (served from /notebook/index.html).
// Opened by room-scene.tsx for the notebook hotspot. Esc and the close button call onClose.
import { useEffect, useRef, useState } from "react";
import { INTRO, ROOM } from "@/lib/content";

/** Mounts the dialog only while open so its loading state starts fresh each time. */
export function NotebookOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <NotebookDialog onClose={onClose} /> : null;
}

function NotebookDialog({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    close.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // The close button is the only control outside the iframe, so Tab stays on it.
      if (e.key === "Tab") { e.preventDefault(); close.current?.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  return <div className="notebook-overlay" role="dialog" aria-modal="true" aria-label={ROOM.cards.notebook.title}>
    <iframe className="notebook-frame" src="/notebook/index.html" title={ROOM.cards.notebook.title} onLoad={() => setLoaded(true)} />
    {!loaded && <p className="notebook-loading t-label" role="status">{INTRO.label}</p>}
    <button ref={close} type="button" className="notebook-close" onClick={onClose}>{ROOM.close}</button>
  </div>;
}
