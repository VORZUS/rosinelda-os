"use client";

import { useState } from "react";
import Image from "next/image";
import { ImageOff } from "lucide-react";

interface ProductPhotoProps {
  alt: string;
  imageUrl: string | null;
  assetId?: string | null;
  className?: string;
  sizes?: string;
  priority?: boolean;
  intrinsicWidth?: number | null;
  intrinsicHeight?: number | null;
  localContestPreview?: boolean;
  responsiveSource?: string;
  fit?: "contain" | "cover";
  responsiveWidths?: readonly number[];
}

export function ProductPhoto({
  alt,
  imageUrl,
  assetId = null,
  className,
  sizes = "(max-width: 768px) 100vw, 50vw",
  priority = false,
  intrinsicWidth = null,
  intrinsicHeight = null,
  localContestPreview = false,
  responsiveSource,
  fit = "cover",
  responsiveWidths = [320, 640, 1280],
}: ProductPhotoProps) {
  const localPreview = localContestPreview && assetId !== null;
  const localImageUrl = localPreview
    ? `/api/contest-media/${encodeURIComponent(assetId)}?width=1280`
    : null;
  const currentSource = localImageUrl ?? responsiveSource ?? imageUrl;
  const responsiveSet = responsiveSource ? responsiveWidths.map(width => responsiveSource.replace(/640$/, String(width)) + " " + width + "w").join(", ") : null;
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const imageFailed = currentSource !== null && failedSource === currentSource;

  return (
    <div
      className={`relative isolate overflow-hidden rounded-[1.25rem] bg-surface-muted ${className ?? ""}`}
    >
      {!imageFailed && localImageUrl && assetId ? (
        <picture className="absolute inset-0 block size-full">
          <source
            sizes={sizes}
            srcSet={[320, 640, 1280]
              .map((width) => `/api/contest-media/${encodeURIComponent(assetId)}?width=${width} ${width}w`)
              .join(", ")}
            type="image/webp"
          />
          {/* This local-only endpoint serves manifest-approved responsive WebP variants. */}
          <img
            alt={alt}
            className={`absolute inset-0 size-full ${fit === "contain" ? "object-contain" : "object-cover"}`}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            height={intrinsicHeight ?? 720}
            loading={priority ? "eager" : "lazy"}
            onError={() => setFailedSource(localImageUrl)}
            sizes={sizes}
            src={localImageUrl}
            width={intrinsicWidth ?? 1280}
          />
        </picture>
      ) : !imageFailed && responsiveSource && responsiveSet ? (
        // eslint-disable-next-line @next/next/no-img-element -- Blob already serves the three optimized variants.
        <img alt={alt} className={`absolute inset-0 size-full ${fit === "contain" ? "object-contain" : "object-cover"}`} decoding="async"
          fetchPriority={priority ? "high" : "auto"} loading={priority ? "eager" : "lazy"}
          onError={() => setFailedSource(responsiveSource)} sizes={sizes} src={responsiveSource} srcSet={responsiveSet} />
      ) : !imageFailed && imageUrl ? (
        <Image
          alt={alt}
          className={fit === "contain" ? "object-contain" : "object-cover"}
          fill
          priority={priority}
          sizes={sizes}
          src={imageUrl}
          onError={() => setFailedSource(imageUrl)}
          unoptimized
        />
      ) : (
        <div
          aria-label={imageFailed ? "Fotografía no disponible" : "Imagen no disponible"}
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 border border-dashed border-border bg-gradient-to-br from-surface-muted via-surface to-accent-soft/70 px-4 text-center text-muted"
          role="img"
        >
          <span className="flex size-14 items-center justify-center rounded-2xl border border-border bg-surface/80 text-primary">
            <ImageOff aria-hidden="true" size={23} />
          </span>
          <span className="text-xs font-medium leading-5">
            {imageFailed ? "Fotografía no disponible" : "Imagen no disponible"}
          </span>
        </div>
      )}
    </div>
  );
}
