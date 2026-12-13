import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";

import type { AuthenticatedUser } from "../../src/server/auth/service";
import {
  checkout,
  getInvoice,
  listInvoices,
  retryPayment,
  TransactionError,
  updateVatRate,
  voidInvoice,
  type CheckoutInput,
  type PaymentInput,
} from "../../src/server/transactions/engine";
import { updateProduct } from "../../src/server/catalog/management";
import { DatabaseCatalogRepository } from "../../src/server/catalog/repository";
import {
  configureAndVerifyPragmas,
  runMigrations,
} from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";
import { openDisposableDatabase } from "../../scripts/db/local-database.mjs";
import { createExpressOrder, findExpressOrder, publicOrder } from "../../src/server/express/service";

const now = Date.UTC(2026, 11, 12, 12, 0, 0);
const cashier: AuthenticatedUser = {
  userId: "cajero-a",
  loginIdentifier: "cajero-a@example.test",
  role: "CASHIER",
  sessionId: "session-cashier",
  expiresAt: Date.UTC(2027, 0, 1),
};
const admin: AuthenticatedUser = {
  userId: "admin-qa",
  loginIdentifier: "admin@example.test",
  role: "ADMIN",
  sessionId: "session-admin",
  expiresAt: Date.UTC(2027, 0, 1),
};
const cashierB: AuthenticatedUser = {
  userId: "cajero-b",
  loginIdentifier: "cajero-b@example.test",
  role: "CASHIER",
  sessionId: "session-cashier-b",
  expiresAt: Date.UTC(2027, 0, 1),
};
const qaCart: CheckoutInput = {
  items: [{ productId: "P-COPA", quantity: 2, expectedUnitPriceCents: 300 }],
  discountBps: 1667,
  customer: { kind: "FINAL" },
  payment: { method: "CARD", simulationToken: "sim_rejected" },
};

it("links an Express rejection to one sale, pays once on retry and cancels on invoice void", async () => {
  await withDatabase(async client => {
    const items = [{ productId: "P-COPA", quantity: 2 }];
    const key = "16e6f7c3-ed65-487e-9b5c-81762d772ff0";
    await expect(createExpressOrder(client, items, key, now)).rejects.toMatchObject({ code: "EXPRESS_DISABLED" });
    await client.execute("UPDATE express_settings SET enabled=1 WHERE id=1");
    await client.execute("UPDATE products SET source_kind='MANUAL' WHERE id='P-COPA'");
    const order = await createExpressOrder(client, items, key, now);
    expect(order.code).toMatch(/^[A-F0-9]{24}$/);
    expect(await createExpressOrder(client, items, key, now)).toMatchObject({ code: order.code });
    const input = { ...qaCart, expressCode: order.code };
    const rejected = await checkout(client, cashier, input, "express-first-checkout-001", now + 1);
    expect(rejected.payment.status).toBe("REJECTED");
    expect(publicOrder((await findExpressOrder(client, order.code))!, now + 1)).toMatchObject({ status: "PENDING", turn: null });
    await expect(checkout(client, cashierB, input, "express-other-cashier-001", now + 2))
      .rejects.toMatchObject({ code: "EXPRESS_UNAVAILABLE" });
    const paid = await retryPayment(client, cashier, rejected.saleId, { method: "CASH", cashReceivedCents: 1000 }, "express-retry-cash-001", now + 3);
    expect(paid.invoice).toBeTruthy();
    expect(publicOrder((await findExpressOrder(client, order.code))!, now + 4)).toMatchObject({ status: "PAID", turn: 1 });
    expect((await client.execute("SELECT count(*) AS total FROM invoices WHERE sale_id=?", [rejected.saleId])).rows[0].total).toBe(1);
    await voidInvoice(client, admin, paid.invoice!.invoiceId, "Prueba", "express-invoice-void-001", now + 5);
    expect(publicOrder((await findExpressOrder(client, order.code))!, now + 6)).toMatchObject({ status: "CANCELLED" });
  });
});

it("rejects Express stock shortages and expired orders without recording a payment", async () => {
  await withDatabase(async client => {
    await client.execute("UPDATE express_settings SET enabled=1, ttl_minutes=5 WHERE id=1");
    await client.execute("UPDATE products SET source_kind='MANUAL' WHERE id='P-COPA'");
    const key = "c1fd79ef-eff5-42ad-8fe2-764237247e38";
    await expect(createExpressOrder(client, [{ productId: "P-COPA", quantity: 10 }], key, now))
      .rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
    const order = await createExpressOrder(client, [{ productId: "P-COPA", quantity: 2 }], key, now);
    const expiredAt = now + 300_000;
    expect(publicOrder((await findExpressOrder(client, order.code))!, expiredAt).status).toBe("EXPIRED");
    await expect(checkout(client, cashier, { ...qaCart, expressCode: order.code }, "express-expired-sale-001", expiredAt))
      .rejects.toMatchObject({ code: "EXPRESS_UNAVAILABLE" });
    expect((await client.execute("SELECT count(*) AS total FROM payments")).rows[0].total).toBe(0);
  });
});

it("does not approve two Express cashouts from separate connections", async () => {
  await withFileDatabase(async (client, peer) => {
    await client.execute("UPDATE express_settings SET enabled=1 WHERE id=1");
    await client.execute("UPDATE products SET source_kind='MANUAL' WHERE id='P-COPA'");
    const order = await createExpressOrder(client, [{ productId: "P-COPA", quantity: 2 }], "19bdd7ae-bf9f-4c88-a123-3ba245bd333f", now);
    const input: CheckoutInput = { ...qaCart, expressCode: order.code, payment: { method: "CASH", cashReceivedCents: 1000 } };
    const outcomes = await Promise.allSettled([
      checkout(client, cashier, input, "express-contention-cash-a", now + 1),
      checkout(peer, cashierB, input, "express-contention-cash-b", now + 1),
    ]);
    expect(outcomes.filter(outcome => outcome.status === "fulfilled")).toHaveLength(1);
    expect(await scalar(client, "SELECT count(*) FROM invoices")).toBe(1);
    expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id='I-BASE'")).toBe(3000);
  });
});

it("CAT-03 removes an inactive product from the QA catalog and new sales while preserving its invoice", async () => {
  await withDatabase(async (client) => {
    const catalog = new DatabaseCatalogRepository(async () => client, () => true);
    expect(await catalog.getProductBySlug("p-copa")).toMatchObject({ availability: true });
    const input: CheckoutInput = { ...qaCart, payment: { method: "CASH", cashReceivedCents: 1000 } };
    const sale = await checkout(client, cashier, input, "cat03-original-sale", now);
    expect(sale.invoice).toBeTruthy();
    const original = await getInvoice(client, cashier, sale.invoice!.invoiceId);
    await updateProduct(client, admin, "P-COPA", { catalogState: "INACTIVE" }, now + 1);
    expect(await catalog.getProductBySlug("p-copa")).toBeNull();
    await expect(checkout(client, cashier, input, "cat03-new-sale-0001", now + 2))
      .rejects.toMatchObject({ code: "PRODUCT_UNAVAILABLE" });
    expect(original.invoice.lines).toMatchObject([{ name: "Copa QA Azul", unitPriceCents: 300 }]);
    expect(await getInvoice(client, cashier, sale.invoice!.invoiceId)).toEqual(original);
  });
});

async function withDatabase(test: (client: Client) => Promise<void>) {
  const client = createClient({ url: "file::memory:", intMode: "number" });
  try {
    await runMigrations(client);
    await seedDemoData(client);
    for (const [index, actor] of [cashier, admin, cashierB].entries()) {
      await client.execute({
        sql: `
          INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at)
          VALUES (?, ?, ?, ?, ?)
        `,
        args: [
          actor.sessionId,
          new Uint8Array(32).fill(index + 1),
          actor.userId,
          now - 60_000,
          actor.expiresAt,
        ],
      });
    }
    await test(client);
  } finally {
    client.close();
  }
}

async function withFileDatabase(test: (client: Client, peer: Client) => Promise<void>) {
  const directory = await mkdtemp(join(tmpdir(), "rosinelda-transaction-"));
  const path = join(directory, "database.sqlite");
  const client = openDisposableDatabase(path);
  const peer = openDisposableDatabase(path);
  try {
    await configureAndVerifyPragmas(client);
    await runMigrations(client);
    await seedDemoData(client);
    for (const [index, actor] of [cashier, admin, cashierB].entries()) {
      await client.execute({
        sql: `
          INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at)
          VALUES (?, ?, ?, ?, ?)
        `,
        args: [
          actor.sessionId,
          new Uint8Array(32).fill(index + 11),
          actor.userId,
          now - 60_000,
          actor.expiresAt,
        ],
      });
    }
    await configureAndVerifyPragmas(peer);
    await test(client, peer);
  } finally {
    client.close();
    peer.close();
  }
}

async function scalar(client: Client, sql: string, args: (string | number)[] = []) {
  const result = await client.execute({ sql, args });
  return Number(Object.values(result.rows[0] ?? {})[0] ?? 0);
}

describe("transaction engine", () => {
  it("matches the approved F-VENTA monetary and stock fixture", async () => {
    await withDatabase(async (client) => {
      const beforeBase = await scalar(
        client,
        "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'",
      );
      const beforeTopping = await scalar(
        client,
        "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'",
      );
      const result = await checkout(
        client,
        cashier,
        {
          ...qaCart,
          payment: { method: "CASH", cashReceivedCents: 1000 },
        },
        "checkout-f-venta-0001",
        now,
      );

      expect(result.amounts).toEqual({
        currencyCode: "USD",
        grossCents: 600,
        discountCents: 100,
        taxableCents: 500,
        vatCents: 75,
        totalCents: 575,
      });
      expect(result.payment).toMatchObject({
        status: "APPROVED",
        method: "CASH",
        cashChangeCents: 425,
      });
      expect(result.invoice).toMatchObject({
        series: "R",
        fiscalYear: 2026,
        sequenceNumber: 1001,
      });
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(beforeBase - 2000);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'")).toBe(beforeTopping - 2000);

      const invoice = await getInvoice(client, cashier, result.invoice!.invoiceId);
      expect(invoice.invoice.lines[0]).toMatchObject({
        quantity: 2,
        unitPriceCents: 300,
        grossCents: 600,
        discountCents: 100,
        taxableCents: 500,
        vatCents: 75,
        totalCents: 575,
      });
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    });
  });

  it("rejects insufficient cash without stock movement, then approves a retry", async () => {
    await withDatabase(async (client) => {
      const beforeBase = await scalar(
        client,
        "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'",
      );
      const rejected = await checkout(
        client,
        cashier,
        {
          ...qaCart,
          payment: { method: "CASH", cashReceivedCents: 574 },
        },
        "checkout-cash-short-0001",
        now,
      );
      expect(rejected.payment).toMatchObject({
        status: "REJECTED",
        declineCode: "INSUFFICIENT_CASH",
      });
      expect(rejected.invoice).toBeNull();
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'")).toBe(0);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(beforeBase);

      const approved = await retryPayment(
        client,
        cashier,
        rejected.saleId,
        { method: "CASH", cashReceivedCents: 1000 },
        "retry-cash-short-0001",
        now + 1,
      );
      expect(approved.payment).toMatchObject({
        status: "APPROVED",
        cashChangeCents: 425,
      });
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments")).toBe(2);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(beforeBase - 2000);
    });
  });

  it("rejects a stale POS price and allows checkout only after explicit price refresh", async () => {
    await withDatabase(async (client) => {
      await updateProduct(client, admin, "P-COPA", { priceCents: 350 }, now);
      await expect(
        checkout(
          client,
          cashier,
          qaCart,
          "checkout-stale-price-0001",
          now + 1,
        ),
      ).rejects.toMatchObject({ status: 409, code: "PRICE_CHANGED" });
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'")).toBe(0);

      const refreshed = await checkout(
        client,
        cashier,
        {
          ...qaCart,
          items: [{ productId: "P-COPA", quantity: 2, expectedUnitPriceCents: 350 }],
          payment: { method: "CASH", cashReceivedCents: 1000 },
        },
        "checkout-refreshed-price-0001",
        now + 2,
      );
      expect(refreshed.amounts.grossCents).toBe(700);
      expect(refreshed.payment.status).toBe("APPROVED");
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
    });
  });

  it("requires IVA reconfirmation for new checkout but preserves an existing sale snapshot", async () => {
    await withDatabase(async (client) => {
      await updateVatRate(client, admin, 500, now);
      await expect(checkout(client, cashier, { ...qaCart, expectedVatBps: 1500 }, "checkout-vat-reconfirm-0001", now + 1))
        .rejects.toMatchObject({ status: 409, code: "VAT_CHANGED" });
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);

      const approved = await checkout(client, cashier, { ...qaCart, expectedVatBps: 500, payment: { method: "CARD", simulationToken: "sim_approved" } }, "checkout-vat-current-0001", now + 2);
      await updateVatRate(client, admin, 1500, now + 3);
      const replay = await checkout(client, cashier, { ...qaCart, expectedVatBps: 500, payment: { method: "CARD", simulationToken: "sim_approved" } }, "checkout-vat-current-0001", now + 4);
      expect(replay).toEqual(approved);
      expect(replay.amounts.vatCents).toBe(25);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
    });
  });

  it("preserves fictitious customer data and immutable invoice line amounts", async () => {
    await withDatabase(async (client) => {
      const result = await checkout(
        client,
        cashier,
        {
          ...qaCart,
          customer: { kind: "FICTITIOUS", ref: "DEMO-000042" },
          payment: { method: "CARD", simulationToken: "sim_approved" },
        },
        "checkout-fictitious-customer",
        now,
      );
      const invoice = await getInvoice(client, cashier, result.invoice!.invoiceId);
      expect(invoice.invoice.customer).toEqual({
        kind: "FICTITIOUS",
        name: "Cliente ficticio DEMO-000042",
        ref: "DEMO-000042",
      });
      expect(invoice.invoice.lines[0]).toMatchObject({
        unitPriceCents: 300,
        grossCents: 600,
        discountCents: 100,
        taxableCents: 500,
        vatCents: 75,
        totalCents: 575,
      });
      await updateProduct(client, admin, "P-COPA", { name: "Copa renombrada QA", priceCents: 350 }, now + 1);
      expect(await getInvoice(client, cashier, result.invoice!.invoiceId)).toEqual(invoice);
    });
  });

  it("persists a rejected card, retries cash, issues one invoice, and restores stock once", async () => {
    await withDatabase(async (client) => {
      const before = {
        base: await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'"),
        topping: await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'"),
      };
      const rejected = await checkout(client, cashier, qaCart, "checkout-qa-000001", now);
      expect(rejected.amounts).toEqual({
        currencyCode: "USD",
        grossCents: 600,
        discountCents: 100,
        taxableCents: 500,
        vatCents: 75,
        totalCents: 575,
      });
      expect(rejected.payment).toMatchObject({
        attemptNo: 1,
        status: "REJECTED",
        method: "CARD",
        declineCode: "SIM_DECLINED",
        cashChangeCents: null,
      });
      expect(rejected.invoice).toBeNull();
      expect(await scalar(client, "SELECT COUNT(*) FROM payments WHERE status = 'REJECTED'")).toBe(1);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(before.base);

      const repeatedCheckout = await checkout(
        client,
        cashier,
        qaCart,
        "checkout-qa-000001",
        now + 1,
      );
      expect(repeatedCheckout).toEqual(rejected);
      await expect(
        checkout(
          client,
          cashier,
          { ...qaCart, discountBps: 0 },
          "checkout-qa-000001",
          now + 2,
        ),
      ).rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });

      const paid = await retryPayment(
        client,
        cashier,
        rejected.saleId,
        { method: "CASH", cashReceivedCents: 1000 },
        "retry-cash-0000001",
        now + 3,
      );
      expect(paid.payment).toMatchObject({
        attemptNo: 2,
        status: "APPROVED",
        method: "CASH",
        cashChangeCents: 425,
      });
      expect(paid.invoice).toMatchObject({
        series: "R",
        fiscalYear: 2026,
        sequenceNumber: 1001,
      });
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments WHERE status = 'APPROVED'")).toBe(1);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(before.base - 2000);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'")).toBe(before.topping - 2000);
      await expect(
        voidInvoice(
          client,
          admin,
          paid.invoice!.invoiceId,
          "   ",
          "void-empty-reason",
          now + 5,
        ),
      ).rejects.toMatchObject({ status: 422, code: "INVALID_INPUT" });
      expect(await scalar(client, "SELECT COUNT(*) FROM invoice_voids")).toBe(0);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(before.base - 2000);
      expect(
        await retryPayment(
          client,
          cashier,
          rejected.saleId,
          { method: "CASH", cashReceivedCents: 1000 },
          "retry-cash-0000001",
          now + 4,
        ),
      ).toEqual(paid);

      const checkoutReplayAfterApproval = await checkout(
        client,
        cashier,
        qaCart,
        "checkout-qa-000001",
        now + 5,
      );
      expect(checkoutReplayAfterApproval).toEqual(rejected);

      const adminVoid = await voidInvoice(
        client,
        admin,
        paid.invoice!.invoiceId,
        "Anulación de prueba QA",
        "void-qa-000000001",
        now + 6,
      );
      expect(adminVoid.status).toBe("VOID");
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(before.base);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'")).toBe(before.topping);
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'VOID_RETURN'")).toBe(2);
      expect(
        await voidInvoice(
          client,
          admin,
          paid.invoice!.invoiceId,
          "Anulación de prueba QA",
          "void-qa-000000001",
          now + 7,
        ),
      ).toEqual(adminVoid);
      await expect(
        voidInvoice(
          client,
          admin,
          paid.invoice!.invoiceId,
          "Otra clave",
          "void-qa-000000002",
          now + 8,
        ),
      ).rejects.toMatchObject({ code: "INVOICE_ALREADY_VOID" });
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'VOID_RETURN'")).toBe(2);
    });
  });

  it("keeps all sale, payment, invoice, sequence, and stock writes atomic on intermediate failures", async () => {
    await withDatabase(async (client) => {
      const beforeStock = await scalar(
        client,
        "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'",
      );
      await expect(
        checkout(
          client,
          cashier,
          {
            ...qaCart,
            items: [{ productId: "P-COPA", quantity: 6, expectedUnitPriceCents: 300 }],
            payment: { method: "CARD", simulationToken: "sim_approved" },
          },
          "checkout-stock-fail-0001",
          now,
        ),
      ).rejects.toMatchObject({ code: "STOCK_UNAVAILABLE" });
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(0);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(beforeStock);

      await client.execute(`
        CREATE TRIGGER qa_fail_invoice BEFORE INSERT ON invoices
        BEGIN SELECT RAISE(ABORT, 'qa_invoice_failure'); END
      `);
      await expect(
        checkout(
          client,
          cashier,
          {
            ...qaCart,
            payment: { method: "CARD", simulationToken: "sim_approved" },
          },
          "checkout-invoice-fail-0001",
          now + 1,
        ),
      ).rejects.toThrow("qa_invoice_failure");
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments")).toBe(0);
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'")).toBe(0);
      expect(await scalar(client, "SELECT last_number FROM invoice_sequences WHERE series = 'R' AND fiscal_year = 2026")).toBe(1000);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(beforeStock);
    });
  });

  it("enforces cashier ownership and deterministic transfer references", async () => {
    await withDatabase(async (client) => {
      const transfer = await checkout(
        client,
        cashier,
        {
          ...qaCart,
          payment: { method: "TRANSFER", transferRef: "SIM-OK0001" },
        },
        "checkout-transfer-0001",
        now,
      );
      expect(transfer.payment.status).toBe("APPROVED");
      expect(transfer.invoice).not.toBeNull();
      await expect(
        getInvoice(client, cashierB, transfer.invoice!.invoiceId),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        voidInvoice(
          client,
          cashier,
          transfer.invoice!.invoiceId,
          "No autorizado",
          "void-cashier-00001",
          now + 1,
        ),
      ).rejects.toMatchObject({ status: 403 });
      await expect(
        retryPayment(
          client,
          cashierB,
          transfer.saleId,
          { method: "CARD", simulationToken: "sim_approved" },
          "retry-other-user-01",
          now + 1,
        ),
      ).rejects.toMatchObject({ status: 404 });
      const duplicateReference = await checkout(
        client,
        cashier,
        {
          ...qaCart,
          payment: { method: "TRANSFER", transferRef: "SIM-OK0001" },
        },
        "checkout-transfer-0002",
        now + 2,
      );
      expect(duplicateReference.payment).toMatchObject({
        status: "REJECTED",
        declineCode: "SIM_INVALID_REFERENCE",
      });

      const page = await listInvoices(client, cashier);
      expect(page.invoices).toHaveLength(1);
      expect(page.invoices[0].invoiceId).toBe(transfer.invoice!.invoiceId);
      const invoice = await getInvoice(client, cashier, transfer.invoice!.invoiceId);
      expect(invoice.invoice.lines).toHaveLength(1);
      expect(invoice.invoice.lines[0]).toMatchObject({
        quantity: 2,
        grossCents: 600,
        discountCents: 100,
        taxableCents: 500,
        vatCents: 75,
        totalCents: 575,
      });
    });
  });

  it("uses the current configured VAT rate for new sales and audits admin changes", async () => {
    await withDatabase(async (client) => {
      await expect(updateVatRate(client, cashier, 1200, now)).rejects.toMatchObject({
        status: 403,
        code: "FORBIDDEN",
      });
      expect(await updateVatRate(client, admin, 1400, now)).toEqual({ vatBps: 1400 });
      expect(await updateVatRate(client, admin, 1400, now + 1)).toEqual({ vatBps: 1400 });
      const result = await checkout(
        client,
        cashier,
        qaCart,
        "checkout-vat-setting-01",
        now + 2,
      );
      expect(result.amounts).toMatchObject({
        taxableCents: 500,
        vatCents: 70,
        totalCents: 570,
      });
      expect(
        await scalar(
          client,
          "SELECT COUNT(*) FROM admin_audit WHERE action = 'SETTINGS_CHANGE' AND entity_id = '1'",
        ),
      ).toBe(1);
      await expect(updateVatRate(client, admin, 10_001, now + 3)).rejects.toMatchObject({
        status: 422,
        code: "INVALID_INPUT",
      });
    });
  });

  it("rejects expired sessions inside the write transaction", async () => {
    await withDatabase(async (client) => {
      await client.execute({
        sql: "UPDATE sessions SET created_at = ?, expires_at = ? WHERE id = ?",
        args: [Date.now() - 60_000, Date.now() - 1, cashier.sessionId],
      });
      await expect(
        checkout(client, cashier, qaCart, "checkout-expired-session", now),
      ).rejects.toBeInstanceOf(TransactionError);
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(0);
    });
  });

  it("resolves a lost commit response by replaying the same idempotency key", async () => {
    await withDatabase(async (client) => {
      let loseFirstCommitResponse = true;
      const uncertainClient = new Proxy(client, {
        get(target, property, receiver) {
          if (property === "transaction") {
            return async (mode: "write" | "read") => {
              const transaction = await target.transaction(mode);
              if (!loseFirstCommitResponse) return transaction;
              loseFirstCommitResponse = false;
              return new Proxy(transaction, {
                get(transactionTarget, transactionProperty, transactionReceiver) {
                  if (transactionProperty === "commit") {
                    return async () => {
                      await transactionTarget.commit();
                      throw new Error("simulated lost commit acknowledgement");
                    };
                  }
                  const value = Reflect.get(
                    transactionTarget,
                    transactionProperty,
                    transactionReceiver,
                  );
                  return typeof value === "function" ? value.bind(transactionTarget) : value;
                },
              });
            };
          }
          const value = Reflect.get(target, property, receiver);
          return typeof value === "function" ? value.bind(target) : value;
        },
      }) as Client;

      const result = await checkout(
        uncertainClient,
        cashier,
        qaCart,
        "checkout-uncertain-0001",
        now,
      );
      expect(result.payment.status).toBe("REJECTED");
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments")).toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'")).toBe(0);
    });
  });

  it("does not oversell when two local file-backed writers compete for the last stock", async () => {
    await withFileDatabase(async (client, peer) => {
      const payment: PaymentInput = {
        method: "CARD",
        simulationToken: "sim_approved",
      };
      const input: CheckoutInput = {
        items: [{ productId: "P-COPA", quantity: 3, expectedUnitPriceCents: 300 }],
        discountBps: 0,
        customer: { kind: "FINAL" },
        payment,
      };
      const outcomes = await Promise.allSettled([
        checkout(client, cashier, input, "checkout-race-000001", now),
        checkout(peer, cashierB, input, "checkout-race-000002", now),
      ]);
      expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
      const rejected = outcomes.find((outcome) => outcome.status === "rejected");
      expect(rejected?.status).toBe("rejected");
      if (rejected?.status === "rejected") {
        expect(rejected.reason).toMatchObject({
          code: expect.stringMatching(/STOCK_UNAVAILABLE|WRITE_UNAVAILABLE/),
        });
      }
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(1);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(2000);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'")).toBe(7000);
    });
  }, 20_000);

  it("allocates distinct invoice numbers for consecutive approved sales", async () => {
    await withDatabase(async (client) => {
      const input: CheckoutInput = {
        items: [{ productId: "P-COPA", quantity: 1, expectedUnitPriceCents: 300 }],
        discountBps: 0,
        customer: { kind: "FINAL" },
        payment: { method: "CARD", simulationToken: "sim_approved" },
      };
      const results = [
        await checkout(client, cashier, input, "checkout-sequence-a-001", now),
        await checkout(client, cashierB, input, "checkout-sequence-b-001", now + 1),
      ];
      expect(results.map((result) => result.invoice?.sequenceNumber).sort()).toEqual([1001, 1002]);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(2);
      expect(await scalar(client, "SELECT COUNT(*) FROM sales")).toBe(2);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(3000);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-TOP'")).toBe(8000);
    });
  });

  it("allows only one of two concurrent payment retries to close a rejected sale", async () => {
    await withFileDatabase(async (client, peer) => {
      const rejected = await checkout(client, cashier, qaCart, "checkout-double-pay", now);
      const outcomes = await Promise.allSettled([
        retryPayment(
          client,
          cashier,
          rejected.saleId,
          { method: "CARD", simulationToken: "sim_approved" },
          "retry-double-pay-card",
          now + 1,
        ),
        retryPayment(
          peer,
          cashier,
          rejected.saleId,
          { method: "CASH", cashReceivedCents: 1000 },
          "retry-double-pay-cash",
          now + 1,
        ),
      ]);
      expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
      expect(outcomes.filter((outcome) => outcome.status === "rejected")).toHaveLength(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM invoices")).toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM payments WHERE status = 'APPROVED'")).toBe(1);
      expect(await scalar(client, "SELECT COUNT(*) FROM inventory_movements WHERE kind = 'SALE'")).toBe(2);
      expect(await scalar(client, "SELECT on_hand_milli FROM inventory_items WHERE id = 'I-BASE'")).toBe(3000);
    });
  }, 20_000);
});
