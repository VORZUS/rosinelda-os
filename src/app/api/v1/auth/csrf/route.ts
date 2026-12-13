import { csrfCookie, csrfTokenPattern, jsonResponse, newCsrfToken, readCookie } from "../../../../../server/auth/http";
import { CSRF_COOKIE_NAME } from "../../../../../server/auth/cookies";

export async function GET(request: Request) {
  const previous = readCookie(request, CSRF_COOKIE_NAME);
  if (previous && csrfTokenPattern.test(previous)) return jsonResponse({ token: previous });
  const token = newCsrfToken();
  const secure = process.env.NODE_ENV === "production";
  return jsonResponse(
    { token },
    200,
    { "set-cookie": csrfCookie(token, secure) },
  );
}
