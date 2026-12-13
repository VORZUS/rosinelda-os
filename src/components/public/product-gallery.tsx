"use client";

import { useId, useState, type ReactNode } from "react";

export function ProductGallery({ children, title, video, poster, description }: {
  children: ReactNode;
  title: string;
  video?: string;
  poster?: string;
  description?: string | null;
}) {
  const [showingVideo, selectVideo] = useState(false);
  const descriptionId = useId();
  if (!video) return children;

  return (
    <div className="space-y-3">
      <div className="aspect-[4/3] overflow-hidden rounded-card bg-surface-muted">
        {showingVideo ? (
          <video className="size-full bg-primary object-contain" aria-label={`Video de ${title}`}
            aria-describedby={description ? descriptionId : undefined} controls muted playsInline
            preload="none" poster={poster} src={video} />
        ) : children}
      </div>
      <button type="button" aria-pressed={showingVideo}
        className="min-h-11 rounded-control border border-border px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2"
        onClick={() => selectVideo(value => !value)}>{showingVideo ? "Volver a la fotografía" : "Ver video"}</button>
      {description && <p id={descriptionId} className={showingVideo ? "text-sm text-muted" : "sr-only"}>{description}</p>}
    </div>
  );
}
