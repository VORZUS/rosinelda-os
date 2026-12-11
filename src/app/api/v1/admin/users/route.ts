import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import { AuthError } from "@/server/auth/service";
import {
  errorResponse,
  hasValidCsrf,
  internalErrorResponse,
  jsonResponse,
} from "@/server/auth/http";
import { requireRequestRole } from "@/server/auth/next";
import {
  createManagedUser,
  listManagedUsers,
} from "@/server/auth/users";

const createUserSchema = z.object({
  loginIdentifier: z.string().trim().min(1).max(254),
  role: z.enum(["ADMIN", "CASHIER"]),
  password: z.string().min(12).max(128),
}).strict();

function mapAdminError(error: unknown) {
  if (error instanceof AuthError) {
    return errorResponse(error.status, error.code, error.message);
  }
  if (
    error instanceof Error &&
    /UNIQUE constraint failed: users\.login_identifier/i.test(error.message)
  ) {
    return errorResponse(409, "LOGIN_IDENTIFIER_UNAVAILABLE", "No se pudo crear el usuario.");
  }
  return internalErrorResponse();
}

export async function GET(request: Request) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access.response;

  try {
    const client = await createServerDatabaseClient();
    const users = await listManagedUsers(client, access.actor);
    return jsonResponse({ data: { users } });
  } catch {
    return internalErrorResponse();
  }
}

export async function POST(request: Request) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access.response;
  if (!hasValidCsrf(request)) {
    return errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados.");
  }
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados.");
  }

  try {
    const client = await createServerDatabaseClient();
    const user = await createManagedUser(
      client,
      access.actor,
      parsed.data,
    );
    return jsonResponse({ data: { user } }, 201);
  } catch (error) {
    return mapAdminError(error);
  }
}
