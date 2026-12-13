import "server-only";

import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import {
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  authCookieOptions,
} from "./cookies";

const CSRF_COOKIE_MAX_AGE_SECONDS = 60 * 60;
export const csrfTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function jsonResponse(
  body: unknown,
  status = 200,
  headers: HeadersInit = {},
) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "application/json; charset=utf-8");
  responseHeaders.set("cache-control", "no-store, private");
  responseHeaders.set("x-content-type-options", "nosniff");
  responseHeaders.set("vary", "cookie");
  return new Response(JSON.stringify(body), { status, headers: responseHeaders });
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  headers: HeadersInit = {},
) {
  return jsonResponse({ error: { code, message } }, status, headers);
}

export function internalErrorResponse() {
  const requestId = randomUUID();
  console.error("ROSINELDA_SERVICE_UNAVAILABLE", { requestId });
  return errorResponse(
    503,
    "SERVICE_UNAVAILABLE",
    "El servicio no está disponible. Inténtalo nuevamente.",
    { "x-request-id": requestId },
  );
}

export function readCookie(request: Request, name: string) {
  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) return null;

  for (const segment of cookieHeader.split(";")) {
    const separator = segment.indexOf("=");
    if (separator < 0 || segment.slice(0, separator).trim() !== name) continue;
    return segment.slice(separator + 1).trim();
  }
  return null;
}

function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;

  try {
    const configuredOrigin = process.env.APP_ORIGIN?.trim().replace(/\/+$/, "");
    if (process.env.NODE_ENV === "production" && !configuredOrigin?.startsWith("https://")) {
      return false;
    }
    return origin === (configuredOrigin || new URL(request.url).origin);
  } catch {
    return false;
  }
}

export function hasValidCsrf(request: Request) {
  if (!isSameOrigin(request)) return false;
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return false;
  }

  const cookieToken = readCookie(request, CSRF_COOKIE_NAME);
  const headerToken = request.headers.get("x-csrf-token");
  if (
    !cookieToken ||
    !headerToken ||
    !csrfTokenPattern.test(cookieToken) ||
    !csrfTokenPattern.test(headerToken)
  ) {
    return false;
  }

  return timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
}

export function newCsrfToken() {
  return randomBytes(32).toString("base64url");
}

export function csrfCookie(token: string, secure: boolean) {
  return [
    `${CSRF_COOKIE_NAME}=${token}`,
    "Path=/",
    `Max-Age=${CSRF_COOKIE_MAX_AGE_SECONDS}`,
    "HttpOnly",
    "SameSite=Strict",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function sessionCookie(token: string, secure: boolean) {
  const options = authCookieOptions(secure);
  return [
    `${SESSION_COOKIE_NAME}=${token}`,
    `Path=${options.path}`,
    `Max-Age=${options.maxAge}`,
    "HttpOnly",
    `SameSite=${options.sameSite}`,
    ...(options.secure ? ["Secure"] : []),
  ].join("; ");
}

export function clearSessionCookie(secure: boolean) {
  return [
    `${SESSION_COOKIE_NAME}=`,
    "Path=/",
    "Max-Age=0",
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

export function sourceAddress(request: Request) {
  const edgeAddress = process.env.VERCEL === "1" && process.env.NODE_ENV === "production"
    ? request.headers.get("x-vercel-forwarded-for")?.trim()
    : undefined;
  return edgeAddress && isIP(edgeAddress) ? edgeAddress : "unknown";
}

export function csrfFailureResponse() {
  return errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
}
