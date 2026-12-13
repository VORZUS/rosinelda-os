import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { createServerDatabaseClient } from "../db/client";
import {
  SESSION_COOKIE_NAME,
  assertRole,
  getAuthenticatedUser,
  getSessionSecret,
  roleHomePath,
  type AuthRole,
} from "./service";
import { errorResponse, internalErrorResponse, readCookie } from "./http";

export async function requirePageRole(allowed: readonly AuthRole[]) {
  await connection();
  const cookieJar = await cookies();
  const token = cookieJar.get(SESSION_COOKIE_NAME)?.value;
  if (!token) redirect("/auth/login");

  const secret = getSessionSecret();
  const client = await createServerDatabaseClient();
  const actor = await getAuthenticatedUser(client, token, secret);
  if (!actor) redirect("/auth/login");

  if (!allowed.includes(actor.role)) redirect(roleHomePath(actor.role));
  return actor;
}

export async function requireRequestRole(
  request: Request,
  allowed: readonly AuthRole[],
) {
  const token = readCookie(request, SESSION_COOKIE_NAME);
  if (!token) {
    return {
      ok: false as const,
      response: errorResponse(401, "UNAUTHENTICATED", "Inicia sesión para continuar."),
    };
  }

  try {
    const secret = getSessionSecret();
    const client = await createServerDatabaseClient();
    const actor = await getAuthenticatedUser(client, token, secret);
    if (!actor) {
      return {
        ok: false as const,
        response: errorResponse(401, "UNAUTHENTICATED", "Inicia sesión para continuar."),
      };
    }

    try {
      assertRole(actor, allowed);
    } catch {
      return {
        ok: false as const,
        response: errorResponse(403, "FORBIDDEN", "No tienes permiso para esta operación."),
      };
    }
    return { ok: true as const, actor };
  } catch {
    return { ok: false as const, response: internalErrorResponse() };
  }
}
