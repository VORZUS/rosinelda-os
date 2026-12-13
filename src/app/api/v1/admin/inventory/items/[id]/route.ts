import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { inventoryItemUpdateSchema } from "@/server/catalog/contracts";
import {
  authorizeCatalogAdmin,
  catalogHttpError,
  readCatalogBody,
} from "@/server/catalog/http";
import { updateInventoryItem } from "@/server/catalog/management";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, inventoryItemUpdateSchema);
  if (!body.ok) return body.response;
  try {
    const { id } = await context.params;
    const client = await createServerDatabaseClient();
    const item = await updateInventoryItem(client, access.actor, id, body.data);
    return jsonResponse({ data: { item } });
  } catch (error) {
    return catalogHttpError(error);
  }
}
