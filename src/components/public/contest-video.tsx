import { Play } from "lucide-react";

import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";

export function ContestVideo({
  assetId,
  description,
  posterPhotoId,
  title,
}: {
  assetId: string | null;
  description: string | null;
  posterPhotoId: string | null;
  title: string;
}) {
  if (!assetId || !isLocalContestMediaEnabled()) return null;
  const videoSource = `/api/contest-media/${encodeURIComponent(assetId)}`;
  const poster = posterPhotoId
    ? `/api/contest-media/${encodeURIComponent(posterPhotoId)}?width=640`
    : undefined;

  return (
    <details className="group rounded-card border border-border bg-surface p-4">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-control text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-white">
          <Play fill="currentColor" size={17} />
        </span>
        <span>Ver video de {title}</span>
      </summary>
      <div className="pt-4">
        <p className="mb-3 text-sm leading-6 text-muted" id={`${assetId}-description`}>
          {description ?? "Video del producto disponible bajo demanda."} Video local del Vibe Pack para la vista del concurso.
        </p>
        <video
          aria-describedby={`${assetId}-description`}
          aria-label={`Video de ${title}`}
          className="aspect-video w-full rounded-control border border-border bg-black object-contain"
          controls
          muted
          playsInline
          preload="none"
          poster={poster}
        >
          <source src={videoSource} type="video/mp4" />
          Este navegador no puede reproducir el video. La fotografía y la descripción siguen disponibles.
        </video>
        <p className="mt-2 text-xs leading-5 text-muted">
          El video se solicita al reproducirlo. La vista local no publica el archivo y no genera una copia en el repositorio.
        </p>
      </div>
    </details>
  );
}
