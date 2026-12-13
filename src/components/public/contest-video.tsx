import { contestProductMedia } from "@/lib/media/contest-release";
import { Play } from "lucide-react";

import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";
import { ContestVideoPlayer } from "./contest-video-player";

export function ContestVideo({
  assetId,
  description,
  posterPhotoId,
  title,
  releaseProductId,
}: {
  assetId: string | null;
  description: string | null;
  posterPhotoId: string | null;
  title: string;
  releaseProductId?: string;
}) {
  if (!releaseProductId && (!assetId || !isLocalContestMediaEnabled())) return null;
  const videoSource = releaseProductId ? contestProductMedia(releaseProductId, "video") : `/api/contest-media/${encodeURIComponent(assetId ?? "")}`;
  const poster = releaseProductId ? contestProductMedia(releaseProductId, "poster-640") : posterPhotoId
    ? `/api/contest-media/${encodeURIComponent(posterPhotoId)}?width=640`
    : undefined;

  return (
    <ContestVideoPlayer
      key={videoSource}
      description={description ?? "Video del producto disponible bajo demanda."}
      descriptionId={`${releaseProductId ?? assetId}-description`}
      poster={poster}
      source={videoSource}
      title={title}
      summary={
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-control text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-white">
            <Play fill="currentColor" size={17} />
          </span>
          <span>Ver video de {title}</span>
        </summary>
      }
    />
  );
}
