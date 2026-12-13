export const SESSION_COOKIE_NAME = "rosinelda_session";
export const CSRF_COOKIE_NAME = "rosinelda_csrf";
export const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

export function authCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    sameSite: "Lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  };
}
