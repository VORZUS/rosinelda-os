import "server-only";

import publicCopy from "../../data/public-copy.json";
import catalogData from "../../data/catalog.json";
import { CatalogDataSchema } from "../../lib/catalog/schema";
import type { CatalogCategory, CatalogData, CatalogProduct } from "../../lib/catalog/schema";
import type { Client } from "@libsql/client";
import { createServerDatabaseClient } from "../db/client";
import { mediaIdPattern, publicImagePrefix } from "../../lib/media/public-image";

type Row = Record<string, unknown>;

function parseJson(value: unknown, label: string): unknown {
  if (typeof value !== "string") {
    throw new Error(`Catalog database field ${label} is not JSON text.`);
  }
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`Catalog database field ${label} contains invalid JSON.`, {
      cause: error,
    });
  }
}

function jsonArray(value: unknown, label: string): unknown[] {
  const parsed = parseJson(value, label);
  if (!Array.isArray(parsed)) {
    throw new Error(`Catalog database field ${label} must be a JSON array.`);
  }
  return parsed;
}

function jsonObject(value: unknown, label: string): Row {
  const parsed = parseJson(value, label);
  if (parsed === null || Array.isArray(parsed) || typeof parsed !== "object") {
    throw new Error(`Catalog database field ${label} must be a JSON object.`);
  }
  return parsed as Row;
}

function nullableInteger(value: unknown, label: string): number | null {
  if (value === null || value === undefined) return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number)) {
    throw new Error(`Catalog database field ${label} is not a safe integer.`);
  }
  return number;
}

function productIdentificationStatus(sourceKind: unknown): CatalogProduct["identificationStatus"] {
  switch (sourceKind) {
    case "DOCUMENTED":
      return "documentada";
    case "HISTORICAL":
      return "historica";
    case "SYNTHETIC":
      return "demostracion";
    case "MANUAL":
      return "manual";
    default:
      throw new Error(`Unknown catalog source kind: ${String(sourceKind)}.`);
  }
}

function commercialStatus(sourceStatus: unknown): CatalogProduct["commercialStatus"] {
  switch (sourceStatus) {
    case "PENDING_CONFIRMATION":
      return "pendiente_confirmacion";
    case "CONFIRMED":
      return "confirmado";
    case "DEMONSTRATION":
      return "demostracion";
    default:
      throw new Error(`Unknown commercial status: ${String(sourceStatus)}.`);
  }
}

function categoryStatus(sourceStatus: unknown): CatalogCategory["status"] {
  switch (sourceStatus) {
    case "PROPOSED":
      return "propuesta";
    case "ACTIVE":
      return "aprobada";
    default:
      throw new Error(`Unknown public category status: ${String(sourceStatus)}.`);
  }
}

function productIsAvailable(
  productId: string,
  components: Map<string, Array<{ quantity: number; onHand: number; active: boolean }>>,
) {
  const recipe = components.get(productId) ?? [];
  return (
    recipe.length > 0 &&
    recipe.every(
      ({ quantity, onHand, active }) =>
        active && Number.isSafeInteger(quantity) && quantity > 0 && onHand >= quantity,
    )
  );
}

export class DatabaseCatalogRepository {
  constructor(
    private readonly clientProvider: () => Promise<Client> = createServerDatabaseClient,
    private readonly includeDemo: () => boolean = () => false,
  ) {}

  async getCatalogSnapshot(): Promise<CatalogData> {
    const client = await this.clientProvider();
    const includeDemo = this.includeDemo();
    const [categoryResult, productResult, recipeResult] = await Promise.all([
      client.execute(`
        SELECT id, name, sort_order, status, source_ids_json
        FROM categories
        WHERE status IN ('ACTIVE', 'PROPOSED')
        ORDER BY sort_order, id
      `),
      client.execute({ sql: `
        SELECT p.id, p.category_id, p.slug, p.name, p.description, p.price_cents,
               p.catalog_state, p.source_kind, p.commercial_status, p.source_ids_json,
               p.source_metadata_json, p.sort_order, p.sellable, m.id AS published_image_id
        FROM products p
        JOIN categories c ON c.id = p.category_id
        LEFT JOIN media_assets m ON m.id = p.image_asset_id AND m.state = 'PUBLISHED'
        WHERE p.catalog_state = 'ACTIVE'
          AND p.slug <> 'copa-ficticia-qa-jurado-2026'
          AND (p.source_kind <> 'SYNTHETIC' OR ? = 1)
          AND c.status IN ('ACTIVE', 'PROPOSED')
        ORDER BY p.sort_order, p.name, p.id
      `, args: [Number(includeDemo)] }),
      client.execute(`
        SELECT r.product_id, r.quantity_milli, i.on_hand_milli, i.active
        FROM recipe_components r
        JOIN products p ON p.id = r.product_id
        JOIN inventory_items i ON i.id = r.inventory_item_id
        WHERE p.catalog_state = 'ACTIVE'
      `),
    ]);

    const products = productResult.rows as Row[];
    const categoryRows = categoryResult.rows as Row[];
    const recipeComponents = new Map<
      string,
      Array<{ quantity: number; onHand: number; active: boolean }>
    >();
    for (const row of recipeResult.rows as Row[]) {
      const productId = String(row.product_id);
      const components = recipeComponents.get(productId) ?? [];
      components.push({
        quantity: nullableInteger(row.quantity_milli, "recipe quantity") ?? 0,
        onHand: nullableInteger(row.on_hand_milli, "inventory quantity") ?? 0,
        active: Number(row.active) === 1,
      });
      recipeComponents.set(productId, components);
    }

    const productsByCategory = new Map<string, string[]>();
    const mappedProducts: CatalogProduct[] = products.map((row) => {
      const id = String(row.id);
      const categoryId = String(row.category_id);
      const metadata = jsonObject(row.source_metadata_json, `product ${id} metadata`);
      const references = metadata.historicalReferences ?? [];
      if (!Array.isArray(references)) {
        throw new Error(`Historical references for product ${id} must be an array.`);
      }
      const productIds = productsByCategory.get(categoryId) ?? [];
      productIds.push(id);
      productsByCategory.set(categoryId, productIds);

      const sourceIds = jsonArray(row.source_ids_json, `product ${id} source IDs`);
      const isSellable = Number(row.sellable) === 1;
      const priceCents = nullableInteger(row.price_cents, `product ${id} price`);
      const imageId = String(row.published_image_id ?? "");
      const imageUrl = process.env.ROSI_BLOB_PUBLIC_MEDIA === "1" &&
        row.source_kind !== "SYNTHETIC" && mediaIdPattern.test(imageId)
        ? publicImagePrefix + imageId : null;
      return {
        id,
        slug: String(row.slug),
        name: String(row.name),
        originalName:
          typeof metadata.originalName === "string" ? metadata.originalName : null,
        categoryId,
        identificationStatus: productIdentificationStatus(row.source_kind),
        categoryStatus: "propuesta",
        commercialStatus: commercialStatus(row.commercial_status),
        description: row.commercial_status === "PENDING_CONFIRMATION"
            ? typeof metadata.description === "string"
              ? metadata.description
              : null
            : ((publicCopy.descriptions as Record<string, string>)[id] ?? String(row.description)) || null,
        priceCents,
        ingredients: Array.isArray(metadata.ingredients)
          ? metadata.ingredients.map(String)
          : null,
        recipe: typeof metadata.recipe === "string" ? metadata.recipe : null,
        allergens: Array.isArray(metadata.allergens)
          ? metadata.allergens.map(String)
          : null,
        availability: isSellable ? productIsAvailable(id, recipeComponents) : null,
        portions:
          typeof metadata.portions === "number" &&
          Number.isSafeInteger(metadata.portions)
            ? metadata.portions
            : null,
        variants: Array.isArray(metadata.variants)
          ? metadata.variants.map(String)
          : null,
        imageUrl,
        mediaStatus:
          imageUrl ? "publicado" : metadata.mediaStatus === "no_disponible"
            ? "no_disponible"
            : "pendiente_autorizacion",
        historicalReferences: references as CatalogProduct["historicalReferences"],
        sourceIds: sourceIds.map(String),
      };
    });

    const mappedCategories: CatalogCategory[] = categoryRows
      .filter((row) => (productsByCategory.get(String(row.id))?.length ?? 0) > 0)
      .map((row, index) => {
        const id = String(row.id);
        const order = nullableInteger(row.sort_order, `category ${id} sort order`);
        if (order === null || order < 1) {
          throw new Error(`Public category ${id} must have a positive sort order.`);
        }
        return {
          id,
          name: String(row.name),
          status: categoryStatus(row.status),
          order: includeDemo ? index + 1 : order,
          productIds: productsByCategory.get(id) ?? [],
          sourceIds: jsonArray(row.source_ids_json, `category ${id} source IDs`).map(
            String,
          ),
        };
      });
    const categoryStatuses = new Map(
      mappedCategories.map((category) => [category.id, category.status]),
    );
    for (const product of mappedProducts) {
      const status = categoryStatuses.get(product.categoryId);
      if (!status) {
        throw new Error(`Product ${product.id} has no visible public category.`);
      }
      product.categoryStatus = status;
    }

    return CatalogDataSchema.parse({
      ...catalogData,
      products: mappedProducts,
      categories: mappedCategories,
    });
  }

  async getProductBySlug(slug: string): Promise<CatalogProduct | null> {
    const catalog = await this.getCatalogSnapshot();
    return catalog.products.find((product) => product.slug === slug) ?? null;
  }
}

export const databaseCatalogRepository = new DatabaseCatalogRepository();
export const publicCatalogPageRepository = new DatabaseCatalogRepository(
  createServerDatabaseClient,
  () => process.env.NODE_ENV === "development" &&
    Boolean(process.env.ROSI_LOCAL_DATABASE_PATH) &&
    process.env.ROSI_QA_PUBLIC_CATALOG === "1",
);
