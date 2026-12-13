import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { authorizePosUser } from "@/server/catalog/http";
import { getInvoice } from "@/server/transactions/engine";
import { transactionHttpError } from "@/server/transactions/http";

export async function GET(
  request: Request,
  context: { params: Promise<{ invoiceId: string }> },
) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  try {
    const { invoiceId } = await context.params;
    const client = await createServerDatabaseClient();
    const result = await getInvoice(client, access.actor, invoiceId);
    return jsonResponse({ data: result });
  } catch (error) {
    return transactionHttpError(error);
  }
}
