import { createServerDatabaseClient } from "@/server/db/client";
import { jsonResponse } from "@/server/auth/http";
import { productCreateSchema } from "@/server/catalog/contracts";
import {
  authorizeCatalogAdmin,
  catalogHttpError,
  readCatalogBody,
} from "@/server/catalog/http";
import { createProduct, listAdminCatalog } from "@/server/catalog/management";

export async function GET(request: Request) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const catalog = await listAdminCatalog(client, access.actor);
    return jsonResponse({ data: { products: catalog.products } });
  } catch (error) {
    return catalogHttpError(error);
  }
}

export async function POST(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, productCreateSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const product = await createProduct(client, access.actor, body.data);
    return jsonResponse({ data: { product } }, 201);
  } catch (error) {
    return catalogHttpError(error);
  }
}
