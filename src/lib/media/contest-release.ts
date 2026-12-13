export const contestMediaPrefix = "/api/v1/contest-media/";
export const contestLogo = contestMediaPrefix + "brand/logo";

export function contestProductMedia(productId: string, variant: string) {
  return contestMediaPrefix + encodeURIComponent(productId) + "/" + variant;
}
