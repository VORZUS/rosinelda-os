import { z } from "zod";

import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { authorizeCatalogAdmin, catalogHttpError, readCatalogBody } from "@/server/catalog/http";

const updateSchema = z.object({ status: z.enum(["DRAFT", "PUBLISHED"]) });

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const { id } = await context.params;
  const body = await readCatalogBody(request, updateSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const result = await client.execute({
      sql: "UPDATE promotions SET state = ?, updated_by = ?, updated_at = ? WHERE id = ?",
      args: [body.data.status, access.actor.userId, Date.now(), id],
    });
    if (Number(result.rowsAffected) !== 1) return jsonResponse({ error: { code: "NOT_FOUND", message: "La promoción no existe." } }, 404);
    return jsonResponse({ data: { id, status: body.data.status } });
  } catch (error) { return catalogHttpError(error); }
}
