import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { recipeUpdateSchema } from "@/server/catalog/contracts";
import {
  authorizeCatalogAdmin,
  catalogHttpError,
  readCatalogBody,
} from "@/server/catalog/http";
import { updateProductRecipe } from "@/server/catalog/management";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, recipeUpdateSchema);
  if (!body.ok) return body.response;
  try {
    const { id } = await context.params;
    const client = await createServerDatabaseClient();
    const recipe = await updateProductRecipe(client, access.actor, id, body.data);
    return jsonResponse({ data: { recipe } });
  } catch (error) {
    return catalogHttpError(error);
  }
}
