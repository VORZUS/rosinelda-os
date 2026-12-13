import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import catalogData from "../../src/data/catalog.json";
import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";

import { importDocumentedCatalog } from "../../src/server/catalog/import.mjs";
import { CatalogDataSchema } from "../../src/lib/catalog/schema";
import { DatabaseCatalogRepository } from "../../src/server/catalog/repository";
import {
  adjustInventory,
  createCategory,
  createInventoryItem,
  createProduct,
  listAdminCatalog,
  listSellableProducts,
  updateInventoryItem,
  updateProduct,
  updateProductRecipe,
} from "../../src/server/catalog/management";
import { runMigrations } from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";

const migrationDirectory = fileURLToPath(
  new URL("../../db/migrations/", import.meta.url),
);
const admin = {
  userId: "admin-qa",
  loginIdentifier: "admin@example.test",
  role: "ADMIN" as const,
  sessionId: "qa-session",
  expiresAt: Date.UTC(2027, 0, 1),
};

async function withDatabase(test: (client: Client) => Promise<void>) {
  const client = createClient({ url: "file::memory:", intMode: "number" });
  try {
    await runMigrations(client);
    await seedDemoData(client);
    await client.execute({
      sql: "INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
      args: [admin.sessionId, new Uint8Array(32).fill(8), admin.userId, Date.UTC(2026, 11, 11), admin.expiresAt],
    });
    await test(client);
  } finally {
    client.close();
  }
}

describe("documented catalog import", () => {
  it("propagates an ADMIN price edit to POS and the linked local QA catalog detail", async () => {
    await withDatabase(async (client) => {
      await importDocumentedCatalog(client, catalogData);
      const commercialCatalog = new DatabaseCatalogRepository(async () => client);
      const qaCatalog = new DatabaseCatalogRepository(async () => client, () => true);
      const entry = (await qaCatalog.getCatalogSnapshot()).products.find(({ id }) => id === "P-COPA");
      expect(entry).toMatchObject({ priceCents: 300, identificationStatus: "demostracion" });
      if (!entry) throw new Error("Missing F-BASE product link.");

      await updateProduct(client, admin, entry.id, { priceCents: 350 }, Date.UTC(2026, 11, 11, 16));
      expect((await listSellableProducts(client)).find(({ id }) => id === entry.id))
        .toMatchObject({ priceCents: 350 });
      expect(await qaCatalog.getProductBySlug(entry.slug)).toMatchObject({ priceCents: 350 });
      expect(await commercialCatalog.getProductBySlug(entry.slug)).toBeNull();
    });
  });

  it("imports the reviewed products idempotently without commercial or media data", async () => {
    await withDatabase(async (client) => {
      const first = await importDocumentedCatalog(client, catalogData);
      const second = await importDocumentedCatalog(client, catalogData);
      const seedAgain = await seedDemoData(client);

      expect(first).toEqual({
        categoriesInserted: 2,
        productsInserted: 2,
        categoriesUnchanged: 0,
        productsUnchanged: 0,
      });
      expect(second).toEqual({
        categoriesInserted: 0,
        productsInserted: 0,
        categoriesUnchanged: 2,
        productsUnchanged: 2,
      });
      expect(seedAgain).toEqual({ seeded: false, productCount: 6 });

      const documentedProducts = await client.execute(`
        SELECT id, price_cents, sellable, image_asset_id, catalog_state,
               source_kind, commercial_status, source_ids_json
        FROM products
        WHERE source_kind = 'DOCUMENTED'
        ORDER BY id
      `);
      expect(documentedProducts.rows).toHaveLength(2);
      for (const product of documentedProducts.rows) {
        expect(product.price_cents).toBeNull();
        expect(Number(product.sellable)).toBe(0);
        expect(product.image_asset_id).toBeNull();
        expect(product.catalog_state).toBe("ACTIVE");
        expect(product.source_kind).toBe("DOCUMENTED");
        expect(product.commercial_status).toBe("PENDING_CONFIRMATION");
        expect(JSON.parse(String(product.source_ids_json)).length).toBeGreaterThan(0);
      }

      const categories = await client.execute(`
        SELECT COUNT(*) AS count
        FROM categories
        WHERE source_kind = 'DOCUMENTED' AND status = 'PROPOSED'
      `);
      expect(Number(categories.rows[0].count)).toBe(2);

      const audit = await client.execute(`
        SELECT COUNT(*) AS count
        FROM admin_audit
        WHERE action IN ('CATEGORY_CHANGE', 'PRODUCT_CHANGE')
      `);
      expect(Number(audit.rows[0].count)).toBe(4);
    });
  });

  it("supports audited catalog, recipe, stock, and POS availability operations", async () => {
      await withDatabase(async (client) => {
        const category = await createCategory(
          client,
          admin,
          { slug: "qa-recipes", name: "Categoría QA receta", sortOrder: 50, status: "ACTIVE" },
          1000,
        );
        const product = await createProduct(
          client,
          admin,
          {
            sku: "QA-RECIPE",
            slug: "qa-recipe",
            name: "Producto QA receta",
            categoryId: category.id,
            description: "",
            priceCents: 400,
            catalogState: "DRAFT",
          },
          1001,
        );
        const item = await createInventoryItem(
          client,
          admin,
          {
            sku: "QA-INGREDIENT",
            name: "Insumo QA receta",
            unit: "g",
            initialQuantity: 10,
            initialReason: "Apertura de fixture QA",
            lowStockQuantity: 2,
          },
          1002,
        );
        await updateProductRecipe(
          client,
          admin,
          product.id,
          {
            components: [{ inventoryItemId: item.id, quantity: 1 }],
          },
          1003,
        );
        const activated = await updateProduct(
          client,
          admin,
          product.id,
          { catalogState: "ACTIVE", sellable: true },
          1004,
        );
        expect(activated.sellable).toBe(true);

        const adjustmentInput = {
          idempotencyKey: "inventory-adjustment-0001",
          deltaQuantity: -9,
          reason: "Salida para prueba de inventario",
        };
        const adjustment = await adjustInventory(
          client,
          admin,
          item.id,
          adjustmentInput,
          1005,
        );
        const replay = await adjustInventory(
          client,
          admin,
          item.id,
          adjustmentInput,
          1006,
        );
        expect(adjustment.deltaQuantity).toBe(-9);
        expect(adjustment.replayed).toBe(false);
        expect(replay.id).toBe(adjustment.id);
        expect(replay.replayed).toBe(true);

        const posProducts = await listSellableProducts(client);
        expect(posProducts.find((candidate) => candidate.id === product.id)).toMatchObject({
          available: true,
          priceCents: 400,
        });

        await expect(
          adjustInventory(
            client,
            admin,
            item.id,
            {
              idempotencyKey: "inventory-adjustment-0002",
              deltaQuantity: -2,
              reason: "Intento de salida excesiva",
            },
            1007,
          ),
        ).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
        await expect(
          updateInventoryItem(
            client,
            admin,
            item.id,
            { active: false, reason: "Prueba de bloqueo por receta activa" },
            1008,
          ),
        ).rejects.toMatchObject({ code: "ACTIVE_DEPENDENCY" });

        const stock = await client.execute(
          "SELECT on_hand_milli FROM inventory_items WHERE id = ?",
          [item.id],
        );
        expect(Number(stock.rows[0].on_hand_milli)).toBe(1000);
      });
  });

  it("maps persisted documented and manual products to the public contract without publishing media", async () => {
    await withDatabase(async (client) => {
      await importDocumentedCatalog(client, catalogData);
      const repository = new DatabaseCatalogRepository(async () => client);
      const documented = await repository.getCatalogSnapshot();
      expect(documented.products).toHaveLength(2);
      expect(documented.categories).toHaveLength(2);
      expect(
        documented.products.every(
          (product) =>
            product.priceCents === null &&
            product.availability === null &&
            product.imageUrl === null,
        ),
      ).toBe(true);

      const category = await createCategory(
        client,
        admin,
        {
          slug: "category-manual",
          name: "Categoría manual",
          sortOrder: 50,
          status: "ACTIVE",
        },
      );
      await createProduct(client, admin, {
        sku: "MANUAL-ITEM",
        slug: "manual-item",
        name: "Producto manual",
        categoryId: category.id,
        description: "Dato de administración",
        priceCents: 350,
        catalogState: "ACTIVE",
      });

      const updated = await repository.getCatalogSnapshot();
      const manual = updated.products.find((product) => product.id === "manual-item");
      expect(updated.products).toHaveLength(3);
      expect(updated.categories).toHaveLength(3);
      expect(manual).toMatchObject({
        id: "manual-item",
        slug: "manual-item",
        identificationStatus: "manual",
        commercialStatus: "confirmado",
        priceCents: 350,
        imageUrl: null,
        sourceIds: [],
      });
    });
  });

  it("denies CASHIER access to catalog administration", async () => {
    await withDatabase(async (client) => {
      const cashier = {
        ...admin,
        userId: "cajero-a",
        loginIdentifier: "cajero-a@example.test",
        role: "CASHIER" as const,
      };
      await expect(listAdminCatalog(client, cashier)).rejects.toMatchObject({ status: 403 });
      await expect(
        createCategory(client, cashier, {
          slug: "cashier-category",
          name: "No autorizada",
          sortOrder: 50,
          status: "PROPOSED",
        }),
      ).rejects.toMatchObject({ status: 403 });
      const categories = await client.execute("SELECT COUNT(*) AS count FROM categories");
      expect(Number(categories.rows[0].count)).toBe(5);
    });
  });

  it("rejects unauthorized media and non-admin imports without partial writes", async () => {
    await withDatabase(async (client) => {
      const unauthorizedMedia = structuredClone(
        CatalogDataSchema.parse(catalogData),
      );
      unauthorizedMedia.products[0].imageUrl = "https://example.test/private.webp";

      await expect(
        importDocumentedCatalog(client, unauthorizedMedia),
      ).rejects.toThrow("Unapproved catalog media cannot be imported");

      await expect(
        importDocumentedCatalog(client, catalogData, {
          actorUserId: "cajero-a",
        }),
      ).rejects.toThrow("requires an active administrator");

      const products = await client.execute(
        "SELECT COUNT(*) AS count FROM products WHERE source_kind = 'DOCUMENTED'",
      );
      expect(Number(products.rows[0].count)).toBe(0);
    });
  });

  it("upgrades seeded version 0002 data and restores dependent triggers", async () => {
    const legacyDirectory = await mkdtemp(join(tmpdir(), "rosinelda-catalog-migration-"));
    const client = createClient({ url: "file::memory:", intMode: "number" });
    try {
      for (const filename of (await readdir(migrationDirectory)).filter((name) =>
        /^000[12]_.*\.sql$/.test(name),
      )) {
        await copyFile(
          join(migrationDirectory, filename),
          join(legacyDirectory, filename),
        );
      }

      await runMigrations(client, legacyDirectory);
      await client.execute({
        sql: `
          INSERT INTO users
            (id, login_identifier, password_hash, role, active, created_at)
          VALUES ('legacy-admin', 'legacy@example.test',
                  'a-valid-test-password-hash-value', 'ADMIN', 1, 1000)
        `,
      });
      await client.execute({
        sql: "INSERT INTO categories (id, slug, name) VALUES ('legacy-cat', 'legacy-cat', 'Legacy category')",
      });
      await client.execute({
        sql: `
          INSERT INTO inventory_items
            (id, sku, name, unit, low_stock_milli)
          VALUES ('legacy-stock', 'LEGACY-STOCK', 'Legacy stock', 'unidad', 100)
        `,
      });
      await client.execute({
        sql: `
          INSERT INTO inventory_movements
            (inventory_item_id, actor_user_id, kind, delta_milli,
             adjustment_key, adjustment_hash, reason, created_at)
          VALUES ('legacy-stock', 'legacy-admin', 'OPENING', 1000,
                  'legacy-opening-balance', zeroblob(32),
                  'Legacy upgrade fixture', 1000)
        `,
      });
      await client.execute({
        sql: `
          INSERT INTO products
            (id, category_id, sku, slug, name, price_cents, sellable)
          VALUES ('legacy-product', 'legacy-cat', 'LEGACY-PRODUCT',
                  'legacy-product', 'Legacy product', 300, 0)
        `,
      });
      await client.execute({
        sql: `
          INSERT INTO recipe_components
            (product_id, component_no, inventory_item_id, quantity_milli)
          VALUES ('legacy-product', 1, 'legacy-stock', 250)
        `,
      });

      await expect(runMigrations(client)).resolves.toEqual([3, 4, 5]);

      const product = await client.execute(
        "SELECT price_cents, catalog_state, source_kind, commercial_status FROM products WHERE id = 'legacy-product'",
      );
      expect(product.rows[0]).toEqual({
        price_cents: 300,
        catalog_state: "DRAFT",
        source_kind: "SYNTHETIC",
        commercial_status: "DEMONSTRATION",
      });
      const recipe = await client.execute(
        "SELECT quantity_milli FROM recipe_components WHERE product_id = 'legacy-product'",
      );
      expect(Number(recipe.rows[0].quantity_milli)).toBe(250);

      const triggers = await client.execute(`
        SELECT COUNT(*) AS count FROM sqlite_schema
        WHERE type = 'trigger'
          AND name IN (
            'product_insert_draft', 'product_validate_recipe', 'payment_validate',
            'recipe_insert_draft', 'recipe_update_draft', 'recipe_delete_draft'
          )
      `);
      expect(Number(triggers.rows[0].count)).toBe(6);
      const foreignKeys = await client.execute("PRAGMA foreign_key_check");
      expect(foreignKeys.rows).toHaveLength(0);
    } finally {
      client.close();
      await rm(legacyDirectory, { recursive: true, force: true });
    }
  });
});
