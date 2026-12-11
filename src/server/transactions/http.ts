import { randomUUID } from "node:crypto";
import { z } from "zod";

import { errorResponse, jsonResponse } from "../auth/http";
import { TransactionError } from "./engine";

export async function readTransactionBody<T>(
  request: Request,
  schema: z.ZodType<T>,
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
    const hasUnknownFields = parsed.error.issues.some(
      (issue) => issue.code === "unrecognized_keys",
    );
    return {
      ok: false,
      response: errorResponse(
        hasUnknownFields ? 400 : 422,
        hasUnknownFields ? "INVALID_REQUEST" : "INVALID_INPUT",
        "Revisa los datos ingresados.",
      ),
    };
  }
  return { ok: true, data: parsed.data };
}

export function transactionHttpError(error: unknown) {
  if (error instanceof TransactionError) {
    const headers = new Headers();
    if (error.retryAfterSeconds !== undefined) {
      headers.set("retry-after", String(error.retryAfterSeconds));
    }
    return errorResponse(error.status, error.code, error.message, headers);
  }
  const requestId = randomUUID();
  return jsonResponse(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "No se pudo completar la operación.",
      },
    },
    500,
    { "x-request-id": requestId },
  );
}
