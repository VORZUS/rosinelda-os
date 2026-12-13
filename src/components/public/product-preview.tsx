"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play, Square } from "lucide-react";

export function ProductPreview({ children, source, title, className }: { children: ReactNode; source?: string; title: string; className: string }) {
  const [active, setActive] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const requested = useRef(false);
  const frame = useRef<number | null>(null);
  const attempt = useRef(0);

  function stop() {
    const video = player.current;
    if (!requested.current || !video) return;
    requested.current = false;
    if (frame.current !== null) video.cancelVideoFrameCallback(frame.current);
    frame.current = null;
    delete video.dataset.playing;
    video.pause();
    if (video.currentTime > 0) video.currentTime = 0;
    setActive(false);
  }

  useEffect(() => {
    const video = player.current;
    if (!video || !source) return;
    function stopOther(event: Event) {
      if ((event as CustomEvent<HTMLVideoElement>).detail !== player.current) stop();
    }
    window.addEventListener("rosinelda-preview-start", stopOther);

    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const observer = !connection?.saveData && "IntersectionObserver" in window
      ? new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        video.preload = "auto";
        if (!video.hasAttribute("src")) video.src = source;
        observer?.disconnect();
      }, { rootMargin: "120px 0px" })
      : null;
    observer?.observe(video);

    return () => {
      observer?.disconnect();
      if (frame.current !== null) video.cancelVideoFrameCallback(frame.current);
      frame.current = null;
      window.removeEventListener("rosinelda-preview-start", stopOther);
    };
  }, [source]);

  function start(manual: boolean, startedAt: number) {
    const video = player.current;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!video || !source || requested.current || (!manual && connection?.saveData)) return;
    window.dispatchEvent(new CustomEvent("rosinelda-preview-start", { detail: video }));
    requested.current = true;
    setFailed(false);
    setActive(true);
    video.defaultMuted = true;
    video.muted = true;
    delete video.dataset.firstFrameMs;
    video.dataset.readyAtHover = String(video.readyState);
    if (!video.hasAttribute("src")) video.src = source;
    else if (video.error) video.load();

    const playback = ++attempt.current;
    if (typeof video.requestVideoFrameCallback === "function") {
      frame.current = video.requestVideoFrameCallback((_now, metadata) => {
        frame.current = null;
        if (!requested.current || playback !== attempt.current) return;
        video.dataset.playing = "true";
        video.dataset.firstFrameMs = String(Math.round(Math.max(0, metadata.expectedDisplayTime - startedAt)));
      });
    }
    void video.play().catch(error => {
      if (!requested.current || playback !== attempt.current || (error instanceof DOMException && error.name === "AbortError")) return;
      console.warn("Vista previa: no se pudo reproducir", error);
      stop();
      setFailed(true);
    });
  }

  return (
    <article className={className} onPointerEnter={event => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") start(false, event.timeStamp);
    }} onPointerLeave={event => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") stop();
    }}>
      <div className="relative">
      {children}
      {source && <button type="button"
        aria-label={active ? `Detener video de ${title}` : `Reproducir video de ${title}`}
        className="absolute right-2 top-2 z-10 grid size-11 place-items-center rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-focus"
        onClick={event => active ? stop() : start(true, event.timeStamp)}>
        {active ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>}
      {source && <video ref={player} muted loop playsInline preload="none"
        aria-hidden="true" className="product-preview-video"
        onPlaying={event => {
          const video = event.currentTarget;
          if (requested.current && typeof video.requestVideoFrameCallback !== "function") video.dataset.playing = "true";
        }}
        onError={event => {
          if (!requested.current) return;
          console.warn("Vista previa: error multimedia", event.currentTarget.error?.code);
          stop();
          setFailed(true);
        }} />}
      {failed && <p role="status" className="text-sm text-muted">Video no disponible.</p>}
      </div>
    </article>
  );
}
