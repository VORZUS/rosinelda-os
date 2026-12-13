"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play } from "lucide-react";

export function AutoplayFilm({ children, source, title, caption }: {
  children: ReactNode;
  source: string;
  title: string;
  caption?: string;
}) {
  const pausedByUser = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  function reportPlayError(error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    console.warn("No se pudo iniciar el video", error);
    setFailed(true);
  }

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    function syncPlayback() {
      if (!player) return;
      if (document.hidden) {
        player.pause();
      } else if (!connection?.saveData && !pausedByUser.current) {
        player.defaultMuted = true;
        player.muted = true;
        player.autoplay = true;
        void player.play().catch(reportPlayError);
      }
    }
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => document.removeEventListener("visibilitychange", syncPlayback);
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
    <figure className={caption ? "cinema-screen" : "featured-film"}>
      <div className="relative aspect-[16/10]">
        {children}
        <video ref={video} src={source} aria-hidden="true" muted loop playsInline preload="none"
          className={`pointer-events-none absolute inset-0 size-full bg-[#2b170e] object-cover object-center transition-opacity duration-500 motion-reduce:transition-none ${ready && !failed ? "opacity-100" : "opacity-0"}`}
          onPlaying={() => { setReady(true); setPlaying(true); setFailed(false); }}
          onPause={() => setPlaying(false)}
          onError={event => {
            console.warn("Error multimedia", event.currentTarget.error?.code);
            setFailed(true);
            setPlaying(false);
          }} />
      </div>
      <figcaption className={caption ? "cinema-caption" : "featured-film-controls"}>
        {caption && <span>{caption}</span>}
        <button type="button" onClick={toggle} aria-label={playing ? `Pausar video de ${title}` : `Reproducir video de ${title}`}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-white/50 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
        </button>
        {failed && <span className="sr-only" role="status">El video no está disponible. Puedes volver a intentarlo.</span>}
      </figcaption>
      {caption && <span className="cinema-stamp" aria-hidden="true">1988<small>Desde</small></span>}
    </figure>
  );
}
