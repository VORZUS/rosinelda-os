"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";

export function PailoHero({ children, source }: { children: ReactNode; source: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [enabled, setEnabled] = useState(false);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const container = frame.current;
    if (!container || connection?.saveData) return;
    let visible = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function update() {
      clearTimeout(timer);
      if (motion.matches) {
        setEnabled(false);
        setReady(false);
      } else if (visible && document.readyState === "complete") {
        timer = setTimeout(() => setEnabled(true), 800);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) video.current?.pause();
      update();
    }, { threshold: 0.25 });
    observer.observe(container);
    window.addEventListener("load", update);
    motion.addEventListener("change", update);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("load", update);
      motion.removeEventListener("change", update);
    };
  }, []);

  function toggle() {
    const player = video.current;
    if (!player) return;
    if (player.paused) void player.play().catch(() => setPaused(true));
    else player.pause();
  }

  return (
    <div ref={frame} className="relative">
      {children}
      {enabled && !failed && (
        <video ref={video} aria-hidden="true"
          className={`pointer-events-none absolute inset-0 size-full rounded-[1.25rem] object-cover ${ready ? "opacity-100" : "opacity-0"}`}
          autoPlay muted loop playsInline preload="none" src={source}
          onPlaying={() => { setReady(true); setPaused(false); }} onPause={() => setPaused(true)}
          onError={() => setFailed(true)} />
      )}
      {enabled && ready && !failed && (
        <div className="absolute inset-x-2 top-2 flex items-start justify-between gap-2 sm:inset-x-3 sm:top-3">
          <span className="rounded-control bg-primary px-2 py-1 text-xs font-semibold text-white">PAILO · personaje conceptual · video con IA</span>
          <button type="button" onClick={toggle}
            aria-label={paused ? "Reproducir video de PAILO" : "Pausar video de PAILO"}
            className="grid size-11 shrink-0 place-items-center rounded-control bg-primary text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            {paused ? <Play size={18} aria-hidden="true" /> : <Pause size={18} aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  );
}
