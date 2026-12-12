"use client";

import { useRef, useState, type ReactNode, type ToggleEvent } from "react";

export function ContestVideoPlayer({ summary, title, description, source, poster, descriptionId }: {
  summary: ReactNode;
  title: string;
  description: string;
  descriptionId: string;
  source: string;
  poster?: string;
}) {
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);

  function toggle(event: ToggleEvent<HTMLDetailsElement>) {
    if (event.currentTarget.open) setOpened(true);
    else player.current?.pause();
  }

  return (
    <details className="group rounded-card border border-border bg-surface p-4" onToggle={toggle}>
      {summary}
      <div className="pt-4">
        <p className="mb-3 text-sm leading-6 text-muted" id={descriptionId}>{description}</p>
        {opened && !failed ? (
          <video
            aria-describedby={descriptionId}
            aria-label={`Video de ${title}`}
            className="aspect-video w-full rounded-control border border-border bg-black object-contain"
            controls
            muted
            onError={() => setFailed(true)}
            playsInline
            preload="none"
            poster={poster}
            ref={player}
            src={source}
          />
        ) : null}
        {failed ? <p className="text-sm text-muted" role="status">
          El video no está disponible. Puedes seguir consultando la foto y la descripción de la ficha.
        </p> : null}
      </div>
    </details>
  );
}
