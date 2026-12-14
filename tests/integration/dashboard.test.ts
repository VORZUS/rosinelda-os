import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";

import type { AuthenticatedUser } from "../../src/server/auth/service";
import { getPublicContent } from "../../src/server/dashboard/public-content";
import { parseGuayaquilRange } from "../../src/server/dashboard/dates";
import { getDashboardSummary } from "../../src/server/dashboard/summary";
import { checkout, retryPayment, voidInvoice } from "../../src/server/transactions/engine";
import { runMigrations } from "../../scripts/db/migrator.mjs";
import { seedDemoData } from "../../scripts/db/seed.mjs";

const now = Date.UTC(2026, 11, 12, 12);
const cashier: AuthenticatedUser = {
  userId: "cajero-a", loginIdentifier: "cajero-a@example.test", role: "CASHIER",
  sessionId: "session-cashier", expiresAt: Date.UTC(2027, 0, 1),
};
const admin: AuthenticatedUser = {
  userId: "admin-qa", loginIdentifier: "admin@example.test", role: "ADMIN",
  sessionId: "session-admin", expiresAt: Date.UTC(2027, 0, 1),
};

async function withDatabase(test: (client: Client) => Promise<void>) {
  const client = createClient({ url: "file::memory:", intMode: "number" });
  try {
    await runMigrations(client);
    await seedDemoData(client);
    for (const [index, actor] of [cashier, admin].entries()) {
      await client.execute({
        sql: "INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
        args: [actor.sessionId, new Uint8Array(32).fill(index + 1), actor.userId, now - 60_000, actor.expiresAt],
      });
    }
    await test(client);
  } finally { client.close(); }
}

describe("persistent dashboard", () => {
  it("reconciles payments, invoices, voids, inventory, public content, and promotion schedules", async () => {
    await withDatabase(async (client) => {
      const range = parseGuayaquilRange("2026-12-12", "2026-12-12");
      expect(range).toEqual({ from: Date.UTC(2026, 11, 12, 5), to: Date.UTC(2026, 11, 13, 5) });

      const rejected = await checkout(client, cashier, {
        items: [{ productId: "P-COPA", quantity: 2, expectedUnitPriceCents: 300 }],
        discountBps: 1667,
        customer: { kind: "FINAL" },
        payment: { method: "CARD", simulationToken: "sim_rejected" },
      }, "dashboard-rejected-0001", now);
      const empty = await getDashboardSummary(client, range!);
      expect(empty.salesCount).toBe(0);
      expect(empty.revenueCents).toBe(0);
      expect(empty.invoices).toHaveLength(0);

      const paid = await retryPayment(client, cashier, rejected.saleId,
        { method: "CASH", cashReceivedCents: 1000 }, "dashboard-retry-0001", now + 1);
      const active = await getDashboardSummary(client, range!);
      expect(active.salesCount).toBe(1);
      expect(active.revenueCents).toBe(575);
      expect(active.paymentMethods).toEqual([{ method: "CASH", saleCount: 1, revenueCents: 575 }]);
      expect(active.topProducts).toEqual([{ productId: "P-COPA", name: "Copa QA Azul", quantity: 2 }]);
      expect(active.invoices).toHaveLength(1);
      expect(active.invoices[0].status).toBe("ISSUED");

      await voidInvoice(client, admin, paid.invoice!.invoiceId, "Anulación dashboard QA", "dashboard-void-0001", now + 2);
      const voided = await getDashboardSummary(client, range!);
      expect(voided.salesCount).toBe(0);
      expect(voided.voidCount).toBe(1);
      expect(voided.revenueCents).toBe(0);
      expect(voided.paymentMethods).toHaveLength(0);
      expect(voided.topProducts).toHaveLength(0);
      expect(voided.invoiceCount).toBe(0);
      expect(voided.invoices).toHaveLength(0);
      const history = await client.execute({
        sql: "SELECT i.id, v.reason FROM invoices i JOIN invoice_voids v ON v.invoice_id = i.id WHERE i.id = ?",
        args: [paid.invoice!.invoiceId],
      });
      expect(history.rows).toMatchObject([{ id: paid.invoice!.invoiceId, reason: "Anulación dashboard QA" }]);

      await client.execute({
        sql: "INSERT INTO site_pages (id, slug, title, state, published_at, updated_by, updated_at) VALUES ('home-announcement', 'home-announcement', 'Mensaje de prueba', 'DRAFT', NULL, 'admin-qa', ?)",
        args: [now],
      });
      await client.execute({
        sql: "INSERT INTO site_page_blocks (id, page_id, block_key, block_type, sort_order, active, content_json) VALUES ('home-announcement-block', 'home-announcement', 'announcement', 'TEXT', 0, 1, ?)",
        args: [JSON.stringify({ body: "Texto de prueba" })],
      });
      await client.execute({
        sql: `INSERT INTO promotions
          (id, slug, title, body, starts_at, ends_at, state, priority, updated_by, updated_at)
          VALUES ('current', 'current-promo', 'Promo vigente', 'Contenido de prueba', ?, ?, 'PUBLISHED', 0, 'admin-qa', ?),
                 ('draft', 'draft-promo', 'Borrador', 'No visible', ?, ?, 'DRAFT', 0, 'admin-qa', ?),
                 ('expired', 'expired-promo', 'Promo vencida', 'No visible', ?, ?, 'PUBLISHED', 0, 'admin-qa', ?)` ,
        args: [now - 1, now + 60_000, now, now - 1, now + 60_000, now, now - 120_000, now - 60_000, now],
      });
      expect(await getPublicContent(client, now)).toEqual({ announcement: null, promotions: [{
        id: "current", title: "Promo vigente", description: "Contenido de prueba", assetId: null, productId: null,
        startsAt: new Date(now - 1).toISOString(), endsAt: new Date(now + 60_000).toISOString(),
      }] });
      await client.execute("UPDATE site_pages SET state = 'PUBLISHED', published_at = ?, updated_at = ? WHERE slug = 'home-announcement'", [now, now]);
      expect((await getPublicContent(client, now)).announcement).toEqual({ title: "Mensaje de prueba", body: "Texto de prueba" });
    });
  });

  it("rejects invalid or excessively long Guayaquil date ranges", () => {
    expect(parseGuayaquilRange("2026-02-30", "2026-03-01")).toBeNull();
    expect(parseGuayaquilRange("2026-12-12", "2026-12-11")).toBeNull();
    expect(parseGuayaquilRange("2025-01-01", "2026-12-31")).toBeNull();
  });

  it("includes the Guayaquil midnight boundary and excludes the next midnight", async () => {
    await withDatabase(async (client) => {
      const range = parseGuayaquilRange("2026-12-12", "2026-12-12")!;
      const before = range.from - 1;
      const midnight = range.from;
      const nextMidnight = range.to;
      const order = (simulationToken: "sim_approved") => ({
        items: [{ productId: "P-COPA", quantity: 1, expectedUnitPriceCents: 300 }],
        discountBps: 0,
        customer: { kind: "FINAL" as const },
        payment: { method: "CARD" as const, simulationToken },
      });

      await checkout(client, cashier, order("sim_approved"), "dash-before-midnight-001", before);
      await checkout(client, cashier, order("sim_approved"), "dash-midnight-001", midnight);
      await checkout(client, cashier, order("sim_approved"), "dash-next-midnight-001", nextMidnight);

      const summary = await getDashboardSummary(client, range);
      expect(summary.range).toEqual({ from: midnight, to: nextMidnight });
      expect(summary.invoiceCount).toBe(1);
      expect(summary.salesCount).toBe(1);
      expect(summary.revenueCents).toBe(345);
      expect(summary.paymentMethods).toEqual([
        { method: "CARD", saleCount: 1, revenueCents: 345 },
      ]);
      expect(summary.invoices).toHaveLength(1);
      expect(summary.invoices[0].issuedAt).toBe(new Date(midnight).toISOString());

      const payment = await client.execute({
        sql: `SELECT method, status, amount_cents, cash_received_cents,
                     cash_change_cents, transfer_ref, decline_code
              FROM payments WHERE created_at = ?`,
        args: [midnight],
      });
      expect(payment.rows).toEqual([{
        method: "CARD",
        status: "APPROVED",
        amount_cents: 345,
        cash_received_cents: null,
        cash_change_cents: null,
        transfer_ref: null,
        decline_code: null,
      }]);
    });
  });

  it("matches F-CORTE: 222 cents on Dec 11, excluding 111 cents on Dec 10", async () => {
    await withDatabase(async (client) => {
      const guayaquilMidnight = Date.UTC(2026, 11, 11, 5);
      const previousDay = guayaquilMidnight - 1_000;
      const nextDay = guayaquilMidnight + 24 * 60 * 60 * 1_000;

      // Configure the disposable F-CORTE fixture through synthetic persisted values.
      await client.execute("UPDATE store_settings SET vat_bps = 0 WHERE id = 1");
      await client.execute("UPDATE products SET price_cents = 111 WHERE id = 'P-COPA'");
      const order = (quantity: number) => ({
        items: [{ productId: "P-COPA", quantity, expectedUnitPriceCents: 111 }],
        discountBps: 0,
        expectedVatBps: 0,
        customer: { kind: "FINAL" as const },
        payment: { method: "CARD" as const, simulationToken: "sim_approved" as const },
      });

      await checkout(client, cashier, order(1), "dash-f-corte-prev-001", previousDay);
      await checkout(client, cashier, order(2), "dash-f-corte-day-001", guayaquilMidnight);
      await checkout(client, cashier, order(1), "dash-f-corte-next-001", nextDay);

      const summary = await getDashboardSummary(
        client,
        parseGuayaquilRange("2026-12-11", "2026-12-11")!,
      );
      expect(summary.salesCount).toBe(1);
      expect(summary.invoiceCount).toBe(1);
      expect(summary.revenueCents).toBe(222);
      expect(summary.paymentMethods).toEqual([
        { method: "CARD", saleCount: 1, revenueCents: 222 },
      ]);
      expect(summary.invoices[0].issuedAt).toBe(new Date(guayaquilMidnight).toISOString());
    });
  });

  it("keeps renamed products together in rankings and uses nine digit invoice display", async () => {
    await withDatabase(async (client) => {
      const item = { productId: "P-COPA", quantity: 1, expectedUnitPriceCents: 300 };
      const order = { items: [item], discountBps: 0, expectedVatBps: 1500, customer: { kind: "FINAL" as const }, payment: { method: "CARD" as const, simulationToken: "sim_approved" as const } };
      await checkout(client, cashier, order, "dashboard-rename-before-001", now);
      await client.execute("UPDATE products SET name = 'Copa QA Renombrada' WHERE id = 'P-COPA'");
      await checkout(client, cashier, order, "dashboard-rename-after-001", now + 1);
      const result = await getDashboardSummary(client, parseGuayaquilRange("2026-12-12", "2026-12-12")!);
      expect(result.topProducts).toEqual([{ productId: "P-COPA", name: "Copa QA Renombrada", quantity: 2 }]);
      expect(result.invoices.every((invoice) => /-\d{9}$/.test(invoice.number))).toBe(true);
      const snapshots = await client.execute("SELECT name_snapshot FROM sale_lines WHERE product_id = 'P-COPA'");
      expect(snapshots.rows.map((row) => row.name_snapshot).sort()).toEqual(["Copa QA Azul", "Copa QA Renombrada"]);
    });
  });
});
