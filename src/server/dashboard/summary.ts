import "server-only";

import type { Client } from "@libsql/client";
import { formatInvoiceNumber } from "../../lib/invoices/format-invoice-number";

export interface DashboardRange {
  from: number;
  to: number;
}

function numberValue(value: unknown) {
  const number = Number(value ?? 0);
  return Number.isSafeInteger(number) ? number : 0;
}

function stringValue(value: unknown) {
  return String(value ?? "");
}

export async function getDashboardSummary(client: Client, range: DashboardRange) {
  if (
    !Number.isSafeInteger(range.from) ||
    !Number.isSafeInteger(range.to) ||
    range.from < 0 ||
    range.to <= range.from ||
    range.to - range.from > 367 * 24 * 60 * 60 * 1000
  ) {
    throw new RangeError("El rango de fechas no es válido.");
  }

  const tx = await client.transaction("read");
  try {
    const args = [range.from, range.to];
    const [totals, methods, products, alerts, invoices] = await Promise.all([
      tx.execute({
        sql: `
          SELECT COUNT(CASE WHEN v.invoice_id IS NULL THEN 1 END) AS invoice_count,
                 COUNT(CASE WHEN v.invoice_id IS NULL THEN 1 END) AS sales_count,
                 COALESCE(SUM(CASE WHEN v.invoice_id IS NULL THEN i.total_cents ELSE 0 END), 0) AS revenue_cents,
                 COALESCE(SUM(CASE WHEN v.invoice_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS void_count
          FROM invoices i
          LEFT JOIN invoice_voids v ON v.invoice_id = i.id
          WHERE i.issued_at >= ? AND i.issued_at < ?
        `,
        args,
      }),
      tx.execute({
        sql: `
          SELECT p.method, COUNT(*) AS sale_count, COALESCE(SUM(i.total_cents), 0) AS revenue_cents
          FROM invoices i
          JOIN payments p ON p.approved_invoice_id = i.id AND p.status = 'APPROVED'
          LEFT JOIN invoice_voids v ON v.invoice_id = i.id
          WHERE i.issued_at >= ? AND i.issued_at < ? AND v.invoice_id IS NULL
          GROUP BY p.method ORDER BY p.method
        `,
        args,
      }),
      tx.execute({
        sql: `
          SELECT l.product_id AS product_id,
                 (SELECT history.name_snapshot FROM sale_lines history
                  JOIN invoices recent ON recent.sale_id = history.sale_id
                  WHERE history.product_id = l.product_id
                  ORDER BY recent.issued_at DESC, recent.id DESC LIMIT 1) AS name,
                 SUM(l.quantity) AS quantity
          FROM invoices i
          JOIN sale_lines l ON l.sale_id = i.sale_id
          LEFT JOIN invoice_voids v ON v.invoice_id = i.id
          WHERE i.issued_at >= ? AND i.issued_at < ? AND v.invoice_id IS NULL
          GROUP BY l.product_id
          ORDER BY quantity DESC, name COLLATE NOCASE, product_id LIMIT 8
        `,
        args,
      }),
      tx.execute(`
        SELECT id, name, unit, on_hand_milli, low_stock_milli
        FROM inventory_items
        WHERE active = 1 AND on_hand_milli <= low_stock_milli
        ORDER BY (low_stock_milli - on_hand_milli) DESC, name COLLATE NOCASE, id
        LIMIT 20
      `),
      tx.execute({
        sql: `
          SELECT i.id AS invoice_id, i.series, i.fiscal_year, i.sequence_number,
                 i.issued_at, i.customer_name, i.total_cents, p.method,
                 'ISSUED' AS status
          FROM invoices i
          JOIN payments p ON p.approved_invoice_id = i.id AND p.status = 'APPROVED'
          LEFT JOIN invoice_voids v ON v.invoice_id = i.id
          WHERE i.issued_at >= ? AND i.issued_at < ? AND v.invoice_id IS NULL
          ORDER BY i.issued_at DESC, i.id DESC LIMIT 50
        `,
        args,
      }),
    ]);

    const total = totals.rows[0];
    const summary = {
      range: { from: range.from, to: range.to },
      salesCount: numberValue(total?.sales_count),
      invoiceCount: numberValue(total?.invoice_count),
      revenueCents: numberValue(total?.revenue_cents),
      voidCount: numberValue(total?.void_count),
      paymentMethods: methods.rows.map((row) => ({
        method: stringValue(row.method),
        saleCount: numberValue(row.sale_count),
        revenueCents: numberValue(row.revenue_cents),
      })),
      topProducts: products.rows.map((row) => ({
        productId: stringValue(row.product_id),
        name: stringValue(row.name),
        quantity: numberValue(row.quantity),
      })),
      inventoryAlerts: alerts.rows.map((row) => ({
        id: stringValue(row.id),
        name: stringValue(row.name),
        unit: stringValue(row.unit),
        onHandMilli: numberValue(row.on_hand_milli),
        lowStockMilli: numberValue(row.low_stock_milli),
      })),
      invoices: invoices.rows.map((row) => ({
        invoiceId: stringValue(row.invoice_id),
        number: formatInvoiceNumber(stringValue(row.series), numberValue(row.fiscal_year), numberValue(row.sequence_number)),
        issuedAt: new Date(numberValue(row.issued_at)).toISOString(),
        customerName: stringValue(row.customer_name),
        totalCents: numberValue(row.total_cents),
        method: stringValue(row.method),
        status: stringValue(row.status),
      })),
    };
    await tx.commit();
    return summary;
  } catch (error) {
    try {
      await tx.rollback();
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], "Dashboard read failed and rollback also failed.");
    }
    throw error;
  } finally {
    await tx.close();
  }
}
