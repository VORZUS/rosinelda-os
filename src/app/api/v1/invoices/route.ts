import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { authorizePosUser } from "@/server/catalog/http";
import { listInvoices } from "@/server/transactions/engine";
import { transactionHttpError } from "@/server/transactions/http";

export async function GET(request: Request) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  try {
    const search = new URL(request.url).searchParams;
    const limitValue = search.get("limit");
    const limit = limitValue === null ? 25 : Number(limitValue);
    const client = await createServerDatabaseClient();
    const result = await listInvoices(client, access.actor, {
      cursor: search.get("cursor"),
      limit,
    });
    return jsonResponse({ data: result });
  } catch (error) {
    return transactionHttpError(error);
  }
}
