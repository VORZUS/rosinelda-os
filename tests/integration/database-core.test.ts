import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client, type Transaction } from "@libsql/client";
import { describe, expect, it } from "vitest";

import { calculateSale } from "../../src/lib/money";
import { openDisposableDatabase } from "../../scripts/db/local-database.mjs";
import {
  configureAndVerifyPragmas,
  runMigrations,
} from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";

const qaTimestamp = Date.UTC(2026, 11, 11, 15, 0, 0);

type SaleSetupOptions = {
  saleId: string;
  checkoutKey?: string;
  cashierId?: string;
  quantity?: number;
  discountRateBps?: number;
};

type SaleSnapshot = Awaited<ReturnType<typeof insertSaleSnapshot>>;

async function withDatabase(
  test: (database: { client: Client; openPeer: () => Promise<Client> }) => Promise<void>,
  { fileBacked = false }: { fileBacked?: boolean } = {},
) {
  const directory = fileBacked
    ? await mkdtemp(join(tmpdir(), "rosinelda-db-core-"))
    : undefined;
  const databasePath = directory
    ? join(directory, "database.sqlite")
    : undefined;
  const client = databasePath
    ? openDisposableDatabase(databasePath)
    : createClient({ url: "file::memory:", intMode: "number" });
  const clients = [client];

  const openPeer = async () => {
    if (!databasePath) {
      throw new Error("Peer connections require a file-backed test database.");
    }
    const peer = openDisposableDatabase(databasePath);
    clients.push(peer);
    await configureAndVerifyPragmas(peer);
    return peer;
  };

  try {
    await runMigrations(client);
    await seedDemoData(client);
    await test({ client, openPeer });
  } finally {
    for (const activeClient of clients) activeClient.close();
  }
}

function isLockConflict(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /SQLITE_BUSY|SQLITE_LOCKED/.test(message);
}

async function runWriteTransaction<T>(
  client: Client,
  operation: (transaction: Transaction) => Promise<T>,
) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let transaction: Transaction | undefined;
    try {
      transaction = await client.transaction("write");
      const result = await operation(transaction);
      await transaction.commit();
      return result;
    } catch (error) {
      if (transaction) {
        try {
          await transaction.rollback();
        } catch (rollbackError) {
          if (!isLockConflict(error)) {
            throw new AggregateError(
              [error, rollbackError],
              "Database operation failed and rollback also failed.",
            );
          }
        }
      }
      if (!isLockConflict(error) || attempt === 19) throw error;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  throw new Error("Could not complete the local write transaction.");
}

async function queryRows(
  client: Client | Transaction,
  sql: string,
  args: (string | number | null | Uint8Array)[] = [],
) {
  const result = await client.execute({ sql, args });
  return result.rows;
}

async function scalar(
  client: Client | Transaction,
  sql: string,
  args: (string | number | null | Uint8Array)[] = [],
) {
  const rows = await queryRows(client, sql, args);
  return Number(Object.values(rows[0] ?? {})[0] ?? 0);
}

function hash(value: string) {
  return Buffer.from(value.padEnd(32, "x").slice(0, 32));
}

async function insertSaleSnapshot(
  transaction: Transaction,
  options: SaleSetupOptions,
) {
  const {
    saleId,
    checkoutKey = `checkout-key-${options.saleId}`,
    cashierId = "cajero-a",
    quantity = 1,
    discountRateBps = 0,
  } = options;
  const productRows = await queryRows(
    transaction,
    "SELECT id, sku, name, price_cents FROM products WHERE id = 'P-COPA'",
  );
  const product = productRows[0];
  const calculation = calculateSale({
    lines: [
      {
        unitPriceCents: Number(product.price_cents),
        quantity,
      },
    ],
    discountRateBps,
    taxRateBps: 1_500,
  });
  const line = calculation.lines[0];
  const invoiceId = `invoice-${saleId}`;

  await transaction.execute({
    sql: `
      INSERT INTO sales (
        id, cashier_user_id, checkout_key, checkout_hash, created_at,
        customer_kind, customer_name, customer_ref, currency_code,
        discount_bps, vat_bps, gross_cents, discount_cents,
        taxable_cents, vat_cents, total_cents
      ) VALUES (?, ?, ?, ?, ?, 'FINAL', 'Consumidor final', NULL, 'USD',
                ?, 1500, ?, ?, ?, ?, ?)
    `,
    args: [
      saleId,
      cashierId,
      checkoutKey,
      hash(`checkout:${checkoutKey}`),
      qaTimestamp,
      discountRateBps,
      calculation.subtotalCents,
      calculation.discountCents,
      calculation.taxableBaseCents,
      calculation.taxCents,
      calculation.totalCents,
    ],
  });

  await transaction.execute({
    sql: `
      INSERT INTO sale_lines (
        sale_id, line_no, product_id, sku_snapshot, name_snapshot,
        quantity, unit_price_cents, gross_cents, discount_cents,
        taxable_cents, vat_cents, total_cents
      ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      saleId,
      product.id,
      product.sku,
      product.name,
      quantity,
      line.unitPriceCents,
      line.subtotalCents,
      line.discountCents,
      line.taxableBaseCents,
      line.taxCents,
      line.totalCents,
    ],
  });

  const components = await queryRows(
    transaction,
    "SELECT inventory_item_id, quantity_milli FROM recipe_components WHERE product_id = ? ORDER BY inventory_item_id",
    [String(product.id)],
  );
  for (const component of components) {
    await transaction.execute({
      sql: `
        INSERT INTO sale_consumptions
          (sale_id, line_no, inventory_item_id, quantity_milli)
        VALUES (?, 1, ?, ?)
      `,
      args: [
        saleId,
        component.inventory_item_id,
        Number(component.quantity_milli) * quantity,
      ],
    });
  }

  return {
    saleId,
    invoiceId,
    calculation,
    cashierId,
    checkoutKey,
  };
}

async function insertPayment(
  transaction: Transaction,
  sale: SaleSnapshot,
  {
    attemptNo = 1,
    actorId = sale.cashierId,
    method = "CASH",
    status = "APPROVED",
    retryKey = null,
    declineCode = null,
  }: {
    attemptNo?: number;
    actorId?: string;
    method?: "CASH" | "CARD" | "TRANSFER";
    status?: "APPROVED" | "REJECTED";
    retryKey?: string | null;
    declineCode?: string | null;
  } = {},
) {
  const approved = status === "APPROVED";
  const retryHash = retryKey ? hash(`retry:${retryKey}`) : null;
  const received = sale.calculation.totalCents + 425;

  await transaction.execute({
    sql: `
      INSERT INTO payments (
        id, sale_id, actor_user_id, attempt_no, retry_key, retry_hash,
        method, status, amount_cents, cash_received_cents,
        cash_change_cents, transfer_ref, decline_code,
        approved_invoice_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    `,
    args: [
      `payment-${sale.saleId}-${attemptNo}`,
      sale.saleId,
      actorId,
      attemptNo,
      retryKey,
      retryHash,
      method,
      status,
      sale.calculation.totalCents,
      method === "CASH" && approved ? received : null,
      method === "CASH" && approved ? 425 : null,
      declineCode,
      approved ? sale.invoiceId : null,
      qaTimestamp + attemptNo,
    ],
  });
}

async function insertInvoice(
  transaction: Transaction,
  sale: SaleSnapshot,
  {
    invalidTimestamp = false,
    issuedAt = qaTimestamp + 1,
  }: { invalidTimestamp?: boolean; issuedAt?: number } = {},
) {
  const sequence = await queryRows(
    transaction,
    "SELECT last_number FROM invoice_sequences WHERE series = 'R' AND fiscal_year = 2026",
  );
  const sequenceNumber = Number(sequence[0].last_number) + 1;
  await transaction.execute({
    sql: `
      UPDATE invoice_sequences
      SET last_number = ?
      WHERE series = 'R' AND fiscal_year = 2026
    `,
    args: [sequenceNumber],
  });

  await transaction.execute({
    sql: `
      INSERT INTO invoices (
        id, sale_id, series, fiscal_year, sequence_number, issued_at,
        customer_kind, customer_name, customer_ref, currency_code,
        discount_bps, vat_bps, gross_cents, discount_cents,
        taxable_cents, vat_cents, total_cents
      ) VALUES (?, ?, 'R', 2026, ?, ?, 'FINAL', 'Consumidor final',
                NULL, 'USD', ?, 1500, ?, ?, ?, ?, ?)
    `,
    args: [
      sale.invoiceId,
      sale.saleId,
      sequenceNumber,
      issuedAt + (invalidTimestamp ? 60_000 : 0),
      sale.calculation.discountRateBps,
      sale.calculation.subtotalCents,
      sale.calculation.discountCents,
      sale.calculation.taxableBaseCents,
      sale.calculation.taxCents,
      sale.calculation.totalCents,
    ],
  });
  return sequenceNumber;
}

async function createApprovedSale(
  client: Client,
  options: SaleSetupOptions & {
    payment?: Parameters<typeof insertPayment>[2];
    invoiceOptions?: Parameters<typeof insertInvoice>[2];
  },
) {
  return runWriteTransaction(client, async (transaction) => {
    const sale = await insertSaleSnapshot(transaction, options);
    await insertPayment(transaction, sale, options.payment);
    const invoiceNumber = await insertInvoice(
      transaction,
      sale,
      options.invoiceOptions,
    );
    return { ...sale, invoiceNumber };
  });
}

async function createRejectedSale(client: Client, options: SaleSetupOptions) {
  return runWriteTransaction(client, async (transaction) => {
    const sale = await insertSaleSnapshot(transaction, options);
    await insertPayment(transaction, sale, {
      status: "REJECTED",
      method: "CARD",
      declineCode: "SIM_DECLINED",
    });
    return sale;
  });
}

async function approveRejectedSale(
  client: Client,
  {
    saleId,
    actorId,
    attemptNo,
    retryKey,
    method,
  }: {
    saleId: string;
    actorId: string;
    attemptNo: number;
    retryKey: string;
    method: "CASH" | "CARD" | "TRANSFER";
  },
) {
  return runWriteTransaction(client, async (transaction) => {
    const row = (await queryRows(
      transaction,
      "SELECT * FROM sales WHERE id = ?",
      [saleId],
    ))[0];
    if (!row) throw new Error(`Missing rejected sale ${saleId}.`);
    const storedLines = await queryRows(
      transaction,
      "SELECT unit_price_cents, quantity FROM sale_lines WHERE sale_id = ? ORDER BY line_no",
      [saleId],
    );
    const sale = {
      saleId,
      invoiceId: `invoice-${saleId}`,
      cashierId: String(row.cashier_user_id),
      checkoutKey: String(row.checkout_key),
      calculation: calculateSale({
        lines: storedLines.map((line) => ({
          unitPriceCents: Number(line.unit_price_cents),
          quantity: Number(line.quantity),
        })),
        discountRateBps: Number(row.discount_bps),
        taxRateBps: Number(row.vat_bps),
      }),
    };
    await insertPayment(transaction, sale, {
      attemptNo,
      actorId,
      retryKey,
      method,
    });
    const invoiceNumber = await insertInvoice(transaction, sale, {
      issuedAt: qaTimestamp + attemptNo,
    });
    return { ...sale, invoiceNumber };
  });
}

async function insertVoid(client: Client, invoiceId: string, voidKey: string) {
  try {
    await runWriteTransaction(client, async (transaction) => {
      await transaction.execute({
        sql: `
          INSERT INTO invoice_voids
            (invoice_id, actor_user_id, void_key, void_hash, reason, voided_at)
          VALUES (?, 'admin-qa', ?, ?, 'QA cancellation test', ?)
        `,
        args: [
          invoiceId,
          voidKey,
          hash(`void:${voidKey}`),
          qaTimestamp + 120_000,
        ],
      });
    });
    return "voided";
  } catch (error) {
    return `conflict: ${error instanceof Error ? error.message : String(error)}`;
  }
}

async function applyStockAdjustment(
  client: Client,
  itemId: string,
  deltaMilli: number,
  key: string,
) {
  await client.execute({
    sql: `
      INSERT INTO inventory_movements (
        inventory_item_id, actor_user_id, kind, delta_milli,
        adjustment_key, adjustment_hash, reason, created_at
      ) VALUES (?, 'admin-qa', 'ADJUSTMENT', ?, ?, ?, 'Synthetic QA adjustment', ?)
    `,
    args: [
      itemId,
      deltaMilli,
      key,
      hash(`adjustment:${key}`),
      qaTimestamp + 30_000,
    ],
  });
}

async function runTogether(operations: (() => Promise<unknown>)[]) {
  let ready = 0;
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  return Promise.all(
    operations.map(async (operation) => {
      ready += 1;
      if (ready === operations.length) release();
      await gate;
      try {
        return { ok: true as const, value: await operation() };
      } catch (error) {
        return { ok: false as const, error };
      }
    }),
  );
}

function createSerialWriteQueue() {
  let tail = Promise.resolve();
  return <T>(operation: () => Promise<T>) => {
    const queued = tail.then(operation);
    tail = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  };
}

async function captureSeedKeys(client: Client) {
  const queries = [
    "SELECT id, login_identifier, role, active FROM users ORDER BY id",
    "SELECT id, slug, name FROM categories ORDER BY id",
    "SELECT id, sku, name, unit, on_hand_milli, low_stock_milli FROM inventory_items ORDER BY id",
    "SELECT id, sku, name, category_id, price_cents, sellable FROM products ORDER BY id",
    "SELECT product_id, inventory_item_id, quantity_milli FROM recipe_components ORDER BY product_id, inventory_item_id",
  ];
  const snapshot = [];
  for (const sql of queries) {
    const rows = await queryRows(client, sql);
    snapshot.push(rows.map((row) => Object.values(row)));
  }
  return snapshot;
}

describe("libSQL database core", () => {
  it("enables foreign keys and recursive triggers and enforces relational and domain constraints", async () => {
    await withDatabase(async ({ client }) => {
      expect(Number((await queryRows(client, "PRAGMA foreign_keys"))[0].foreign_keys))
        .toBe(1);
      expect(Number((await queryRows(client, "PRAGMA recursive_triggers"))[0].recursive_triggers))
        .toBe(1);
      expect(await queryRows(client, "PRAGMA foreign_key_check")).toHaveLength(0);

      const requiredTriggers = [
        "movement_validate_source",
        "movement_apply_balance",
        "payment_approve_consume_inventory",
        "invoice_void_return_inventory",
        "admin_audit_require_active_admin",
        "product_public_media_validate",
        "media_prevent_retire_public_asset",
      ];
      const installed = new Set(
        (await queryRows(
          client,
          "SELECT name FROM sqlite_schema WHERE type = 'trigger'",
        )).map((row) => row.name),
      );
      for (const trigger of requiredTriggers) expect(installed.has(trigger)).toBe(true);

      await expect(
        client.execute({
          sql: `
            INSERT INTO products
              (id, category_id, sku, slug, name, price_cents, sellable, sort_order)
            VALUES ('bad-category-product', 'missing-category', 'BAD-1',
                    'bad-category-product', 'Invalid fixture', 100, 0, 1)
          `,
        }),
      ).rejects.toThrow();
      await expect(
        client.execute({
          sql: `
            INSERT INTO inventory_items
              (id, sku, name, unit, on_hand_milli, low_stock_milli)
            VALUES ('bad-opening', 'BAD-OPENING', 'Invalid opening', 'porcion', 1000, 0)
          `,
        }),
      ).rejects.toThrow("opening_balance_requires_movement");

      await expect(
        client.execute({
          sql: "DELETE FROM store_settings WHERE id = 1",
        }),
      ).rejects.toThrow("store_settings_cannot_be_deleted");
    });
  });

  it("CAT-06: reproduces synthetic users, catalog, ingredients, and recipes on clean instances", async () => {
    await withDatabase(async ({ client }) => {
      expect(await seedDemoData(client)).toMatchObject({
        seeded: false,
        productCount: 6,
      });
      expect((await queryRows(client, "SELECT id FROM products ORDER BY id")).map((row) => row.id))
        .toEqual(["P-BEB", "P-CONO", "P-COPA", "P-INACTIVO", "P-SAB", "P-TOP"]);

      const firstSnapshot = await captureSeedKeys(client);
      await withDatabase(async ({ client: secondClient }) => {
        expect(await captureSeedKeys(secondClient)).toEqual(firstSnapshot);
      });
    });
  });

  it("INV-01: ledger receipts update on-hand stock without changing the minimum", async () => {
    await withDatabase(async ({ client }) => {
      await applyStockAdjustment(client, "I-BASE", 2_000, "qa-receipt-base-0001");
      const item = (await queryRows(
        client,
        "SELECT on_hand_milli, low_stock_milli FROM inventory_items WHERE id = 'I-BASE'",
      ))[0];
      expect(item).toMatchObject({ on_hand_milli: 7_000, low_stock_milli: 4_000 });
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM inventory_movements WHERE inventory_item_id = 'I-BASE' AND kind = 'ADJUSTMENT' AND delta_milli = 2000",
        ),
      ).toBe(1);
    });
  });

  it("INV-02: approved sales consume each frozen recipe component exactly once", async () => {
    await withDatabase(async ({ client }) => {
      const sale = await createApprovedSale(client, {
        saleId: "sale-qa-f-venta",
        quantity: 2,
        discountRateBps: 1_667,
      });

      expect(sale.calculation).toMatchObject({
        subtotalCents: 600,
        discountCents: 100,
        taxableBaseCents: 500,
        taxCents: 75,
        totalCents: 575,
      });
      expect(sale.invoiceNumber).toBe(1001);
      expect(
        (await queryRows(
          client,
          "SELECT id, on_hand_milli FROM inventory_items ORDER BY id",
        )).map((row) => [row.id, row.on_hand_milli]),
      ).toEqual([
        ["I-BASE", 3_000],
        ["I-TOP", 8_000],
      ]);
      expect(
        (await queryRows(
          client,
          "SELECT inventory_item_id, delta_milli FROM inventory_movements WHERE sale_id = ? AND kind = 'SALE' ORDER BY inventory_item_id",
          [sale.saleId],
        )).map((row) => [row.inventory_item_id, row.delta_milli]),
      ).toEqual([
        ["I-BASE", -2_000],
        ["I-TOP", -2_000],
      ]);
    });
  });

  it("INV-03: insufficient stock aborts the approved payment and all generated movements", async () => {
    await withDatabase(async ({ client }) => {
      await applyStockAdjustment(client, "I-BASE", -4_000, "qa-reduce-base-0001");

      await expect(
        createApprovedSale(client, {
          saleId: "sale-qa-insufficient",
          quantity: 2,
        }),
      ).rejects.toThrow("insufficient_stock_inactive_item_or_balance_limit");

      expect(
        (await queryRows(
          client,
          "SELECT id, on_hand_milli FROM inventory_items ORDER BY id",
        )).map((row) => [row.id, row.on_hand_milli]),
      ).toEqual([
        ["I-BASE", 1_000],
        ["I-TOP", 10_000],
      ]);
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(0);
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'",
        ),
      ).toBe(0);
    });
  });

  it("rejects inactive session owners, non-admin audit writers, and recipe changes while sellable", async () => {
    await withDatabase(async ({ client }) => {
      await client.execute("UPDATE users SET active = 0 WHERE id = 'cajero-b'");
      await expect(
        client.execute({
          sql: `
            INSERT INTO sessions
              (id, token_hash, user_id, created_at, expires_at)
            VALUES ('inactive-session', ?, 'cajero-b', ?, ?)
          `,
          args: [hash("inactive-session"), qaTimestamp, qaTimestamp + 60_000],
        }),
      ).rejects.toThrow("session_requires_active_user");
      await client.execute("UPDATE users SET active = 1 WHERE id = 'cajero-b'");

      await expect(
        client.execute({
          sql: `
            INSERT INTO admin_audit
              (id, actor_user_id, action, entity_type, entity_id, created_at)
            VALUES ('cashier-audit', 'cajero-a', 'PRODUCT_CHANGE',
                    'product', 'P-COPA', ?)
          `,
          args: [qaTimestamp],
        }),
      ).rejects.toThrow("audit_requires_active_admin");

      await expect(
        client.execute({
          sql: `
            UPDATE recipe_components SET quantity_milli = 2000
            WHERE product_id = 'P-COPA' AND inventory_item_id = 'I-BASE'
          `,
        }),
      ).rejects.toThrow("recipe_edit_requires_draft");
    });
  });

  it("blocks unapproved media from live catalog, pages, and promotions", async () => {
    await withDatabase(async ({ client }) => {
      await client.execute({
        sql: `
          INSERT INTO media_assets
            (id, blob_pathname, content_type, size_bytes, state, created_by, created_at)
          VALUES ('staged-product-image', 'rosinelda/qa/staged-product.webp',
                  'image/webp', 128, 'STAGED', 'admin-qa', ?)
        `,
        args: [qaTimestamp],
      });

      await expect(
        client.execute({
          sql: "UPDATE products SET image_asset_id = 'staged-product-image' WHERE id = 'P-COPA'",
        }),
      ).rejects.toThrow("sellable_product_requires_published_media");

      await client.execute({
        sql: `
          INSERT INTO site_pages
            (id, slug, title, state, updated_by, updated_at)
          VALUES ('qa-page', 'qa-page', 'QA page', 'DRAFT', 'admin-qa', ?)
        `,
        args: [qaTimestamp],
      });
      await client.execute({
        sql: `
          INSERT INTO site_page_blocks
            (id, page_id, block_key, block_type, asset_id, content_json)
          VALUES ('qa-page-image', 'qa-page', 'hero', 'IMAGE',
                  'staged-product-image', '{}')
        `,
      });
      await expect(
        client.execute({
          sql: "UPDATE site_pages SET state = 'PUBLISHED', published_at = ? WHERE id = 'qa-page'",
          args: [qaTimestamp + 1],
        }),
      ).rejects.toThrow("published_page_requires_published_media");

      await expect(
        client.execute({
          sql: `
            INSERT INTO promotions
              (id, slug, title, hero_asset_id, state, starts_at, ends_at,
               updated_by, updated_at)
            VALUES ('qa-promo', 'qa-promo', 'QA promo', 'staged-product-image',
                    'PUBLISHED', ?, ?, 'admin-qa', ?)
          `,
          args: [qaTimestamp, qaTimestamp + 60_000, qaTimestamp],
        }),
      ).rejects.toThrow("published_promotion_requires_published_media");

      await client.execute({
        sql: `
          UPDATE media_assets
          SET state = 'PUBLISHED', published_by = 'admin-qa', published_at = ?
          WHERE id = 'staged-product-image'
        `,
        args: [qaTimestamp + 1],
      });
      await client.execute({
        sql: "UPDATE products SET image_asset_id = 'staged-product-image' WHERE id = 'P-COPA'",
      });
      await expect(
        client.execute({
          sql: `
            UPDATE media_assets
            SET state = 'RETIRED', published_by = NULL, published_at = NULL
            WHERE id = 'staged-product-image'
          `,
        }),
      ).rejects.toThrow("published_media_is_in_use");
    });
  });

  it("CON-05: rolling back after stock posting leaves no sale, invoice, payment, or stock change", async () => {
    await withDatabase(async ({ client }) => {
      const transaction = await client.transaction("write");
      try {
        const sale = await insertSaleSnapshot(transaction, {
          saleId: "sale-qa-rollback",
          quantity: 2,
          discountRateBps: 1_667,
        });
        await insertPayment(transaction, sale);
        await expect(
          insertInvoice(transaction, sale, { invalidTimestamp: true }),
        ).rejects.toThrow("invoice_snapshot_does_not_match");
        await transaction.rollback();
      } catch (error) {
        try {
          await transaction.rollback();
        } catch {
          throw error;
        }
        throw error;
      }

      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(0);
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'",
        ),
      ).toBe(0);
      expect(
        (await queryRows(
          client,
          "SELECT id, on_hand_milli FROM inventory_items ORDER BY id",
        )).map((row) => [row.id, row.on_hand_milli]),
      ).toEqual([
        ["I-BASE", 5_000],
        ["I-TOP", 10_000],
      ]);
      expect(
        await scalar(
          client,
          "SELECT last_number FROM invoice_sequences WHERE series = 'R' AND fiscal_year = 2026",
        ),
      ).toBe(1000);
    });
  });

  it("keeps sales, payments, invoices, voids, audit, and movements immutable", async () => {
    await withDatabase(async ({ client }) => {
      const sale = await createApprovedSale(client, {
        saleId: "sale-qa-immutable",
      });
      await insertVoid(client, sale.invoiceId, "qa-void-immutable-001");
      await client.execute({
        sql: `
          INSERT INTO admin_audit
            (id, actor_user_id, action, entity_type, entity_id, created_at)
          VALUES ('admin-audit-test', 'admin-qa', 'PRODUCT_CHANGE',
                  'product', 'P-COPA', ?)
        `,
        args: [qaTimestamp + 180_000],
      });

      const immutableOperations = [
        client.execute({
          sql: "UPDATE sales SET customer_name = 'Changed' WHERE id = ?",
          args: [sale.saleId],
        }),
        client.execute({
          sql: "DELETE FROM sale_lines WHERE sale_id = ?",
          args: [sale.saleId],
        }),
        client.execute({
          sql: "DELETE FROM sale_consumptions WHERE sale_id = ?",
          args: [sale.saleId],
        }),
        client.execute({
          sql: "UPDATE payments SET amount_cents = amount_cents + 1 WHERE sale_id = ?",
          args: [sale.saleId],
        }),
        client.execute({
          sql: "DELETE FROM invoices WHERE id = ?",
          args: [sale.invoiceId],
        }),
        client.execute({
          sql: "UPDATE invoice_voids SET reason = 'changed' WHERE invoice_id = ?",
          args: [sale.invoiceId],
        }),
        client.execute({
          sql: "DELETE FROM inventory_movements WHERE sale_id = ?",
          args: [sale.saleId],
        }),
        client.execute({
          sql: "UPDATE admin_audit SET detail_json = '{}' WHERE id = 'admin-audit-test'",
        }),
        client.execute({
          sql: "DELETE FROM admin_audit WHERE id = 'admin-audit-test'",
        }),
      ];

      for (const operation of immutableOperations) {
        await expect(operation).rejects.toThrow();
      }
      expect(await scalar(client, "SELECT COUNT(*) FROM invoice_voids")).toBe(1);
    });
  });

  it("CON-01: two concurrent submissions with one checkout key create one sale and one stock posting", async () => {
    await withDatabase(async ({ client, openPeer }) => {
      const peer = await openPeer();
      const results = await runTogether([
        () =>
          createApprovedSale(client, {
            saleId: "sale-qa-duplicate-a",
            checkoutKey: "same-checkout-key-0001",
          }),
        () =>
          createApprovedSale(peer, {
            saleId: "sale-qa-duplicate-b",
            checkoutKey: "same-checkout-key-0001",
          }),
      ]);

      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok)).toHaveLength(1);
      expect(String(results.find((result) => !result.ok)?.error))
        .toContain("UNIQUE constraint failed: sales.cashier_user_id, sales.checkout_key");
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'",
        ),
      ).toBe(2);
      expect(
        (await queryRows(
          client,
          "SELECT id, on_hand_milli FROM inventory_items ORDER BY id",
        )).map((row) => [row.id, row.on_hand_milli]),
      ).toEqual([
        ["I-BASE", 4_000],
        ["I-TOP", 9_000],
      ]);
    }, { fileBacked: true });
  }, 20_000);

  it("CON-02: concurrent cashiers cannot consume the last base portion twice", async () => {
    await withDatabase(async ({ client, openPeer }) => {
      await applyStockAdjustment(client, "I-BASE", -4_000, "qa-last-base-0001");
      const peer = await openPeer();
      const results = await runTogether([
        () =>
          createApprovedSale(client, {
            saleId: "sale-qa-last-a",
            cashierId: "cajero-a",
          }),
        () =>
          createApprovedSale(peer, {
            saleId: "sale-qa-last-b",
            cashierId: "cajero-b",
          }),
      ]);

      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(results.filter((result) => !result.ok)).toHaveLength(1);
      expect(String(results.find((result) => !result.ok)?.error))
        .toContain("insufficient_stock_inactive_item_or_balance_limit");
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(
        (await queryRows(
          client,
          "SELECT id, on_hand_milli FROM inventory_items ORDER BY id",
        )).map((row) => [row.id, row.on_hand_milli]),
      ).toEqual([
        ["I-BASE", 0],
        ["I-TOP", 9_000],
      ]);
      expect(await client.execute("PRAGMA foreign_key_check")).toHaveProperty(
        "rows",
      );
    }, { fileBacked: true });
  }, 20_000);

  it("CON-03: parallel checkout requests receive distinct sequential invoice numbers", async () => {
    await withDatabase(async ({ client }) => {
      const serializeWrite = createSerialWriteQueue();
      const results = await runTogether([
        () =>
          serializeWrite(() =>
            createApprovedSale(client, {
              saleId: "sale-qa-sequence-a",
              cashierId: "cajero-a",
            }),
          ),
        () =>
          serializeWrite(() =>
            createApprovedSale(client, {
              saleId: "sale-qa-sequence-b",
              cashierId: "cajero-b",
            }),
          ),
      ]);
      const numbers = results
        .flatMap((result) => {
          if (!result.ok || typeof result.value !== "object" || result.value === null) {
            return [];
          }
          if (
            !("invoiceNumber" in result.value) ||
            typeof result.value.invoiceNumber !== "number"
          ) {
            return [];
          }
          return [result.value.invoiceNumber];
        })
        .sort((left, right) => left - right);

      expect(results.filter((result) => !result.ok).map((result) => String(result.error)))
        .toEqual([]);
      expect(numbers).toEqual([1001, 1002]);
      expect(await scalar(client, "SELECT COUNT(DISTINCT sequence_number) FROM invoices"))
        .toBe(2);
    });
  });

  it("CON-04: concurrent duplicate voids restore each ingredient exactly once", async () => {
    await withDatabase(async ({ client, openPeer }) => {
      const sale = await createApprovedSale(client, {
        saleId: "sale-qa-void-race",
        quantity: 2,
      });
      const peer = await openPeer();
      const results = await runTogether([
        () => insertVoid(client, sale.invoiceId, "same-void-key-000001"),
        () => insertVoid(peer, sale.invoiceId, "same-void-key-000001"),
      ]);

      expect(results.filter((result) => result.ok && result.value === "voided"))
        .toHaveLength(1);
      expect(
        results.filter(
          (result) =>
            result.ok &&
            typeof result.value === "string" &&
            result.value.startsWith("conflict:"),
        ),
      ).toHaveLength(1);
      expect(
        String(
          results.find(
            (result) =>
              result.ok &&
              typeof result.value === "string" &&
              result.value.startsWith("conflict:"),
          )?.value,
        ),
      ).toContain(
        "UNIQUE constraint failed: invoice_voids.actor_user_id, invoice_voids.void_key",
      );
      expect(
        await insertVoid(
          client,
          sale.invoiceId,
          "different-void-key-0001",
        ),
      ).toContain("UNIQUE constraint failed: invoice_voids.invoice_id");
      expect(await scalar(client, "SELECT COUNT(*) FROM invoice_voids")).toBe(1);
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM inventory_movements WHERE sale_id = ? AND kind = 'VOID_RETURN'",
          [sale.saleId],
        ),
      ).toBe(2);
      expect(
        (await queryRows(
          client,
          "SELECT id, on_hand_milli FROM inventory_items ORDER BY id",
        )).map((row) => [row.id, row.on_hand_milli]),
      ).toEqual([
        ["I-BASE", 5_000],
        ["I-TOP", 10_000],
      ]);
    }, { fileBacked: true });
  }, 20_000);

  it("CON-07: concurrent retries by different cashiers cannot double-approve a sale", async () => {
    await withDatabase(async ({ client, openPeer }) => {
      const sale = await createRejectedSale(client, {
        saleId: "sale-qa-payment-race",
      });
      const peer = await openPeer();
      const results = await runTogether([
        () =>
          approveRejectedSale(client, {
            saleId: sale.saleId,
            actorId: "cajero-a",
            attemptNo: 2,
            retryKey: "retry-payment-cash-0001",
            method: "CASH",
          }),
        () =>
          approveRejectedSale(peer, {
            saleId: sale.saleId,
            actorId: "cajero-b",
            attemptNo: 2,
            retryKey: "retry-payment-card-0001",
            method: "CARD",
          }),
      ]);

      expect(results.filter((result) => !result.ok).map((result) => String(result.error)))
        .toHaveLength(1);
      expect(String(results.find((result) => !result.ok)?.error))
        .toContain("payment_attempt_out_of_order");
      expect(results.filter((result) => result.ok)).toHaveLength(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments WHERE status = 'APPROVED'"))
        .toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'",
        ),
      ).toBe(2);
    }, { fileBacked: true });
  }, 20_000);
});
