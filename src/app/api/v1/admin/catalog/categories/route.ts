import { createServerDatabaseClient } from "@/server/db/client";
import {
  categoryCreateSchema,
} from "@/server/catalog/contracts";
import {
  authorizeCatalogAdmin,
  catalogHttpError,
  readCatalogBody,
} from "@/server/catalog/http";
import { createCategory } from "@/server/catalog/management";
import { jsonResponse } from "@/server/auth/http";

export async function GET(request: Request) {
  const access = await authorizeCatalogAdmin(request);
  if (!access.ok) return access.response;
  try {
    const client = await createServerDatabaseClient();
    const categories = await client.execute(`
      SELECT id, slug, name, sort_order, status, source_kind, source_ids_json
      FROM categories ORDER BY sort_order, name, id
    `);
    return jsonResponse({
      data: {
        categories: categories.rows.map((row) => ({
          id: String(row.id),
          slug: String(row.slug),
          name: String(row.name),
          sortOrder: Number(row.sort_order),
          status: String(row.status),
          sourceKind: String(row.source_kind),
          sourceIds: JSON.parse(String(row.source_ids_json)) as string[],
        })),
      },
    });
  } catch (error) {
    return catalogHttpError(error);
  }
}

export async function POST(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, categoryCreateSchema);
  if (!body.ok) return body.response;
  try {
    const client = await createServerDatabaseClient();
    const category = await createCategory(client, access.actor, body.data);
    return jsonResponse({ data: { category } }, 201);
  } catch (error) {
    return catalogHttpError(error);
  }
}
