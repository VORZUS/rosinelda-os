"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play, Square } from "lucide-react";

export function ProductPreview({ children, source, title }: { children: ReactNode; source?: string; title: string }) {
  const [active, setActive] = useState(false);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    function stop() { setActive(false); setVisible(false); }
    window.addEventListener("rosinelda-preview-start", stop);
    return () => window.removeEventListener("rosinelda-preview-start", stop);
  }, []);

  function start(manual: boolean) {
    if (!source || (!manual && (matchMedia("(prefers-reduced-motion: reduce)").matches ||
        (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData))) return;
    window.dispatchEvent(new Event("rosinelda-preview-start"));
    setFailed(false);
    setActive(true);
  }

  useEffect(() => {
    if (active && player.current) void player.current.play().catch(() => setVisible(false));
  }, [active]);

  return (
    <div className="relative" onPointerEnter={event => { if (event.pointerType === "mouse") start(false); }}
      onPointerLeave={event => { if (event.pointerType === "mouse") { setActive(false); setVisible(false); } }}>
      {children}
      {source && <button type="button"
        aria-label={active ? `Detener video de ${title}` : `Reproducir video de ${title}`}
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-focus"
        onClick={() => active ? (setActive(false), setVisible(false)) : start(true)}>
        {active ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        {active ? "Detener video" : "Ver video"}
      </button>}
      {active && source && <video ref={player} muted loop playsInline preload="none" src={source}
        aria-label={`Video de ${title}`} className={`product-preview-video ${visible && !failed ? "is-visible" : ""}`}
        onPlaying={() => setVisible(true)} onError={() => { setFailed(true); setActive(false); setVisible(false); }} />}
      {failed && <p role="status" className="text-sm text-muted">Video no disponible.</p>}
    </div>
  );
}
