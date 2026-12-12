export const mediaIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;
export const publicImagePrefix = "/api/v1/media/";

export function isPublicImagePath(value: string) {
  return value.startsWith(publicImagePrefix) && mediaIdPattern.test(value.slice(publicImagePrefix.length));
}
