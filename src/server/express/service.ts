import "server-only";
import { randomBytes } from "node:crypto";
import type { Client, Row, Transaction } from "@libsql/client";
import { calculateSale } from "@/lib/money";
import { expressCode, expressItems, type ExpressItems } from "@/lib/express";
import { TransactionError } from "@/server/transactions/engine";

export async function getExpressSettings(db: Client | Transaction) {
  const { rows: [row] } = await db.execute("SELECT enabled, ttl_minutes FROM express_settings WHERE id = 1");
  return { enabled: Number(row?.enabled) === 1, ttlMinutes: Number(row?.ttl_minutes ?? 30) };
}

export async function createExpressOrder(db: Client, items: ExpressItems, requestKey: string, now = Date.now()) {
  const input = expressItems.parse(items).sort((a, b) => a.productId < b.productId ? -1 : 1);
  const snapshot = JSON.stringify(input);
  const tx = await db.transaction("write");
  try {
    const settings = await getExpressSettings(tx);
    if (!settings.enabled) throw new TransactionError("Pedidos anticipados desactivados.", 404, "EXPRESS_DISABLED");
    const previous = (await tx.execute({ sql: "SELECT * FROM express_orders WHERE request_key = ?", args: [requestKey] })).rows[0];
    if (previous) {
      if (previous.items_json !== snapshot) throw new TransactionError("La solicitud ya se usó con otro pedido.", 409, "EXPRESS_CONFLICT");
      return publicOrder(previous, now, true);
    }
    const recent = await tx.execute({ sql: "SELECT count(*) AS total FROM express_orders WHERE created_at > ?", args: [now - 60_000] });
    if (Number(recent.rows[0]?.total) >= 40) throw new TransactionError("Intenta pedir en un minuto.", 503, "EXPRESS_BUSY", 60);
    const lines = [];
    for (const item of input) {
      const {rows: [product]} = await tx.execute({
        sql: `SELECT p.name, p.price_cents FROM products p JOIN categories c ON c.id=p.category_id
          WHERE p.id=? AND p.catalog_state='ACTIVE' AND p.sellable=1 AND p.source_kind<>'SYNTHETIC'
          AND p.slug<>'copa-ficticia-qa-jurado-2026' AND c.status='ACTIVE' AND p.price_cents IS NOT NULL`,
        args: [item.productId],
      });
      if (!product) throw new TransactionError("Algunos productos no están disponibles.", 409, "PRODUCT_UNAVAILABLE");
      lines.push({ ...item, name: String(product.name), unitPriceCents: Number(product.price_cents) });
    }
    const shortage = await tx.execute({
      sql: `SELECT 1
        FROM json_each(?) AS requested
        JOIN recipe_components r ON r.product_id=json_extract(requested.value,'$.productId')
        JOIN inventory_items i ON i.id=r.inventory_item_id
        GROUP BY i.id, i.active, i.on_hand_milli
        HAVING i.active<>1 OR SUM(r.quantity_milli * json_extract(requested.value,'$.quantity')) > i.on_hand_milli
        LIMIT 1`,
      args: [snapshot],
    });
    if (shortage.rows.length) throw new TransactionError("El inventario no alcanza para este pedido.", 409, "INSUFFICIENT_STOCK");
    const {rows: [vat]} = await tx.execute("SELECT vat_bps FROM store_settings WHERE id = 1");
    const vatBps = Number(vat?.vat_bps);
    const total = calculateSale({ lines, taxRateBps: vatBps, discountRateBps: 0 });
    const quote = { lines, vatBps, subtotalCents: total.subtotalCents, vatCents: total.taxCents, totalCents: total.totalCents };
    const code = randomBytes(12).toString("hex").toUpperCase();
    const expiresAt = now + settings.ttlMinutes * 60_000;
    const { rows: [created] } = await tx.execute({
      sql: "INSERT INTO express_orders (code,request_key,items_json,quote_json,created_at,expires_at,updated_at) VALUES (?,?,?,?,?,?,?) RETURNING *",
      args: [code, requestKey, snapshot, JSON.stringify(quote), now, expiresAt, now],
    });
    if (!created) throw new Error("Express insert did not return the order.");
    await tx.commit();
    return publicOrder(created, now, true);
  } finally { tx.close(); }
}

export function publicOrder(row: Row, now = Date.now(), withQuote = false) {
  const status = row.status === "PENDING" && row.sale_id == null && Number(row.expires_at) <= now ? "EXPIRED" : String(row.status);
  return {
    code: String(row.code), status, orderNumber: Number(row.turn),
    turn: ["PAID", "PREPARING", "READY", "DELIVERED"].includes(status) ? Number(row.turn) : null,
    expiresAt: Number(row.expires_at),
    ...(withQuote ? { quote: JSON.parse(String(row.quote_json)) as unknown } : {}),
  };
}

export async function findExpressOrder(db: Client, code: string) {
  if (!expressCode.test(code)) return undefined;
  return (await db.execute({ sql: "SELECT * FROM express_orders WHERE code=?", args: [code] })).rows[0];
}

export async function findExpressOrderByNumber(db: Client, orderNumber: number) {
  if (!Number.isSafeInteger(orderNumber) || orderNumber < 1) return undefined;
  return (await db.execute({ sql: "SELECT * FROM express_orders WHERE turn=?", args: [orderNumber] })).rows[0];
}
