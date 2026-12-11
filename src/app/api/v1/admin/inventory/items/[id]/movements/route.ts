import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { inventoryAdjustmentSchema } from "@/server/catalog/contracts";
import {
  authorizeCatalogAdmin,
  catalogHttpError,
  readCatalogBody,
} from "@/server/catalog/http";
import {
  adjustInventory,
  listInventoryMovements,
} from "@/server/catalog/management";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    const { id } = await context.params;
    const client = await createServerDatabaseClient();
    const movements = await listInventoryMovements(client, access.actor, id);
    return jsonResponse({ data: { movements } });
  } catch (error) {
    return catalogHttpError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, inventoryAdjustmentSchema);
  if (!body.ok) return body.response;
  try {
    const { id } = await context.params;
    const client = await createServerDatabaseClient();
    const movement = await adjustInventory(client, access.actor, id, body.data);
    return jsonResponse({ data: { movement } }, movement.replayed ? 200 : 201);
  } catch (error) {
    return catalogHttpError(error);
  }
}
