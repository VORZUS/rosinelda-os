import { createServerDatabaseClient } from "@/server/db/client";
import {
  errorResponse,
  hasValidCsrf,
  jsonResponse,
} from "@/server/auth/http";
import { authorizePosUser } from "@/server/catalog/http";
import { paymentRetrySchema } from "@/server/transactions/contracts";
import { retryPayment } from "@/server/transactions/engine";
import {
  readTransactionBody,
  transactionHttpError,
} from "@/server/transactions/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ saleId: string }> },
) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  if (!hasValidCsrf(request)) {
    return errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
  }
  const body = await readTransactionBody(request, paymentRetrySchema);
  if (!body.ok) return body.response;
  try {
    const { saleId } = await context.params;
    const client = await createServerDatabaseClient();
    const result = await retryPayment(
      client,
      access.actor,
      saleId,
      body.data.payment,
      request.headers.get("idempotency-key") ?? "",
    );
    return jsonResponse({ data: result }, 201);
  } catch (error) {
    return transactionHttpError(error);
  }
}
