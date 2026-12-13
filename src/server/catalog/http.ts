import "server-only";

import type { ZodType } from "zod";

import { errorResponse, hasValidCsrf, internalErrorResponse } from "../auth/http";
import { requireRequestRole } from "../auth/next";
import { AuthError } from "../auth/service";
import { CatalogError } from "./management";

export async function authorizeCatalogAdmin(request: Request, mutate = false) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access;
  if (mutate && !hasValidCsrf(request)) {
    return {
      ok: false as const,
      response: errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud."),
    };
  }
  return access;
}

export async function authorizePosUser(request: Request) {
  return requireRequestRole(request, ["ADMIN", "CASHIER"]);
}

export async function readCatalogBody<T>(
  request: Request,
  schema: ZodType<T>,
): Promise<{ ok: true; data: T } | { ok: false; response: Response }> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      ok: false,
      response: errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados."),
    };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados."),
    };
  }
  return { ok: true, data: parsed.data };
}

export function catalogHttpError(error: unknown) {
  if (error instanceof CatalogError || error instanceof AuthError) {
    return errorResponse(error.status, error.code, error.message);
  }
  return internalErrorResponse();
}
