"use client";

import Image from "next/image";
import { useState } from "react";
import { contestLogo } from "@/lib/media/contest-release";
import { IceCreamBowl } from "lucide-react";

interface RosineldaLogoProps {
  alt?: string;
  className?: string;
  priority?: boolean;
}

export function RosineldaLogo({
  alt = "La Rosinelda",
  className,
  priority = false,
}: RosineldaLogoProps) {
  const [failed, setFailed] = useState(false);
  if (!failed) return (
    <Image alt={alt} className={className} height={591} width={568} src={contestLogo}
      loading={priority ? "eager" : "lazy"} unoptimized onError={() => setFailed(true)} />
  );
  return (
    <span
      aria-hidden={!alt || undefined}
      aria-label={alt || undefined}
      className={`inline-grid place-items-center rounded-2xl bg-caution-soft text-primary ${className ?? ""}`}
      role={alt ? "img" : undefined}
    >
      <IceCreamBowl aria-hidden="true" className="size-3/5" />
    </span>
  );
}
