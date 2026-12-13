export const contestMediaPrefix = "/api/v1/contest-media/";
export const contestLogo = contestMediaPrefix + "brand/logo";

export function contestProductMedia(productId: string, variant: string) {
  if (productId === "brand" && variant === "pailo") return "/media/contest/pailo.mp4";
  if (variant === "video") return `/media/contest/${encodeURIComponent(productId)}.mp4`;
  return contestMediaPrefix + encodeURIComponent(productId) + "/" + variant;
}
