import { createClient } from "@libsql/client";
import { expect, it } from "vitest";
import { getInvoice } from "@/server/transactions/engine";
import type { AuthenticatedUser } from "@/server/auth/service";

it("uses the persisted Express order number only on its own invoice", async () => {
  const db = createClient({url:":memory:"});
  const cashier: AuthenticatedUser = {
    userId:"cashier", loginIdentifier:"cashier@example.test", role:"CASHIER", sessionId:"session", expiresAt:Number.MAX_SAFE_INTEGER,
  };
  try {
    await db.executeMultiple(`
      CREATE TABLE users (id TEXT, login_identifier TEXT, role TEXT, active INTEGER);
      CREATE TABLE sessions (id TEXT, user_id TEXT, revoked_at INTEGER, expires_at INTEGER);
      CREATE TABLE invoices (id TEXT, sale_id TEXT, series TEXT, fiscal_year INTEGER,
        sequence_number INTEGER, issued_at INTEGER, customer_kind TEXT, customer_name TEXT, customer_ref TEXT,
        currency_code TEXT, discount_bps INTEGER, vat_bps INTEGER, gross_cents INTEGER, discount_cents INTEGER,
        taxable_cents INTEGER, vat_cents INTEGER, total_cents INTEGER);
      CREATE TABLE sales (id TEXT, cashier_user_id TEXT);
      CREATE TABLE payments (id TEXT, approved_invoice_id TEXT, method TEXT, status TEXT, cash_change_cents INTEGER);
      CREATE TABLE invoice_voids (invoice_id TEXT, reason TEXT, voided_at INTEGER, actor_user_id TEXT);
      CREATE TABLE sale_lines (sale_id TEXT, line_no INTEGER, sku_snapshot TEXT, name_snapshot TEXT,
        quantity INTEGER, unit_price_cents INTEGER, gross_cents INTEGER, discount_cents INTEGER,
        taxable_cents INTEGER, vat_cents INTEGER, total_cents INTEGER);
      CREATE TABLE express_orders (turn INTEGER PRIMARY KEY, sale_id TEXT UNIQUE);
      INSERT INTO users VALUES ('cashier','cashier@example.test','CASHIER',1);
      INSERT INTO sessions VALUES ('session','cashier',NULL,9007199254740991);
      INSERT INTO sales VALUES ('express-sale','cashier'),('walk-in-sale','cashier'),('other-sale','another-cashier');
      INSERT INTO invoices VALUES
        ('express-invoice','express-sale','R',2026,12,1,'FINAL','Consumidor final',NULL,'USD',0,1500,300,0,300,45,345),
        ('walk-in-invoice','walk-in-sale','R',2026,13,1,'FINAL','Consumidor final',NULL,'USD',0,1500,300,0,300,45,345),
        ('other-invoice','other-sale','R',2026,14,1,'FINAL','Consumidor final',NULL,'USD',0,1500,300,0,300,45,345);
      INSERT INTO payments VALUES
        ('pay-1','express-invoice','CASH','APPROVED',655),('pay-2','walk-in-invoice','CASH','APPROVED',655),
        ('pay-3','other-invoice','CASH','APPROVED',655);
      INSERT INTO express_orders VALUES (58,'express-sale'),(59,'other-sale');
    `);
    expect((await getInvoice(db,cashier,"express-invoice")).invoice).toMatchObject({sequenceNumber:12,expressOrderNumber:58});
    expect((await getInvoice(db,cashier,"walk-in-invoice")).invoice).toMatchObject({sequenceNumber:13,expressOrderNumber:null});
    await expect(getInvoice(db,cashier,"other-invoice")).rejects.toMatchObject({status:404});
  } finally {
    db.close();
  }
});
