import { createClient } from "@libsql/client";
import { expect, it } from "vitest";
import { openDisposableDatabase } from "../../scripts/db/local-database.mjs";
import { runMigrations } from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";
import { adjustInventory } from "../../src/server/catalog/management";
import { getDashboardSummary } from "../../src/server/dashboard/summary";
import { checkout } from "../../src/server/transactions/engine";

it("prepares the disposable F-PERF data volume with 50 products and 100 reconciled sales", async () => {
  const target = process.env.ROSI_QA_PERF_DB;
  const client = target ? openDisposableDatabase(target) : createClient({ url: "file::memory:" });
  const started = Date.UTC(2026, 11, 12, 15);
  const cashier = { userId: "cajero-a", loginIdentifier: "cajero-a@example.test",
    role: "CASHIER" as const, sessionId: "perf-cashier", expiresAt: started + 60_000 };
  const admin = { userId: "admin-qa", loginIdentifier: "admin@example.test",
    role: "ADMIN" as const, sessionId: "perf-admin", expiresAt: started + 60_000 };
  try {
    expect((await client.execute("SELECT name FROM sqlite_schema WHERE type = 'table'")).rows).toEqual([]);
    await runMigrations(client);
    await seedDemoData(client);
    for (const [index, actor] of [admin, cashier].entries()) {
      await client.execute("INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
        [actor.sessionId, new Uint8Array(32).fill(index + 1), actor.userId, started, actor.expiresAt]);
    }
    await adjustInventory(client, admin, "I-BASE", {
      deltaQuantity: 200, idempotencyKey: "perf-fixture-stock-0001", reason: "F-PERF ficticio",
    }, started);
    await client.execute("UPDATE products SET catalog_state = 'INACTIVE', sellable = 0 WHERE source_kind = 'SYNTHETIC'");
    let expectedRevenue = 0;
    for (let index = 1; index <= 50; index += 1) {
      const id = `QA-PERF-P${String(index).padStart(4, "0")}`;
      const price = 100 + index % 250;
      await client.execute({
        sql: `INSERT INTO products (id, category_id, sku, slug, name, description, price_cents,
                sellable, catalog_state, source_kind, commercial_status, source_ids_json, source_metadata_json)
              VALUES (?, 'qa-copas', ?, ?, ?, 'F-PERF ficticio', ?, 0, 'DRAFT', 'SYNTHETIC', 'DEMONSTRATION', '[]', '{}')`,
        args: [id, id, id.toLowerCase(), `Artículo F-PERF ${index}`, price],
      });
      await client.execute("INSERT INTO recipe_components (product_id, component_no, inventory_item_id, quantity_milli) VALUES (?, 1, 'I-BASE', 1000)", [id]);
      await client.execute("UPDATE products SET catalog_state = 'ACTIVE', sellable = 1 WHERE id = ?", [id]);
      for (let sale = 1; sale <= 2; sale += 1) {
        const result = await checkout(client, cashier, {
          items: [{ productId: id, quantity: 1, expectedUnitPriceCents: price }],
          discountBps: 0, expectedVatBps: 1500, customer: { kind: "FINAL" },
          payment: { method: "CASH", cashReceivedCents: 1000 },
        }, `perf-fixture-${id}-${sale}`, started + index * 100 + sale);
        expect(result.payment.status).toBe("APPROVED");
        expectedRevenue += price + Math.floor((price * 1500 + 5000) / 10_000);
      }
    }
    const summary = await getDashboardSummary(client, { from: started, to: started + 60_000 });
    expect(summary).toMatchObject({ salesCount: 100, invoiceCount: 100, revenueCents: expectedRevenue });
    expect((await client.execute("SELECT count(*) AS total FROM products WHERE sellable = 1")).rows[0]?.total).toBe(50);
    expect((await client.execute("PRAGMA foreign_key_check")).rows).toEqual([]);
  } finally {
    client.close();
  }
}, 20_000);
