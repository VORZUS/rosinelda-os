import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import { AuthError } from "@/server/auth/service";
import { errorResponse, hasValidCsrf, internalErrorResponse, jsonResponse } from "@/server/auth/http";
import { requireRequestRole } from "@/server/auth/next";
import { updateManagedUser } from "@/server/auth/users";

const updateUserSchema = z.object({
  role: z.enum(["ADMIN", "CASHIER"]).optional(),
  active: z.boolean().optional(),
  password: z.string().min(12).max(128).optional(),
}).strict().refine((value) => Object.keys(value).length > 0);

function mapAdminError(error: unknown) {
  if (error instanceof AuthError) {
    return errorResponse(error.status, error.code, error.message);
  }
  return internalErrorResponse();
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(400, "INVALID_REQUEST", "Revisa los datos ingresados.");
  }

  try {
    const { id } = await context.params;
    const client = await createServerDatabaseClient();
    const user = await updateManagedUser(
      client,
      access.actor,
      id,
      parsed.data,
    );
    return jsonResponse({ data: { user } });
  } catch (error) {
    return mapAdminError(error);
  }
}
