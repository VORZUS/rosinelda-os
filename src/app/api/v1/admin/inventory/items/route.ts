import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { inventoryItemCreateSchema } from "@/server/catalog/contracts";
import {
  authorizeCatalogAdmin,
  catalogHttpError,
  readCatalogBody,
} from "@/server/catalog/http";
import {
  createInventoryItem,
  listInventoryItems,
} from "@/server/catalog/management";

export async function GET(request: Request) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const items = await listInventoryItems(client, access.actor);
    return jsonResponse({ data: { items } });
  } catch (error) {
    return catalogHttpError(error);
  }
}

export async function POST(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, inventoryItemCreateSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const item = await createInventoryItem(client, access.actor, body.data);
    return jsonResponse({ data: { item } }, 201);
  } catch (error) {
    return catalogHttpError(error);
  }
}
