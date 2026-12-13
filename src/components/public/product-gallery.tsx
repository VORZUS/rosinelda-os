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
      <div role="group" aria-label="Medios del producto" className="flex gap-2">
        {[false, true].map((choice) => (
          <button key={String(choice)} type="button" aria-pressed={showingVideo === choice}
            className="min-h-11 rounded-control border border-border px-4 text-sm font-semibold aria-pressed:bg-primary aria-pressed:text-white focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={() => selectVideo(choice)}>{choice ? "Video" : "Foto"}</button>
        ))}
      </div>
      <div className="aspect-[4/3] overflow-hidden rounded-card bg-surface-muted">
        {showingVideo ? (
          <video className="size-full bg-primary object-contain" aria-label={`Video de ${title}`}
            aria-describedby={description ? descriptionId : undefined} controls muted playsInline
            preload="none" poster={poster} src={video} />
        ) : children}
      </div>
      {description && <p id={descriptionId} className={showingVideo ? "text-sm text-muted" : "sr-only"}>{description}</p>}
    </div>
  );
}
