import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import {
  errorResponse,
  hasValidCsrf,
  jsonResponse,
} from "@/server/auth/http";
import { requireRequestRole } from "@/server/auth/next";
import {
  readTransactionBody,
  transactionHttpError,
} from "@/server/transactions/http";
import { updateVatRate } from "@/server/transactions/engine";

const vatRateSchema = z.object({ vatBps: z.number().int() }).strict();

export async function GET(request: Request) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const result = await client.execute(
      "SELECT vat_bps, currency_code FROM store_settings WHERE id = 1",
    );
    const row = result.rows[0];
    if (!row) throw new Error("Store settings are missing.");
    return jsonResponse({
      data: { vatBps: Number(row.vat_bps), currencyCode: String(row.currency_code) },
    });
  } catch (error) {
    return transactionHttpError(error);
  }
}

export async function PUT(request: Request) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access.response;
  if (!hasValidCsrf(request)) {
    return errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
  }
  const body = await readTransactionBody(request, vatRateSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const result = await updateVatRate(client, access.actor, body.data.vatBps);
    return jsonResponse({ data: result });
  } catch (error) {
    return transactionHttpError(error);
  }
}
