import Image from "next/image";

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
  return (
    <Image
      alt={alt}
      className={className}
      height={133}
      priority={priority}
      src="/brand/rosinelda-logo-color.svg"
      unoptimized
      width={128}
    />
  );
}
