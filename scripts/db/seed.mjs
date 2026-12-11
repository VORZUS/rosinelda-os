import { createHash } from "node:crypto";
import { hashPasswordSync } from "../../src/server/auth/password-hash.mjs";

const seedTimestamp = Date.UTC(2026, 11, 11, 15, 0, 0);
const demoPasswordHash = hashPasswordSync("RosineldaDemoOnly-2026!");

const users = [
  {
    id: "admin-qa",
    login: "admin@example.test",
    role: "ADMIN",
  },
  {
    id: "cajero-a",
    login: "cajero-a@example.test",
    role: "CASHIER",
  },
  {
    id: "cajero-b",
    login: "cajero-b@example.test",
    role: "CASHIER",
  },
];

const categories = [
  { id: "qa-copas", slug: "qa-copas", name: "Copas QA", order: 1 },
  { id: "qa-conos", slug: "qa-conos", name: "Conos QA", order: 2 },
  { id: "qa-toppings", slug: "qa-toppings", name: "Toppings QA", order: 3 },
  { id: "qa-bebidas", slug: "qa-bebidas", name: "Bebidas QA", order: 4 },
  { id: "qa-sabores", slug: "qa-sabores", name: "Sabores QA", order: 5 },
];

const inventoryItems = [
  {
    id: "I-BASE",
    sku: "QA-I-BASE",
    name: "Insumo base QA",
    unit: "porcion",
    openingMilli: 5_000,
    minimumMilli: 4_000,
  },
  {
    id: "I-TOP",
    sku: "QA-I-TOP",
    name: "Topping QA",
    unit: "porcion",
    openingMilli: 10_000,
    minimumMilli: 2_000,
  },
];

const products = [
  {
    id: "P-COPA",
    sku: "QA-P-COPA",
    name: "Copa QA Azul",
    categoryId: "qa-copas",
    priceCents: 300,
    sortOrder: 1,
    sellable: true,
    recipe: [
      { inventoryItemId: "I-BASE", quantityMilli: 1_000 },
      { inventoryItemId: "I-TOP", quantityMilli: 1_000 },
    ],
  },
  {
    id: "P-CONO",
    sku: "QA-P-CONO",
    name: "Cono QA",
    categoryId: "qa-conos",
    priceCents: 150,
    sortOrder: 2,
    sellable: true,
    recipe: [{ inventoryItemId: "I-TOP", quantityMilli: 1_000 }],
  },
  {
    id: "P-TOP",
    sku: "QA-P-TOP",
    name: "Topping QA",
    categoryId: "qa-toppings",
    priceCents: 50,
    sortOrder: 3,
    sellable: true,
    recipe: [{ inventoryItemId: "I-TOP", quantityMilli: 1_000 }],
  },
  {
    id: "P-BEB",
    sku: "QA-P-BEB",
    name: "Bebida QA",
    categoryId: "qa-bebidas",
    priceCents: 200,
    sortOrder: 4,
    sellable: true,
    recipe: [{ inventoryItemId: "I-TOP", quantityMilli: 1_000 }],
  },
  {
    id: "P-SAB",
    sku: "QA-P-SAB",
    name: "Sabor QA",
    categoryId: "qa-sabores",
    priceCents: 120,
    sortOrder: 5,
    sellable: true,
    recipe: [{ inventoryItemId: "I-TOP", quantityMilli: 1_000 }],
  },
  {
    id: "P-INACTIVO",
    sku: "QA-P-INACTIVO",
    name: "Artículo QA archivado",
    categoryId: "qa-copas",
    priceCents: 155,
    sortOrder: 6,
    sellable: false,
    recipe: [{ inventoryItemId: "I-TOP", quantityMilli: 1_000 }],
  },
];

function hashSeedKey(value) {
  return createHash("sha256").update(value).digest();
}

async function selectedRows(transaction, sql) {
  const result = await transaction.execute(sql);
  return result.rows;
}

function canonicalRows(rows) {
  return rows
    .map((row) => [...row])
    .sort((left, right) =>
      JSON.stringify(left).localeCompare(JSON.stringify(right)),
    );
}

async function verifyExistingSeed(transaction) {
  const expectedRows = [
    {
      sql: "SELECT id, login_identifier, role, active FROM users WHERE id IN ('admin-qa', 'cajero-a', 'cajero-b') ORDER BY id",
      expected: users.map(({ id, login, role }) => [id, login, role, 1]),
    },
    {
      sql: "SELECT id, slug, name FROM categories WHERE id IN ('qa-copas', 'qa-conos', 'qa-toppings', 'qa-bebidas', 'qa-sabores') ORDER BY id",
      expected: categories.map(({ id, slug, name }) => [id, slug, name]),
    },
    {
      sql: "SELECT id, sku, name, unit, low_stock_milli FROM inventory_items WHERE id IN ('I-BASE', 'I-TOP') ORDER BY id",
      expected: inventoryItems.map(({ id, sku, name, unit, minimumMilli }) => [
        id,
        sku,
        name,
        unit,
        minimumMilli,
      ]),
    },
    {
      sql: "SELECT id, sku, name, category_id, price_cents FROM products WHERE id IN ('P-COPA', 'P-CONO', 'P-TOP', 'P-BEB', 'P-SAB', 'P-INACTIVO') ORDER BY id",
      expected: products.map(({ id, sku, name, categoryId, priceCents }) => [
        id,
        sku,
        name,
        categoryId,
        priceCents,
      ]),
    },
    {
      sql: "SELECT product_id, inventory_item_id, quantity_milli FROM recipe_components WHERE product_id IN ('P-COPA', 'P-CONO', 'P-TOP', 'P-BEB', 'P-SAB', 'P-INACTIVO') ORDER BY product_id, inventory_item_id",
      expected: products
        .flatMap((product) =>
          product.recipe.map((component) => [
            product.id,
            component.inventoryItemId,
            component.quantityMilli,
          ]),
        )
        .sort((left, right) =>
          `${left[0]}:${left[1]}`.localeCompare(`${right[0]}:${right[1]}`),
        ),
    },
    {
      sql: "SELECT inventory_item_id, kind, delta_milli, adjustment_key FROM inventory_movements WHERE adjustment_key IN ('demo-seed-opening-I-BASE', 'demo-seed-opening-I-TOP') ORDER BY inventory_item_id",
      expected: inventoryItems.map((item) => [
        item.id,
        "OPENING",
        item.openingMilli,
        `demo-seed-opening-${item.id}`,
      ]),
    },
  ];

  for (const { sql, expected } of expectedRows) {
    const actual = (await selectedRows(transaction, sql)).map((row) =>
      Object.values(row),
    );
    if (
      JSON.stringify(canonicalRows(actual)) !==
      JSON.stringify(canonicalRows(expected))
    ) {
      return false;
    }
  }
  return true;
}

async function databaseIsEmpty(transaction) {
  const tables = [
    "users",
    "categories",
    "inventory_items",
    "products",
    "recipe_components",
    "inventory_movements",
    "sales",
    "payments",
    "invoices",
    "invoice_sequences",
  ];

  for (const table of tables) {
    const result = await transaction.execute(
      `SELECT COUNT(*) AS count FROM ${table}`,
    );
    if (Number(result.rows[0].count) !== 0) return false;
  }
  return true;
}

export async function seedDemoData(client) {
  const transaction = await client.transaction("write");
  try {
    const migration = await transaction.execute(
      "SELECT MAX(version) AS version FROM schema_migrations",
    );
    if (Number(migration.rows[0].version ?? 0) < 1) {
      throw new Error("Run local database migrations before applying the seed.");
    }

    if (!(await databaseIsEmpty(transaction))) {
      if (await verifyExistingSeed(transaction)) {
        await transaction.commit();
        return { seeded: false, productCount: products.length };
      }
      throw new Error("Refusing to seed a partially populated database.");
    }

    for (const user of users) {
      await transaction.execute({
        sql: `
          INSERT INTO users (id, login_identifier, password_hash, role, active, created_at)
          VALUES (?, ?, ?, ?, 1, ?)
        `,
        args: [
          user.id,
          user.login,
          demoPasswordHash,
          user.role,
          seedTimestamp,
        ],
      });
    }

    for (const category of categories) {
      await transaction.execute({
        sql: `
          INSERT INTO categories (id, slug, name, sort_order)
          VALUES (?, ?, ?, ?)
        `,
        args: [category.id, category.slug, category.name, category.order],
      });
    }

    for (const item of inventoryItems) {
      await transaction.execute({
        sql: `
          INSERT INTO inventory_items
            (id, sku, name, unit, active, on_hand_milli, low_stock_milli)
          VALUES (?, ?, ?, ?, 1, 0, ?)
        `,
        args: [item.id, item.sku, item.name, item.unit, item.minimumMilli],
      });
    }

    for (const item of inventoryItems) {
      await transaction.execute({
        sql: `
          INSERT INTO inventory_movements
            (inventory_item_id, actor_user_id, kind, delta_milli,
             adjustment_key, adjustment_hash, reason, created_at)
          VALUES (?, 'admin-qa', 'OPENING', ?, ?, ?, ?, ?)
        `,
        args: [
          item.id,
          item.openingMilli,
          `demo-seed-opening-${item.id}`,
          hashSeedKey(`demo-seed-opening:${item.id}:${item.openingMilli}`),
          "Synthetic QA opening balance",
          seedTimestamp,
        ],
      });
    }

    for (const product of products) {
      await transaction.execute({
        sql: `
          INSERT INTO products
            (id, category_id, sku, slug, name, description, price_cents,
             sellable, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
        `,
        args: [
          product.id,
          product.categoryId,
          product.sku,
          product.id.toLowerCase(),
          product.name,
          "Synthetic QA fixture; not a real menu item.",
          product.priceCents,
          product.sortOrder,
        ],
      });

      for (const [index, component] of product.recipe.entries()) {
        await transaction.execute({
          sql: `
            INSERT INTO recipe_components
              (product_id, component_no, inventory_item_id, quantity_milli)
            VALUES (?, ?, ?, ?)
          `,
          args: [
            product.id,
            index + 1,
            component.inventoryItemId,
            component.quantityMilli,
          ],
        });
      }

      if (product.sellable) {
        await transaction.execute({
          sql: `
            UPDATE products
            SET catalog_state = 'ACTIVE', sellable = 1
            WHERE id = ?
          `,
          args: [product.id],
        });
      }
    }

    await transaction.execute({
      sql: `
        INSERT INTO invoice_sequences (series, fiscal_year, last_number)
        VALUES ('R', 2026, 1000)
      `,
    });

    await transaction.commit();
    return { seeded: true, productCount: products.length };
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "Demo seed failed and rollback also failed.",
      );
    }
    throw error;
  }
}
