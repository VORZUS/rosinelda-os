import { createServerDatabaseClient } from "@/server/db/client";
import {
  errorResponse,
  hasValidCsrf,
  jsonResponse,
} from "@/server/auth/http";
import { authorizePosUser } from "@/server/catalog/http";
import { checkout } from "@/server/transactions/engine";
import { checkoutSchema } from "@/server/transactions/contracts";
import {
  readTransactionBody,
  transactionHttpError,
} from "@/server/transactions/http";

export async function POST(request: Request) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  if (!hasValidCsrf(request)) {
    return errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
  }
  const body = await readTransactionBody(request, checkoutSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const result = await checkout(
      client,
      access.actor,
      body.data,
      request.headers.get("idempotency-key") ?? "",
    );
    return jsonResponse({ data: result }, 201);
  } catch (error) {
    return transactionHttpError(error);
  }
}
