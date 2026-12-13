import "server-only";

import { createHash, randomUUID } from "node:crypto";
import type { Client, Transaction } from "@libsql/client";

import { AuthError, assertRole, type AuthenticatedUser } from "../auth/service";
import { assertCurrentTransactionRole } from "../auth/transaction-authorization";
import { mediaIdPattern, publicImagePrefix } from "../../lib/media/public-image";
import type {
  CategoryCreateInput,
  CategoryUpdateInput,
  InventoryAdjustmentInput,
  InventoryItemCreateInput,
  InventoryItemUpdateInput,
  ProductCreateInput,
  ProductUpdateInput,
  RecipeUpdateInput,
} from "./contracts";

const BASE_QUANTITY_SCALE = 1000;

export class CatalogError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409,
    readonly code: string,
  ) {
    super(message);
    this.name = "CatalogError";
  }
}

function assertAdmin(actor: AuthenticatedUser) {
  assertRole(actor, ["ADMIN"]);
}

async function assertActiveAdmin(transaction: Transaction, actor: AuthenticatedUser, now: number) {
  await assertCurrentTransactionRole(transaction, actor, ["ADMIN"], now);
}

async function writeAudit(
  transaction: Transaction,
  actorId: string,
  action:
    | "CATEGORY_CHANGE"
    | "PRODUCT_CHANGE"
    | "RECIPE_CHANGE"
    | "INVENTORY_ITEM_CHANGE"
    | "INVENTORY_MOVEMENT",
  entityType: string,
  entityId: string,
  details: Record<string, unknown>,
  now: number,
) {
  await transaction.execute({
    sql: `
      INSERT INTO admin_audit
        (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      randomUUID(),
      actorId,
      action,
      entityType,
      entityId,
      JSON.stringify(details),
      now,
    ],
  });
}

async function rollbackOrAggregate(transaction: Transaction, error: unknown) {
  try {
    await transaction.rollback();
  } catch (rollbackError) {
    throw new AggregateError(
      [error, rollbackError],
      "Catalog operation failed and transaction rollback also failed.",
    );
  }
}

function mapConstraintError(error: unknown): never {
  if (error instanceof CatalogError || error instanceof AuthError) throw error;
  const message = error instanceof Error ? error.message : String(error);
  if (/UNIQUE constraint failed/i.test(message)) {
    throw new CatalogError("El identificador ya está en uso.", 409, "DUPLICATE");
  }
  if (/insufficient_stock_inactive_item_or_balance_limit/i.test(message)) {
    throw new CatalogError("El ajuste dejaría el inventario en negativo.", 409, "INSUFFICIENT_STOCK");
  }
  if (/item_used_by_sellable_product|category_has_sellable_products/i.test(message)) {
    throw new CatalogError(
      "Desactiva primero los productos que dependen de este registro.",
      409,
      "ACTIVE_DEPENDENCY",
    );
  }
  if (/product_category_not_active|invalid_product_recipe|sellable_product_requires_published_media/i.test(message)) {
    throw new CatalogError(
      "El producto requiere una categoría activa, precio confirmado y receta válida.",
      409,
      "PRODUCT_NOT_READY",
    );
  }
  if (/FOREIGN KEY constraint failed/i.test(message)) {
    throw new CatalogError("El registro relacionado no existe.", 409, "INVALID_REFERENCE");
  }
  throw error;
}

function toQuantity(value: unknown, label: string) {
  const stored = Number(value);
  if (!Number.isSafeInteger(stored) || stored < 0 || stored % BASE_QUANTITY_SCALE !== 0) {
    throw new Error(`Stored ${label} is not a valid whole base-unit quantity.`);
  }
  return stored / BASE_QUANTITY_SCALE;
}

async function assertCategoryOrderAvailable(
  transaction: Transaction,
  sortOrder: number,
  exceptId?: string,
) {
  const result = await transaction.execute({
    sql: `
      SELECT id FROM categories
      WHERE sort_order = ? AND status <> 'INACTIVE'
        AND (? IS NULL OR id <> ?)
      LIMIT 1
    `,
    args: [sortOrder, exceptId ?? null, exceptId ?? null],
  });
  if (result.rows.length > 0) {
    throw new CatalogError("Ese orden ya está asignado a otra categoría activa.", 409, "DUPLICATE_ORDER");
  }
}

export async function listAdminCatalog(client: Client, actor: AuthenticatedUser) {
  assertAdmin(actor);
  const [categories, products, recipes] = await Promise.all([
    client.execute(`
      SELECT id, slug, name, sort_order, status, source_kind, source_ids_json
      FROM categories
      ORDER BY sort_order, name, id
    `),
    client.execute(`
      SELECT id, category_id, sku, slug, name, description, price_cents,
             sellable, catalog_state, source_kind, commercial_status, source_ids_json
      FROM products
      ORDER BY sort_order, name, id
    `),
    client.execute(`
      SELECT r.product_id, r.quantity_milli, i.id AS inventory_item_id,
             i.sku AS inventory_sku, i.name AS inventory_name, i.unit AS inventory_unit
      FROM recipe_components r
      JOIN inventory_items i ON i.id = r.inventory_item_id
      ORDER BY r.product_id, r.component_no
    `),
  ]);
  const recipesByProduct = new Map<
    string,
    Array<{
      inventoryItemId: string;
      sku: string;
      name: string;
      unit: string;
      quantity: number;
    }>
  >();
  for (const row of recipes.rows) {
    const productId = String(row.product_id);
    const items = recipesByProduct.get(productId) ?? [];
    items.push({
      inventoryItemId: String(row.inventory_item_id),
      sku: String(row.inventory_sku),
      name: String(row.inventory_name),
      unit: String(row.inventory_unit),
      quantity: toQuantity(row.quantity_milli, "recipe quantity"),
    });
    recipesByProduct.set(productId, items);
  }
  return {
    categories: categories.rows.map((row) => ({
      id: String(row.id),
      slug: String(row.slug),
      name: String(row.name),
      sortOrder: Number(row.sort_order),
      status: String(row.status),
      sourceKind: String(row.source_kind),
      sourceIds: JSON.parse(String(row.source_ids_json)) as string[],
    })),
    products: products.rows.map((row) => ({
      id: String(row.id),
      categoryId: String(row.category_id),
      sku: String(row.sku),
      slug: String(row.slug),
      name: String(row.name),
      description:
        row.commercial_status === "PENDING_CONFIRMATION" ? null : String(row.description),
      priceCents:
        row.price_cents === null ? null : Number(row.price_cents),
      sellable: Number(row.sellable) === 1,
      catalogState: String(row.catalog_state),
      sourceKind: String(row.source_kind),
      commercialStatus: String(row.commercial_status),
      sourceIds: JSON.parse(String(row.source_ids_json)) as string[],
      recipe: recipesByProduct.get(String(row.id)) ?? [],
      recipeComponentCount: recipesByProduct.get(String(row.id))?.length ?? 0,
    })),
  };
}

export async function createCategory(
  client: Client,
  actor: AuthenticatedUser,
  input: CategoryCreateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    await assertCategoryOrderAvailable(transaction, input.sortOrder);
    const id = randomUUID();
    await transaction.execute({
      sql: `
        INSERT INTO categories (
          id, slug, name, sort_order, status, source_kind,
          source_ids_json, source_metadata_json
        )
        VALUES (?, ?, ?, ?, ?, 'MANUAL', '[]', '{}')
      `,
      args: [id, input.slug, input.name, input.sortOrder, input.status],
    });
    await writeAudit(
      transaction,
      actor.userId,
      "CATEGORY_CHANGE",
      "category",
      id,
      { created: true, status: input.status },
      now,
    );
    await transaction.commit();
    return {
      id,
      slug: input.slug,
      name: input.name,
      sortOrder: input.sortOrder,
      status: input.status,
      sourceKind: "MANUAL",
      sourceIds: [],
    };
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

export async function updateCategory(
  client: Client,
  actor: AuthenticatedUser,
  categoryId: string,
  changes: CategoryUpdateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const selected = await transaction.execute({
      sql: "SELECT id, sort_order, status FROM categories WHERE id = ?",
      args: [categoryId],
    });
    if (!selected.rows[0]) {
      throw new CatalogError("No se encontró la categoría.", 404, "NOT_FOUND");
    }
    if (changes.sortOrder !== undefined) {
      await assertCategoryOrderAvailable(transaction, changes.sortOrder, categoryId);
    }
    const assignments: string[] = [];
    const args: Array<string | number> = [];
    if (changes.name !== undefined) {
      assignments.push("name = ?");
      args.push(changes.name);
    }
    if (changes.slug !== undefined) {
      assignments.push("slug = ?");
      args.push(changes.slug);
    }
    if (changes.sortOrder !== undefined) {
      assignments.push("sort_order = ?");
      args.push(changes.sortOrder);
    }
    if (changes.status !== undefined) {
      assignments.push("status = ?");
      args.push(changes.status);
    }
    args.push(categoryId);
    await transaction.execute({
      sql: `UPDATE categories SET ${assignments.join(", ")} WHERE id = ?`,
      args,
    });
    await writeAudit(
      transaction,
      actor.userId,
      "CATEGORY_CHANGE",
      "category",
      categoryId,
      { changed: Object.keys(changes) },
      now,
    );
    const result = await transaction.execute({
      sql: `
        SELECT id, slug, name, sort_order, status, source_kind, source_ids_json
        FROM categories WHERE id = ?
      `,
      args: [categoryId],
    });
    const row = result.rows[0];
    await transaction.commit();
    return {
      id: String(row.id),
      slug: String(row.slug),
      name: String(row.name),
      sortOrder: Number(row.sort_order),
      status: String(row.status),
      sourceKind: String(row.source_kind),
      sourceIds: JSON.parse(String(row.source_ids_json)) as string[],
    };
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

export async function createProduct(
  client: Client,
  actor: AuthenticatedUser,
  input: ProductCreateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const id = input.slug;
    await assertPublishedImage(transaction, input.imageAssetId);
    const commercialStatus =
      input.priceCents !== null || input.description.length > 0
        ? "CONFIRMED"
        : "PENDING_CONFIRMATION";
    await transaction.execute({
      sql: `
        INSERT INTO products (
          id, category_id, sku, slug, name, description, price_cents,
          sellable, catalog_state, source_kind, commercial_status,
          source_ids_json, source_metadata_json, image_asset_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 'MANUAL', ?, '[]', '{}', ?)
      `,
      args: [
        id,
        input.categoryId,
        input.sku,
        input.slug,
        input.name,
        input.description,
        input.priceCents,
        input.catalogState,
        commercialStatus,
        input.imageAssetId ?? null,
      ],
    });
    await writeAudit(
      transaction,
      actor.userId,
      "PRODUCT_CHANGE",
      "product",
      id,
      { created: true, catalogState: input.catalogState },
      now,
    );
    await transaction.commit();
    return {
      id,
      categoryId: input.categoryId,
      sku: input.sku,
      slug: input.slug,
      name: input.name,
      description: input.description || null,
      priceCents: input.priceCents,
      sellable: false,
      catalogState: input.catalogState,
      sourceKind: "MANUAL",
      commercialStatus,
      sourceIds: [],
      recipeComponentCount: 0,
    };
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

async function assertProductSellable(
  transaction: Transaction,
  productId: string,
  categoryId: string,
  catalogState: string,
  priceCents: number | null,
  commercialStatus: string,
  sourceKind: string,
) {
  if (
    catalogState !== "ACTIVE" ||
    priceCents === null ||
    (commercialStatus !== "CONFIRMED" &&
      !(sourceKind === "SYNTHETIC" && commercialStatus === "DEMONSTRATION"))
  ) {
    throw new CatalogError("Confirma el precio y activa el producto antes de habilitar ventas.", 409, "PRODUCT_NOT_READY");
  }
  const category = await transaction.execute({
    sql: "SELECT status FROM categories WHERE id = ?",
    args: [categoryId],
  });
  if (category.rows[0]?.status !== "ACTIVE") {
    throw new CatalogError("Aprueba la categoría antes de habilitar ventas.", 409, "CATEGORY_NOT_ACTIVE");
  }
  const recipe = await transaction.execute({
    sql: `
      SELECT r.quantity_milli, i.on_hand_milli, i.active
      FROM recipe_components r
      JOIN inventory_items i ON i.id = r.inventory_item_id
      WHERE r.product_id = ?
    `,
    args: [productId],
  });
  if (
    recipe.rows.length === 0 ||
    recipe.rows.some(
      (row) =>
        Number(row.active) !== 1 ||
        Number(row.on_hand_milli) < Number(row.quantity_milli),
    )
  ) {
    throw new CatalogError("Completa una receta con existencias suficientes.", 409, "RECIPE_OR_STOCK_REQUIRED");
  }
}

async function assertPublishedImage(transaction: Transaction, id: string | null | undefined) {
  if (id == null) return;
  const { rows } = await transaction.execute({
    sql: "SELECT 1 FROM media_assets WHERE id = ? AND state = 'PUBLISHED'",
    args: [id],
  });
  if (rows.length === 0) {
    throw new CatalogError("Selecciona una imagen aprobada.", 400, "INVALID_MEDIA");
  }
}

export async function updateProduct(
  client: Client,
  actor: AuthenticatedUser,
  productId: string,
  changes: ProductUpdateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const selected = await transaction.execute({
      sql: `
        SELECT category_id, description, price_cents, sellable,
               catalog_state, source_kind, commercial_status
        FROM products WHERE id = ?
      `,
      args: [productId],
    });
    const existing = selected.rows[0];
    if (!existing) throw new CatalogError("No se encontró el producto.", 404, "NOT_FOUND");
    await assertPublishedImage(transaction, changes.imageAssetId);

    const sourceKind = String(existing.source_kind);
    const priceCents = Object.hasOwn(changes, "priceCents")
      ? changes.priceCents ?? null
      : existing.price_cents === null
        ? null
        : Number(existing.price_cents);
    const description = changes.description ?? String(existing.description);
    let commercialStatus = String(existing.commercial_status);
    if (sourceKind === "SYNTHETIC") {
      if (changes.commercialStatus !== undefined) {
        throw new CatalogError("Los datos sintéticos conservan su estado de demostración.", 400, "INVALID_STATUS");
      }
      commercialStatus = "DEMONSTRATION";
    } else if (changes.commercialStatus !== undefined) {
      commercialStatus = changes.commercialStatus;
    } else if (changes.priceCents !== undefined || changes.description !== undefined) {
      commercialStatus =
        priceCents !== null || description.trim().length > 0
          ? "CONFIRMED"
          : "PENDING_CONFIRMATION";
    }
    if (
      commercialStatus === "PENDING_CONFIRMATION" &&
      (priceCents !== null || description.trim().length > 0)
    ) {
      throw new CatalogError(
        "Los datos comerciales pendientes no pueden incluir precio ni descripción vigente.",
        400,
        "INVALID_COMMERCIAL_DATA",
      );
    }
    if (sourceKind === "SYNTHETIC" && commercialStatus !== "DEMONSTRATION") {
      throw new CatalogError("Los datos sintéticos conservan su estado de demostración.", 400, "INVALID_STATUS");
    }

    const categoryId = changes.categoryId ?? String(existing.category_id);
    const catalogState = changes.catalogState ?? String(existing.catalog_state);
    const wasSellable = Number(existing.sellable) === 1;
    const sellable =
      changes.sellable ??
      (changes.catalogState === "DRAFT" || changes.catalogState === "INACTIVE" ||
      changes.categoryId !== undefined
        ? false
        : wasSellable);
    if (sellable) {
      await assertProductSellable(
        transaction,
        productId,
        categoryId,
        catalogState,
        priceCents,
        commercialStatus,
        sourceKind,
      );
    }

    const fields: Record<string, string | number | null> = {};
    for (const [inputKey, column] of [
      ["sku", "sku"],
      ["slug", "slug"],
      ["name", "name"],
      ["categoryId", "category_id"],
      ["description", "description"],
      ["priceCents", "price_cents"],
      ["catalogState", "catalog_state"],
      ["sellable", "sellable"],
      ["imageAssetId", "image_asset_id"],
    ] as const) {
      if (Object.hasOwn(changes, inputKey)) {
        const value = changes[inputKey];
        fields[column] =
          inputKey === "sellable"
            ? Number(value)
            : value === null
              ? null
              : value as string | number;
      }
    }
    if (
      changes.commercialStatus !== undefined ||
      changes.priceCents !== undefined ||
      changes.description !== undefined
    ) {
      fields.commercial_status = commercialStatus;
    }
    if (wasSellable && !sellable) fields.sellable = 0;
    const columns = Object.keys(fields);
    if (columns.length === 0) {
      throw new CatalogError("No hay cambios para guardar.", 400, "INVALID_REQUEST");
    }
    await transaction.execute({
      sql: `UPDATE products SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`,
      args: [...columns.map((column) => fields[column]), productId],
    });
    await writeAudit(
      transaction,
      actor.userId,
      "PRODUCT_CHANGE",
      "product",
      productId,
      { changed: Object.keys(changes), sellable },
      now,
    );
    const result = await transaction.execute({
      sql: `
        SELECT id, category_id, sku, slug, name, description, price_cents,
               sellable, catalog_state, source_kind, commercial_status, source_ids_json
        FROM products WHERE id = ?
      `,
      args: [productId],
    });
    const row = result.rows[0];
    const recipe = await transaction.execute({
      sql: "SELECT COUNT(*) AS count FROM recipe_components WHERE product_id = ?",
      args: [productId],
    });
    await transaction.commit();
    return {
      id: String(row.id),
      categoryId: String(row.category_id),
      sku: String(row.sku),
      slug: String(row.slug),
      name: String(row.name),
      description:
        row.commercial_status === "PENDING_CONFIRMATION"
          ? null
          : String(row.description) || null,
      priceCents:
        row.price_cents === null ? null : Number(row.price_cents),
      sellable: Number(row.sellable) === 1,
      catalogState: String(row.catalog_state),
      sourceKind: String(row.source_kind),
      commercialStatus: String(row.commercial_status),
      sourceIds: JSON.parse(String(row.source_ids_json)) as string[],
      recipeComponentCount: Number(recipe.rows[0].count),
    };
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

export async function updateProductRecipe(
  client: Client,
  actor: AuthenticatedUser,
  productId: string,
  input: RecipeUpdateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const product = await transaction.execute({
      sql: "SELECT sellable FROM products WHERE id = ?",
      args: [productId],
    });
    if (!product.rows[0]) throw new CatalogError("No se encontró el producto.", 404, "NOT_FOUND");
    if (Number(product.rows[0].sellable) === 1) {
      throw new CatalogError("Desactiva el producto en POS antes de editar la receta.", 409, "PRODUCT_ACTIVE");
    }
    const inventoryIds = input.components.map((component) => component.inventoryItemId);
    if (inventoryIds.length > 0) {
      const placeholders = inventoryIds.map(() => "?").join(", ");
      const items = await transaction.execute({
        sql: `SELECT id, active FROM inventory_items WHERE id IN (${placeholders})`,
        args: inventoryIds,
      });
      if (
        items.rows.length !== inventoryIds.length ||
        items.rows.some((row) => Number(row.active) !== 1)
      ) {
        throw new CatalogError("La receta contiene insumos inexistentes o inactivos.", 400, "INVALID_RECIPE");
      }
    }
    await transaction.execute({
      sql: "DELETE FROM recipe_components WHERE product_id = ?",
      args: [productId],
    });
    for (const [index, component] of input.components.entries()) {
      await transaction.execute({
        sql: `
          INSERT INTO recipe_components
            (product_id, component_no, inventory_item_id, quantity_milli)
          VALUES (?, ?, ?, ?)
        `,
        args: [
          productId,
          index + 1,
          component.inventoryItemId,
          component.quantity * BASE_QUANTITY_SCALE,
        ],
      });
    }
    await writeAudit(
      transaction,
      actor.userId,
      "RECIPE_CHANGE",
      "product",
      productId,
      { componentCount: input.components.length },
      now,
    );
    await transaction.commit();
    return { productId, componentCount: input.components.length };
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

function inventoryItemRow(row: Record<string, unknown>) {
  const quantity = toQuantity(row.on_hand_milli, "stock");
  const lowStockQuantity = toQuantity(row.low_stock_milli, "low stock threshold");
  return {
    id: String(row.id),
    sku: String(row.sku),
    name: String(row.name),
    unit: String(row.unit),
    active: Number(row.active) === 1,
    onHandQuantity: quantity,
    lowStockQuantity,
    lowStock: quantity <= lowStockQuantity,
  };
}

export async function listInventoryItems(client: Client, actor: AuthenticatedUser) {
  assertAdmin(actor);
  const result = await client.execute(`
    SELECT id, sku, name, unit, active, on_hand_milli, low_stock_milli
    FROM inventory_items
    ORDER BY name, id
  `);
  return result.rows.map((row) => inventoryItemRow(row));
}

export async function createInventoryItem(
  client: Client,
  actor: AuthenticatedUser,
  input: InventoryItemCreateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const id = randomUUID();
    await transaction.execute({
      sql: `
        INSERT INTO inventory_items
          (id, sku, name, unit, active, on_hand_milli, low_stock_milli)
        VALUES (?, ?, ?, ?, 1, 0, ?)
      `,
      args: [
        id,
        input.sku,
        input.name,
        input.unit,
        input.lowStockQuantity * BASE_QUANTITY_SCALE,
      ],
    });
    await writeAudit(
      transaction,
      actor.userId,
      "INVENTORY_ITEM_CHANGE",
      "inventory_item",
      id,
      { created: true, unit: input.unit },
      now,
    );
    if (input.initialQuantity > 0) {
      if (!input.initialReason) {
        throw new CatalogError("Incluye el motivo del ingreso inicial.", 400, "REASON_REQUIRED");
      }
      const adjustmentKey = `inventory-opening:${id}`;
      const adjustmentHash = createHash("sha256")
        .update(`${id}:${input.initialQuantity}:${input.unit}`, "utf8")
        .digest();
      await transaction.execute({
        sql: `
          INSERT INTO inventory_movements
            (inventory_item_id, actor_user_id, kind, delta_milli,
             adjustment_key, adjustment_hash, reason, created_at)
          VALUES (?, ?, 'OPENING', ?, ?, ?, ?, ?)
        `,
        args: [
          id,
          actor.userId,
          input.initialQuantity * BASE_QUANTITY_SCALE,
          adjustmentKey,
          adjustmentHash,
          input.initialReason,
          now,
        ],
      });
      await writeAudit(
        transaction,
        actor.userId,
        "INVENTORY_MOVEMENT",
        "inventory_item",
        id,
        { kind: "OPENING", quantity: input.initialQuantity, unit: input.unit },
        now,
      );
    }
    const result = await transaction.execute({
      sql: `
        SELECT id, sku, name, unit, active, on_hand_milli, low_stock_milli
        FROM inventory_items WHERE id = ?
      `,
      args: [id],
    });
    await transaction.commit();
    return inventoryItemRow(result.rows[0]);
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

export async function updateInventoryItem(
  client: Client,
  actor: AuthenticatedUser,
  inventoryItemId: string,
  changes: InventoryItemUpdateInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const selected = await transaction.execute({
      sql: "SELECT id FROM inventory_items WHERE id = ?",
      args: [inventoryItemId],
    });
    if (!selected.rows[0]) {
      throw new CatalogError("No se encontró el insumo.", 404, "NOT_FOUND");
    }
    const fields: Record<string, string | number> = {};
    if (changes.name !== undefined) fields.name = changes.name;
    if (changes.lowStockQuantity !== undefined) {
      fields.low_stock_milli = changes.lowStockQuantity * BASE_QUANTITY_SCALE;
    }
    if (changes.active !== undefined) fields.active = Number(changes.active);
    const columns = Object.keys(fields);
    await transaction.execute({
      sql: `UPDATE inventory_items SET ${columns.map((column) => `${column} = ?`).join(", ")} WHERE id = ?`,
      args: [...columns.map((column) => fields[column]), inventoryItemId],
    });
    await writeAudit(
      transaction,
      actor.userId,
      "INVENTORY_ITEM_CHANGE",
      "inventory_item",
      inventoryItemId,
      {
        changed: Object.keys(changes).filter((key) => key !== "reason"),
        reason: changes.reason ?? null,
      },
      now,
    );
    const result = await transaction.execute({
      sql: `
        SELECT id, sku, name, unit, active, on_hand_milli, low_stock_milli
        FROM inventory_items WHERE id = ?
      `,
      args: [inventoryItemId],
    });
    await transaction.commit();
    return inventoryItemRow(result.rows[0]);
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

export async function adjustInventory(
  client: Client,
  actor: AuthenticatedUser,
  inventoryItemId: string,
  input: InventoryAdjustmentInput,
  now = Date.now(),
) {
  assertAdmin(actor);
  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actor, now);
    const adjustmentHash = createHash("sha256")
      .update(
        JSON.stringify({
          inventoryItemId,
          deltaQuantity: input.deltaQuantity,
          reason: input.reason,
        }),
        "utf8",
      )
      .digest();
    const previous = await transaction.execute({
      sql: `
        SELECT id, inventory_item_id, kind, delta_milli, adjustment_hash,
               reason, created_at
        FROM inventory_movements
        WHERE actor_user_id = ? AND adjustment_key = ?
      `,
      args: [actor.userId, input.idempotencyKey],
    });
    if (previous.rows[0]) {
      const storedHash: unknown = previous.rows[0].adjustment_hash;
      const existingHash =
        storedHash instanceof ArrayBuffer
          ? Buffer.from(new Uint8Array(storedHash))
          : storedHash instanceof Uint8Array
            ? Buffer.from(storedHash)
            : null;
      if (!existingHash) {
        throw new Error("Stored inventory adjustment hash is not binary data.");
      }
      if (!existingHash.equals(adjustmentHash)) {
        throw new CatalogError("La clave de reintento ya se usó con otros datos.", 409, "IDEMPOTENCY_CONFLICT");
      }
      const existing = previous.rows[0];
      await transaction.commit();
      return {
        id: Number(existing.id),
        inventoryItemId: String(existing.inventory_item_id),
        kind: String(existing.kind),
        deltaQuantity: Number(existing.delta_milli) / BASE_QUANTITY_SCALE,
        reason: String(existing.reason),
        createdAt: Number(existing.created_at),
        replayed: true,
      };
    }
    const item = await transaction.execute({
      sql: "SELECT active FROM inventory_items WHERE id = ?",
      args: [inventoryItemId],
    });
    if (!item.rows[0]) throw new CatalogError("No se encontró el insumo.", 404, "NOT_FOUND");
    if (Number(item.rows[0].active) !== 1) {
      throw new CatalogError("No se puede ajustar un insumo inactivo.", 409, "ITEM_INACTIVE");
    }

    await transaction.execute({
      sql: `
        INSERT INTO inventory_movements
          (inventory_item_id, actor_user_id, kind, delta_milli,
           adjustment_key, adjustment_hash, reason, created_at)
        VALUES (?, ?, 'ADJUSTMENT', ?, ?, ?, ?, ?)
      `,
      args: [
        inventoryItemId,
        actor.userId,
        input.deltaQuantity * BASE_QUANTITY_SCALE,
        input.idempotencyKey,
        adjustmentHash,
        input.reason,
        now,
      ],
    });
    await writeAudit(
      transaction,
      actor.userId,
      "INVENTORY_MOVEMENT",
      "inventory_item",
      inventoryItemId,
      {
        kind: "ADJUSTMENT",
        deltaQuantity: input.deltaQuantity,
        reason: input.reason,
      },
      now,
    );
    const result = await transaction.execute({
      sql: `
        SELECT id, inventory_item_id, kind, delta_milli, reason, created_at
        FROM inventory_movements
        WHERE actor_user_id = ? AND adjustment_key = ?
      `,
      args: [actor.userId, input.idempotencyKey],
    });
    const row = result.rows[0];
    await transaction.commit();
    return {
      id: Number(row.id),
      inventoryItemId: String(row.inventory_item_id),
      kind: String(row.kind),
      deltaQuantity: Number(row.delta_milli) / BASE_QUANTITY_SCALE,
      reason: String(row.reason),
      createdAt: Number(row.created_at),
      replayed: false,
    };
  } catch (error) {
    await rollbackOrAggregate(transaction, error);
    return mapConstraintError(error);
  }
}

export async function listInventoryMovements(
  client: Client,
  actor: AuthenticatedUser,
  inventoryItemId: string,
) {
  assertAdmin(actor);
  const result = await client.execute({
    sql: `
      SELECT id, kind, delta_milli, adjustment_key, reason, created_at
      FROM inventory_movements
      WHERE inventory_item_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 200
    `,
    args: [inventoryItemId],
  });
  return result.rows.map((row) => ({
    id: Number(row.id),
    kind: String(row.kind),
    deltaQuantity: Number(row.delta_milli) / BASE_QUANTITY_SCALE,
    adjustmentKey: row.adjustment_key === null ? null : String(row.adjustment_key),
    reason: String(row.reason),
    createdAt: Number(row.created_at),
  }));
}

export async function listSellableProducts(client: Client) {
  const result = await client.execute(`
    SELECT p.id, p.sku, p.slug, p.name, p.price_cents, p.category_id,
           p.commercial_status,
           c.name AS category_name, p.sort_order, m.id AS published_image_id
    FROM products p
    JOIN categories c ON c.id = p.category_id AND c.status = 'ACTIVE'
    LEFT JOIN media_assets m ON m.id = p.image_asset_id AND m.state = 'PUBLISHED'
      AND p.source_kind <> 'SYNTHETIC'
    WHERE p.sellable = 1 AND p.catalog_state = 'ACTIVE'
    ORDER BY c.sort_order, p.sort_order, p.name, p.id
  `);
  const productIds = result.rows.map((row) => String(row.id));
  if (productIds.length === 0) return [];
  const placeholders = productIds.map(() => "?").join(", ");
  const components = await client.execute({
    sql: `
      SELECT r.product_id, r.quantity_milli, i.on_hand_milli, i.active
      FROM recipe_components r
      JOIN inventory_items i ON i.id = r.inventory_item_id
      WHERE r.product_id IN (${placeholders})
    `,
    args: productIds,
  });
  const availableByProduct = new Map<string, boolean>();
  const componentCounts = new Map<string, number>();
  for (const row of components.rows) {
    const productId = String(row.product_id);
    const enoughStock =
      Number(row.active) === 1 &&
      Number(row.on_hand_milli) >= Number(row.quantity_milli);
    availableByProduct.set(
      productId,
      (availableByProduct.get(productId) ?? true) && enoughStock,
    );
    componentCounts.set(productId, (componentCounts.get(productId) ?? 0) + 1);
  }
  return result.rows.map((row) => {
    const id = String(row.id);
    const imageId = String(row.published_image_id ?? "");
    const priceCents = Number(row.price_cents);
    if (!Number.isSafeInteger(priceCents) || priceCents < 0) {
      throw new Error(`Sellable product ${id} has an invalid price.`);
    }
    return {
      id,
      sku: String(row.sku),
      slug: String(row.slug),
      name: String(row.name),
      priceCents,
      imageUrl: process.env.ROSI_BLOB_PUBLIC_MEDIA === "1" && mediaIdPattern.test(imageId)
        ? publicImagePrefix + imageId : null,
      categoryId: String(row.category_id),
      categoryName: String(row.category_name),
      commercialStatus: String(row.commercial_status),
      available:
        (componentCounts.get(id) ?? 0) > 0 && (availableByProduct.get(id) ?? false),
    };
  });
}
