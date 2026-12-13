"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Play, Square } from "lucide-react";

export function ProductPreview({ children, source, title, className }: { children: ReactNode; source?: string; title: string; className: string }) {
  const [active, setActive] = useState(false);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const requested = useRef(false);

  function stop() {
    const video = player.current;
    requested.current = false;
    if (video?.hasAttribute("src")) {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
    setActive(false);
    setVisible(false);
  }

  useEffect(() => {
    function stopOther(event: Event) {
      if ((event as CustomEvent<HTMLVideoElement>).detail !== player.current) stop();
    }
    window.addEventListener("rosinelda-preview-start", stopOther);
    return () => window.removeEventListener("rosinelda-preview-start", stopOther);
  }, []);

  function start(manual: boolean) {
    const video = player.current;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (!video || !source || requested.current || (!manual && connection?.saveData)) return;
    window.dispatchEvent(new CustomEvent("rosinelda-preview-start", { detail: video }));
    requested.current = true;
    setFailed(false);
    setActive(true);
    video.defaultMuted = true;
    video.muted = true;
    video.src = source;
    void video.play().catch(error => {
      if (!requested.current || (error instanceof DOMException && error.name === "AbortError")) return;
      console.warn("Vista previa: no se pudo reproducir", error);
      stop();
      setFailed(true);
    });
  }

  return (
    <article className={className} onPointerEnter={event => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") start(false);
    }} onPointerLeave={event => {
      if (event.pointerType === "mouse" || event.pointerType === "pen") stop();
    }}>
      <div className="relative">
      {children}
      {source && <button type="button"
        aria-label={active ? `Detener video de ${title}` : `Reproducir video de ${title}`}
        className="absolute right-2 top-2 z-10 grid size-11 place-items-center rounded-full bg-black/65 text-white hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-focus"
        onClick={() => active ? stop() : start(true)}>
        {active ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      </button>}
      {source && <video ref={player} muted loop playsInline preload="none"
        aria-label={`Video de ${title}`} className={`product-preview-video ${visible && !failed ? "is-visible" : ""}`}
        onPlaying={() => { if (requested.current) setVisible(true); }}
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
