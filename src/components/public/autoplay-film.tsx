"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Image as ImageIcon, Pause, Play } from "lucide-react";

export function AutoplayFilm({ children, source, title, caption, presentation, poster, description }: {
  children?: ReactNode;
  source: string;
  title: string;
  caption?: string;
  presentation?: "catalog" | "product";
  poster?: string;
  description?: string | null;
}) {
  const pausedByUser = useRef(false);
  const playedByUser = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const descriptionId = useId();
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [photo, setPhoto] = useState(false);

  function reportPlayError(error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    console.warn("No se pudo iniciar el video", error);
    setFailed(true);
  }

  useEffect(() => {
    const player = video.current;
    if (!player) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const reduced = presentation === "product" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
    function syncPlayback() {
      if (!player) return;
      if (document.hidden || (reduced?.matches && !playedByUser.current)) {
        player.autoplay = false;
        player.pause();
      } else if (!pausedByUser.current && (!connection?.saveData || playedByUser.current)) {
        player.defaultMuted = true;
        player.muted = true;
        player.autoplay = true;
        void player.play().catch(reportPlayError);
      }
    }
    syncPlayback();
    reduced?.addEventListener("change", syncPlayback);
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      reduced?.removeEventListener("change", syncPlayback);
      document.removeEventListener("visibilitychange", syncPlayback);
    };
  }, [source, presentation]);

  function toggle() {
    const player = video.current;
    if (!player) return;
    if (!player.paused) { pausedByUser.current = true; player.autoplay = false; player.pause(); return; }
    pausedByUser.current = false;
    playedByUser.current = true;
    setPhoto(false);
    if (failed) {
      setFailed(false);
      if (player.error) player.load();
    }
    player.muted = true;
    void player.play().catch(reportPlayError);
  }

  function showPhoto() {
    const player = video.current;
    if (!player) return;
    if (photo) {
      toggle();
      return;
    }
    pausedByUser.current = true;
    player.autoplay = false;
    player.pause();
    setPhoto(true);
  }

  return (
    <figure className={presentation ? "featured-film overflow-hidden rounded-card bg-[#2b170e]" : caption ? "cinema-screen" : "featured-film"}>
      <div className={presentation ? "relative aspect-video" : "relative aspect-[16/10]"}>
        {children}
        <video ref={video} src={source} poster={poster}
          aria-hidden={presentation !== "product" || photo ? true : undefined}
          aria-label={presentation === "product" ? `Video de ${title}` : undefined}
          aria-describedby={description ? descriptionId : undefined}
          muted loop playsInline preload="none"
          className={`pointer-events-none absolute inset-0 size-full bg-[#2b170e] object-cover object-center transition-opacity duration-500 motion-reduce:transition-none ${!photo && !failed && (ready || (presentation === "catalog" && poster)) ? "opacity-100" : "opacity-0"}`}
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
        {description && <span id={descriptionId} className="sr-only">{description}</span>}
        {presentation === "product" && <button type="button" onClick={showPhoto} aria-pressed={photo}
          className="mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/50 px-3 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
          <ImageIcon size={14} aria-hidden="true" /> Foto
        </button>}
        <button type="button" onClick={toggle} aria-label={playing ? `Pausar video de ${title}` : `Reproducir video de ${title}`}
          className={`${presentation ? "inline-grid align-middle" : "grid"} size-11 shrink-0 place-items-center rounded-full border border-white/50 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`}>
          {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
        </button>
        {failed && <span className="sr-only" role="status">El video no está disponible. Puedes volver a intentarlo.</span>}
      </figcaption>
      {caption && <span className="cinema-stamp" aria-hidden="true">1988<small>Desde</small></span>}
    </figure>
  );
}
