import { createServerDatabaseClient } from "@/server/db/client";
import { errorResponse, internalErrorResponse, jsonResponse } from "@/server/auth/http";
import { requireRequestRole } from "@/server/auth/next";
import { getDashboardSummary } from "@/server/dashboard/summary";
import { guayaquilToday, parseGuayaquilRange } from "@/server/dashboard/dates";
import { localReadFault } from "@/server/qa/read-fault";

export async function GET(request: Request) {
  const access = await requireRequestRole(request, ["ADMIN"]);
  if (!access.ok) return access.response;
  const fault = await localReadFault("dashboard");
  if (fault) return fault;

  const search = new URL(request.url).searchParams;
  const today = guayaquilToday();
  const fromDate = search.get("from") ?? today;
  const toDate = search.get("to") ?? today;
  const range = parseGuayaquilRange(fromDate, toDate);
  if (!range) {
    return errorResponse(400, "INVALID_DATE_RANGE", "Selecciona un rango válido de hasta 366 días.");
  }

  try {
    const client = await createServerDatabaseClient();
    const data = await getDashboardSummary(client, range);
    return jsonResponse({ data: { ...data, fromDate, toDate, timeZone: "America/Guayaquil" } });
  } catch {
    return internalErrorResponse();
  }
}
