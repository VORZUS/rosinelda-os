import Image from "next/image";
import { ImageOff } from "lucide-react";

interface ProductPhotoProps {
  alt: string;
  imageUrl: string | null;
  className?: string;
  sizes?: string;
}

export function ProductPhoto({
  alt,
  imageUrl,
  className,
  sizes = "(max-width: 768px) 100vw, 50vw",
}: ProductPhotoProps) {
  return (
    <div
      className={`relative isolate overflow-hidden rounded-[1.25rem] bg-surface-muted ${className ?? ""}`}
    >
      {imageUrl ? (
        <Image
          alt={alt}
          className="object-cover"
          fill
          sizes={sizes}
          src={imageUrl}
          unoptimized
        />
      ) : (
        <div
          aria-label="Fotografía oficial pendiente"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 border border-dashed border-border bg-gradient-to-br from-surface-muted via-surface to-accent-soft/70 px-4 text-center text-muted"
          role="img"
        >
          <span className="flex size-14 items-center justify-center rounded-2xl border border-border bg-surface/80 text-primary">
            <ImageOff aria-hidden="true" size={23} />
          </span>
          <span className="text-xs font-medium leading-5">
            Fotografía oficial pendiente
          </span>
        </div>
      )}
    </div>
  );
}
