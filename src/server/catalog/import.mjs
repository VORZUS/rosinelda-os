import { randomUUID } from "node:crypto";
import { z } from "zod";

const sourceId = z.string().regex(/^R\d+$/);
const categorySchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  status: z.enum(["propuesta", "aprobada"]),
  order: z.number().int().min(0).max(10000),
  productIds: z.array(z.string().min(1)),
  sourceIds: z.array(sourceId).min(1),
}).passthrough();

const productSchema = z.object({
  id: z.string().min(1).max(80),
  slug: z.string().min(1).max(120),
  name: z.string().min(1).max(160),
  categoryId: z.string().min(1).max(80),
  identificationStatus: z.enum(["documentada", "historica", "demostracion"]),
  commercialStatus: z.enum(["pendiente_confirmacion", "confirmado"]),
  priceCents: z.number().int().min(0).max(100000000).nullable(),
  imageUrl: z.string().url().nullable(),
  sourceIds: z.array(sourceId).min(1),
}).passthrough();

const importSchema = z.object({
  source: z.object({
    publicationAuthorized: z.boolean().nullable(),
  }).passthrough(),
  categories: z.array(categorySchema).min(1),
  products: z.array(productSchema).min(1),
}).passthrough();

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function sourceKind(status) {
  switch (status) {
    case "documentada":
      return "DOCUMENTED";
    case "historica":
      return "HISTORICAL";
    case "demostracion":
      return "SYNTHETIC";
  }
}

function categoryStatus(status) {
  return status === "aprobada" ? "ACTIVE" : "PROPOSED";
}

async function writeAudit(transaction, actorUserId, action, entityType, entityId, details, now) {
  await transaction.execute({
    sql: `
      INSERT INTO admin_audit
        (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      randomUUID(),
      actorUserId,
      action,
      entityType,
      entityId,
      canonicalJson(details),
      now,
    ],
  });
}

async function assertActiveAdmin(transaction, actorUserId) {
  const result = await transaction.execute({
    sql: "SELECT 1 FROM users WHERE id = ? AND role = 'ADMIN' AND active = 1",
    args: [actorUserId],
  });
  if (result.rows.length === 0) {
    throw new Error("Documented catalog import requires an active administrator.");
  }
}

async function insertCategory(transaction, category, actorUserId, now) {
  const sourceIdsJson = canonicalJson(category.sourceIds);
  const sourceMetadataJson = canonicalJson(category);
  const inserted = await transaction.execute({
    sql: `
      INSERT INTO categories (
        id, slug, name, sort_order, status, source_kind,
        source_ids_json, source_metadata_json
      )
      VALUES (?, ?, ?, ?, ?, 'DOCUMENTED', ?, ?)
      ON CONFLICT(id) DO NOTHING
    `,
    args: [
      category.id,
      category.id,
      category.name,
      category.order,
      categoryStatus(category.status),
      sourceIdsJson,
      sourceMetadataJson,
    ],
  });
  const existing = await transaction.execute({
    sql: `
      SELECT source_kind, source_ids_json, source_metadata_json
      FROM categories WHERE id = ?
    `,
    args: [category.id],
  });
  const row = existing.rows[0];
  if (
    row?.source_kind !== "DOCUMENTED" ||
    row.source_ids_json !== sourceIdsJson ||
    row.source_metadata_json !== sourceMetadataJson
  ) {
    throw new Error(`Catalog import conflict for category ${category.id}.`);
  }
  if (Number(inserted.rowsAffected) > 0) {
    await writeAudit(
      transaction,
      actorUserId,
      "CATEGORY_CHANGE",
      "category",
      category.id,
      { imported: true, sourceKind: "DOCUMENTED" },
      now,
    );
    return true;
  }
  return false;
}

async function insertProduct(transaction, product, order, actorUserId, now) {
  const kind = sourceKind(product.identificationStatus);
  const sourceIdsJson = canonicalJson(product.sourceIds);
  const sourceMetadataJson = canonicalJson(product);
  const commercialStatus =
    product.commercialStatus === "confirmado"
      ? "CONFIRMED"
      : "PENDING_CONFIRMATION";
  const inserted = await transaction.execute({
    sql: `
      INSERT INTO products (
        id, category_id, image_asset_id, sku, slug, name, description,
        price_cents, sellable, catalog_state, source_kind, commercial_status,
        source_ids_json, source_metadata_json, sort_order
      )
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, 0, 'ACTIVE', ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO NOTHING
    `,
    args: [
      product.id,
      product.categoryId,
      `DOC-${product.id.toUpperCase()}`,
      product.slug,
      product.name,
      product.description ?? "",
      product.priceCents,
      kind,
      commercialStatus,
      sourceIdsJson,
      sourceMetadataJson,
      order,
    ],
  });
  const existing = await transaction.execute({
    sql: `
      SELECT source_kind, source_ids_json, source_metadata_json
      FROM products WHERE id = ?
    `,
    args: [product.id],
  });
  const row = existing.rows[0];
  if (
    row?.source_kind !== kind ||
    row.source_ids_json !== sourceIdsJson ||
    row.source_metadata_json !== sourceMetadataJson
  ) {
    throw new Error(`Catalog import conflict for product ${product.id}.`);
  }
  if (Number(inserted.rowsAffected) > 0) {
    await writeAudit(
      transaction,
      actorUserId,
      "PRODUCT_CHANGE",
      "product",
      product.id,
      { imported: true, sourceKind: kind },
      now,
    );
    return true;
  }
  return false;
}

export async function importDocumentedCatalog(
  client,
  input,
  { actorUserId = "admin-qa", now = Date.now() } = {},
) {
  const catalog = importSchema.parse(input);
  if (
    catalog.source.publicationAuthorized !== true &&
    catalog.products.some((product) => product.imageUrl !== null)
  ) {
    throw new Error("Unapproved catalog media cannot be imported for publication.");
  }

  const productIds = new Set();
  const categoryIds = new Set();
  const productToCategory = new Map();
  for (const product of catalog.products) {
    if (productIds.has(product.id)) {
      throw new Error(`Duplicate product ID in catalog: ${product.id}.`);
    }
    productIds.add(product.id);
    if (product.id !== product.slug) {
      throw new Error(`Product slug must match its stable ID: ${product.id}.`);
    }
    productToCategory.set(product.id, product.categoryId);
  }
  for (const category of catalog.categories) {
    if (categoryIds.has(category.id)) {
      throw new Error(`Duplicate category ID in catalog: ${category.id}.`);
    }
    categoryIds.add(category.id);
    for (const productId of category.productIds) {
      if (
        !productIds.has(productId) ||
        productToCategory.get(productId) !== category.id
      ) {
        throw new Error(`Invalid product/category reference: ${productId}.`);
      }
    }
  }
  for (const product of catalog.products) {
    if (!categoryIds.has(product.categoryId)) {
      throw new Error(`Unknown category for product ${product.id}.`);
    }
  }

  const transaction = await client.transaction("write");
  try {
    await assertActiveAdmin(transaction, actorUserId);
    let categoriesInserted = 0;
    let productsInserted = 0;
    for (const category of catalog.categories) {
      if (await insertCategory(transaction, category, actorUserId, now)) {
        categoriesInserted += 1;
      }
    }
    for (const [index, product] of catalog.products.entries()) {
      if (
        await insertProduct(
          transaction,
          product,
          index,
          actorUserId,
          now,
        )
      ) {
        productsInserted += 1;
      }
    }
    await transaction.commit();
    return {
      categoriesInserted,
      productsInserted,
      categoriesUnchanged: catalog.categories.length - categoriesInserted,
      productsUnchanged: catalog.products.length - productsInserted,
    };
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "Catalog import failed and transaction rollback also failed.",
      );
    }
    throw error;
  }
}
