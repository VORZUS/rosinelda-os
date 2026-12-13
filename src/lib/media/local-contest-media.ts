import "server-only";

export function isLocalContestMediaEnabled() {
  return (
    process.env.NODE_ENV === "development" &&
    process.env.ROSI_CONTEST_MEDIA_LOCAL_PREVIEW === "1"
  );
}
