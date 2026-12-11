import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import {
  authenticate,
  getSessionSecret,
  roleHomePath,
  revokeSession,
  SESSION_COOKIE_NAME,
} from "@/server/auth/service";
import {
  clearSessionCookie,
  csrfFailureResponse,
  errorResponse,
  hasValidCsrf,
  internalErrorResponse,
  jsonResponse,
  readCookie,
  sessionCookie,
  sourceAddress,
} from "@/server/auth/http";
import { requireRequestRole } from "@/server/auth/next";

const loginRequestSchema = z.object({
  loginIdentifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128),
}).strict();

export async function GET(request: Request) {
  const access = await requireRequestRole(request, ["ADMIN", "CASHIER"]);
  if (!access.ok) return access.response;
  return jsonResponse({
    data: {
      user: {
        id: access.actor.userId,
        loginIdentifier: access.actor.loginIdentifier,
        role: access.actor.role,
      },
    },
  });
}

export async function POST(request: Request) {
  if (!hasValidCsrf(request)) return csrfFailureResponse();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados.");
  }
  const parsed = loginRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados.");
  }

  try {
    const secret = getSessionSecret();
    const client = await createServerDatabaseClient();
    const result = await authenticate(client, parsed.data, {
      sourceAddress: sourceAddress(request),
      secret,
    });

    if (result.status === "invalid") {
      return errorResponse(
        401,
        "INVALID_CREDENTIALS",
        "Usuario o contraseña incorrectos.",
      );
    }
    if (result.status === "rate-limited") {
      return errorResponse(
        429,
        "AUTH_RATE_LIMITED",
        "Demasiados intentos. Espera antes de volver a probar.",
        { "retry-after": String(result.retryAfterSeconds) },
      );
    }

    return jsonResponse(
      {
        data: {
          user: result.user,
          redirectTo: roleHomePath(result.user.role),
        },
      },
      200,
      {
        "set-cookie": sessionCookie(
          result.token,
          process.env.NODE_ENV === "production",
        ),
      },
    );
  } catch {
    return internalErrorResponse();
  }
}

export async function DELETE(request: Request) {
  if (!hasValidCsrf(request)) return csrfFailureResponse();
  const token = readCookie(request, SESSION_COOKIE_NAME);
  const secure = process.env.NODE_ENV === "production";

  if (!token) {
    return jsonResponse(
      { data: { signedOut: true } },
      200,
      { "set-cookie": clearSessionCookie(secure) },
    );
  }

  try {
    const secret = getSessionSecret();
    const client = await createServerDatabaseClient();
    await revokeSession(client, token, secret);
    return jsonResponse(
      { data: { signedOut: true } },
      200,
      { "set-cookie": clearSessionCookie(secure) },
    );
  } catch {
    return internalErrorResponse();
  }
}
