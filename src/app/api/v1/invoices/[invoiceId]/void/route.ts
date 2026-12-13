import { createServerDatabaseClient } from "@/server/db/client";
import {
  errorResponse,
  hasValidCsrf,
  jsonResponse,
} from "@/server/auth/http";
import { requireRequestRole } from "@/server/auth/next";
import { invoiceVoidSchema } from "@/server/transactions/contracts";
import { transactionHttpError, readTransactionBody } from "@/server/transactions/http";
import { voidInvoice } from "@/server/transactions/engine";

export async function POST(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access.response;
  if (!hasValidCsrf(request)) {
    return errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
  }
  const body = await readTransactionBody(request, invoiceVoidSchema);
  if (!body.ok) return body.response;
  try {
    const { invoiceId } = await context.params;
    const client = await createServerDatabaseClient();
    const result = await voidInvoice(
      client,
      access.actor,
      invoiceId,
      body.data.reason,
      request.headers.get("idempotency-key") ?? "",
    );
    return jsonResponse({ data: result });
  } catch (error) {
    return transactionHttpError(error);
  }
}
