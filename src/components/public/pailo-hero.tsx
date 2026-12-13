"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";

export function PailoHero({ children, source }: { children: ReactNode; source: string }) {
  const pausedByUser = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  function reportPlayError(error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    console.warn("PAILO: no se pudo iniciar la reproducción", error);
    setFailed(true);
  }

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    function applyPreference() {
      if (!player) return;
      if (motion.matches || document.hidden) {
        player.autoplay = false;
        player.pause();
      }
      else if (!connection?.saveData && !pausedByUser.current) {
        player.muted = true;
        player.autoplay = true;
        void player.play().catch(reportPlayError);
      }
    }
    applyPreference();
    motion.addEventListener("change", applyPreference);
    document.addEventListener("visibilitychange", applyPreference);
    return () => {
      motion.removeEventListener("change", applyPreference);
      document.removeEventListener("visibilitychange", applyPreference);
    };
  }, [source]);

  function toggle() {
    const player = video.current;
    if (!player) return;
    if (!player.paused) { pausedByUser.current = true; player.autoplay = false; player.pause(); return; }
    pausedByUser.current = false;
    if (failed) {
      setFailed(false);
      if (player.error) player.load();
    }
    player.muted = true;
    void player.play().catch(reportPlayError);
  }

  return (
    <figure className="cinema-screen">
      <div className="relative aspect-[16/10]">
        {children}
        <video ref={video} src={source} aria-hidden="true" muted loop playsInline preload="none"
          className={`pointer-events-none absolute inset-0 size-full bg-[#2b170e] object-cover object-center transition-opacity duration-500 motion-reduce:transition-none ${ready && !failed ? "opacity-100" : "opacity-0"}`}
          onPlaying={() => { setReady(true); setPlaying(true); setFailed(false); }}
          onPause={() => setPlaying(false)}
          onError={event => {
            console.warn("PAILO: error multimedia", event.currentTarget.error?.code);
            setFailed(true);
            setPlaying(false);
          }} />
      </div>
      <figcaption className="cinema-caption">
        <span>El placer de saborear</span>
        <button type="button" onClick={toggle} aria-label={playing ? "Pausar video de PAILO" : "Reproducir video de PAILO"}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-white/50 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
        </button>
        {failed && <span className="sr-only" role="status">El video no está disponible. Puedes volver a intentarlo.</span>}
      </figcaption>
      <span className="cinema-stamp" aria-hidden="true">1988<small>Desde</small></span>
    </figure>
  );
}
