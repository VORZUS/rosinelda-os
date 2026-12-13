import { jsonResponse } from "@/server/auth/http";
import { assertCurrentTransactionRole } from "@/server/auth/transaction-authorization";
import { authorizeCatalogAdmin, catalogHttpError, readCatalogBody } from "@/server/catalog/http";
import { readSeasonSettings, seasonSettingsSchema } from "@/server/catalog/season-settings";
import { createServerDatabaseClient } from "@/server/db/client";

export async function GET(request: Request) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    return jsonResponse({ data: await readSeasonSettings() });
  } catch (error) {
    return catalogHttpError(error);
  }
}

export async function PUT(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, seasonSettingsSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const tx = await client.transaction("write");
    try {
      const now = Date.now();
      await assertCurrentTransactionRole(tx, access.actor, ["ADMIN"], now);
      await tx.execute({
        sql: `INSERT INTO season_configuration (id, configuration, updated_at, updated_by)
          VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET configuration = excluded.configuration,
          updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
        args: [JSON.stringify(body.data), now, access.actor.userId],
      });
      await tx.commit();
    } finally {
      tx.close();
    }
    return jsonResponse({ data: body.data });
  } catch (error) {
    return catalogHttpError(error);
  }
}
