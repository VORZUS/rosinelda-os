import { IceCreamBowl } from "lucide-react";

interface RosineldaLogoProps {
  alt?: string;
  className?: string;
  priority?: boolean;
}

export function RosineldaLogo({
  alt = "La Rosinelda",
  className,
}: RosineldaLogoProps) {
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
