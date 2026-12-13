import "server-only";

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { Client, Row, Transaction } from "@libsql/client";
import { calculateSale } from "../../lib/money";
import type { AuthenticatedUser, AuthRole } from "../auth/service";

const MAX_SALE_GROSS_CENTS = 1_000_000_000_000;
const MAX_PAYMENT_CENTS = 2_000_000_000_000;
const MAX_LINES = 100;
const MAX_RAW_LINES = 1000;
const MAX_ATTEMPTS = 5;
const IDEMPOTENCY_KEY = /^[\x21-\x7e]{16,128}$/;

export type PaymentInput =
  | { method: "CASH"; cashReceivedCents: number }
  | { method: "CARD"; simulationToken: "sim_approved" | "sim_rejected" }
  | { method: "TRANSFER"; transferRef: string };

export interface CheckoutInput {
  expressCode?: string;
  items: Array<{
    productId: string;
    quantity: number;
    expectedUnitPriceCents: number;
  }>;
  discountBps: number;
  expectedVatBps?: number;
  customer: { kind: "FINAL" } | { kind: "FICTITIOUS"; ref: string };
  payment: PaymentInput;
}

export class TransactionError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 500 | 503,
    readonly code: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "TransactionError";
  }
}

type InvoiceRecord = {
  id: string;
  series: string;
  fiscal_year: number;
  sequence_number: number;
  issued_at: number;
};

export interface CheckoutResult {
  saleId: string;
  amounts: {
    currencyCode: string;
    grossCents: number;
    discountCents: number;
    taxableCents: number;
    vatCents: number;
    totalCents: number;
  };
  payment: {
    paymentId: string;
    attemptNo: number;
    status: "APPROVED" | "REJECTED";
    method: "CASH" | "CARD" | "TRANSFER";
    declineCode: string | null;
    cashChangeCents: number | null;
  };
  invoice: {
    invoiceId: string;
    series: string;
    fiscalYear: number;
    sequenceNumber: number;
    issuedAt: string;
  } | null;
}

function numberValue(value: unknown) {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error("Database returned a non-integer transaction value.");
  }
  return parsed;
}

function stringValue(value: unknown) {
  if (typeof value !== "string") {
    throw new Error("Database returned a non-text transaction value.");
  }
  return value;
}

function hashCanonical(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value), "utf8").digest();
}

function hashesMatch(left: unknown, right: Uint8Array) {
  const leftBytes =
    left instanceof ArrayBuffer
      ? new Uint8Array(left)
      : left instanceof Uint8Array
        ? left
        : null;
  if (!leftBytes || leftBytes.byteLength !== right.byteLength) {
    return false;
  }
  return timingSafeEqual(leftBytes, right);
}

function assertIdempotencyKey(value: string) {
  if (!IDEMPOTENCY_KEY.test(value)) {
    throw new TransactionError(
      "Se requiere una clave de idempotencia válida.",
      400,
      "INVALID_REQUEST",
    );
  }
}

function isLockConflict(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /SQLITE_BUSY|SQLITE_LOCKED/i.test(message);
}

async function retryDelay(attempt: number) {
  const delay = Math.min(250, 40 * 2 ** attempt);
  await new Promise((resolve) =>
    setTimeout(resolve, delay + Math.floor(Math.random() * 40)),
  );
}

function mapDatabaseError(error: unknown): never {
  if (error instanceof TransactionError) throw error;
  const message = error instanceof Error ? error.message : String(error);
  if (/insufficient_stock_inactive_item_or_balance_limit|approved_payment_requires_complete_stock_posting/i.test(message)) {
    throw new TransactionError(
      "No hay existencias suficientes para completar esta venta.",
      409,
      "STOCK_UNAVAILABLE",
    );
  }
  if (/void_requires_original_stock_posting|void_requires_complete_stock_return/i.test(message)) {
    throw new TransactionError(
      "No se puede restaurar el inventario de forma íntegra.",
      409,
      "INVENTORY_RETURN_LIMIT",
    );
  }
  if (/invoice_sequence_exhausted/i.test(message)) {
    throw new TransactionError(
      "La secuencia de facturación está agotada.",
      409,
      "INVOICE_SEQUENCE_EXHAUSTED",
    );
  }
  if (/FOREIGN KEY constraint failed|no such table|no such column/i.test(message)) {
    throw error;
  }
  if (/UNIQUE constraint failed.*transfer_ref/i.test(message)) {
    throw new TransactionError(
      "La referencia de transferencia ya fue utilizada.",
      409,
      "TRANSFER_REFERENCE_USED",
    );
  }
  if (/sale_already_paid/i.test(message)) {
    throw new TransactionError("La venta ya tiene un pago aprobado.", 409, "SALE_ALREADY_PAID");
  }
  if (/invalid_invoice_void/i.test(message)) {
    throw new TransactionError("La factura ya no está emitida.", 409, "INVOICE_ALREADY_VOID");
  }
  throw error;
}

async function assertTransactionActor(
  transaction: Transaction,
  actor: AuthenticatedUser,
  allowed: readonly AuthRole[],
  now: number,
) {
  const result = await transaction.execute({
    sql: `
      SELECT u.id, u.login_identifier, u.role
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.user_id = ?
        AND s.revoked_at IS NULL AND s.expires_at > ?
        AND u.active = 1
    `,
    args: [actor.sessionId, actor.userId, now],
  });
  const row = result.rows[0];
  if (!row || !["ADMIN", "CASHIER"].includes(String(row.role))) {
    throw new TransactionError("La sesión expiró o fue revocada.", 401, "UNAUTHENTICATED");
  }
  const role = String(row.role) as AuthRole;
  if (!allowed.includes(role)) {
    throw new TransactionError("No tienes permiso para esta operación.", 403, "FORBIDDEN");
  }
  return {
    userId: stringValue(row.id),
    loginIdentifier: stringValue(row.login_identifier),
    role,
    sessionId: actor.sessionId,
    expiresAt: actor.expiresAt,
  } satisfies AuthenticatedUser;
}

async function withWriteTransaction<T>(
  client: Client,
  actor: AuthenticatedUser,
  allowed: readonly AuthRole[],
  now: number,
  operation: (transaction: Transaction, currentActor: AuthenticatedUser) => Promise<T>,
): Promise<T> {
  let commitWasUncertain = false;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    let transaction: Transaction | undefined;
    try {
      transaction = await client.transaction("write");
    } catch (error) {
      if (isLockConflict(error)) {
        if (attempt + 1 < MAX_ATTEMPTS) {
          await retryDelay(attempt);
          continue;
        }
        if (commitWasUncertain) {
          throw new TransactionError(
            "El resultado de la operación no pudo confirmarse. Reintenta con la misma clave.",
            503,
            "OUTCOME_UNKNOWN",
            2,
          );
        }
        throw new TransactionError(
          "La base está ocupada. Inténtalo nuevamente.",
          503,
          "WRITE_UNAVAILABLE",
          2,
        );
      }
      if (commitWasUncertain) {
        throw new TransactionError(
          "El resultado de la operación no pudo confirmarse. Reintenta con la misma clave.",
          503,
          "OUTCOME_UNKNOWN",
          2,
        );
      }
      throw mapDatabaseError(error);
    }

    try {
      const currentActor = await assertTransactionActor(
        transaction,
        actor,
        allowed,
        Date.now(),
      );
      const result = await operation(transaction, currentActor);
      try {
        await transaction.commit();
        return result;
      } catch (commitError) {
        const commitIsLockConflict = isLockConflict(commitError);
        if (!commitIsLockConflict) commitWasUncertain = true;
        try {
          await transaction.rollback();
        } catch {
          // A fresh idempotent attempt resolves whether the commit took effect.
        }
        if (attempt + 1 < MAX_ATTEMPTS) {
          await retryDelay(attempt);
          continue;
        }
        if (commitIsLockConflict && !commitWasUncertain) {
          throw new TransactionError(
            "La base está ocupada. Inténtalo nuevamente con la misma clave.",
            503,
            "WRITE_UNAVAILABLE",
            2,
          );
        }
        throw new TransactionError(
          "El resultado de la operación no pudo confirmarse. Reintenta con la misma clave.",
          503,
          "OUTCOME_UNKNOWN",
          2,
        );
      }
    } catch (error) {
      try {
        await transaction.rollback();
      } catch (rollbackError) {
        if (!isLockConflict(error)) {
          throw new AggregateError(
            [error, rollbackError],
            "Transaction failed and rollback also failed.",
          );
        }
      }
      if (isLockConflict(error)) {
        if (attempt + 1 < MAX_ATTEMPTS) {
          await retryDelay(attempt);
          continue;
        }
        throw new TransactionError(
          "La base está ocupada. Inténtalo nuevamente.",
          503,
          "WRITE_UNAVAILABLE",
          2,
        );
      }
      throw mapDatabaseError(error);
    } finally {
      transaction.close();
    }
  }
  throw new TransactionError(
    "La base está ocupada. Inténtalo nuevamente.",
    503,
    "WRITE_UNAVAILABLE",
    2,
  );
}

async function withReadTransaction<T>(
  client: Client,
  actor: AuthenticatedUser,
  allowed: readonly AuthRole[],
  operation: (transaction: Transaction, currentActor: AuthenticatedUser) => Promise<T>,
): Promise<T> {
  const transaction = await client.transaction("read");
  try {
    const currentActor = await assertTransactionActor(
      transaction,
      actor,
      allowed,
      Date.now(),
    );
    const result = await operation(transaction, currentActor);
    await transaction.commit();
    return result;
  } catch (error) {
    try {
      await transaction.rollback();
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "Transaction read failed and rollback also failed.",
      );
    }
    throw mapDatabaseError(error);
  } finally {
    transaction.close();
  }
}

function normalizeCheckout(input: CheckoutInput): CheckoutInput {
  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > MAX_RAW_LINES) {
    throw new TransactionError("El pedido no contiene una cantidad válida de líneas.", 422, "INVALID_INPUT");
  }
  if (!Number.isSafeInteger(input.discountBps) || input.discountBps < 0 || input.discountBps > 10_000) {
    throw new TransactionError("El descuento debe estar entre 0 y 10000 puntos base.", 422, "INVALID_INPUT");
  }
  if (input.expectedVatBps !== undefined && (!Number.isSafeInteger(input.expectedVatBps) || input.expectedVatBps < 0 || input.expectedVatBps > 10_000)) {
    throw new TransactionError("El IVA esperado no es válido.", 422, "INVALID_INPUT");
  }
  const itemsByProduct = new Map<
    string,
    { quantity: number; expectedUnitPriceCents: number }
  >();
  for (const item of input.items) {
    if (
      typeof item.productId !== "string" ||
      item.productId.length < 1 ||
      item.productId.length > 80 ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 10_000 ||
      !Number.isSafeInteger(item.expectedUnitPriceCents) ||
      item.expectedUnitPriceCents < 0 ||
      item.expectedUnitPriceCents > 100_000_000
    ) {
      throw new TransactionError("El producto o la cantidad no son válidos.", 422, "INVALID_INPUT");
    }
    const existing = itemsByProduct.get(item.productId);
    if (existing && existing.expectedUnitPriceCents !== item.expectedUnitPriceCents) {
      throw new TransactionError(
        "Confirma un solo precio vigente por producto.",
        422,
        "INVALID_INPUT",
      );
    }
    const quantity = (existing?.quantity ?? 0) + item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity > 10_000) {
      throw new TransactionError("La cantidad agregada supera el límite.", 422, "INVALID_INPUT");
    }
    itemsByProduct.set(item.productId, {
      quantity,
      expectedUnitPriceCents: item.expectedUnitPriceCents,
    });
  }
  if (itemsByProduct.size > MAX_LINES) {
    throw new TransactionError("El pedido supera el máximo de 100 productos distintos.", 422, "INVALID_INPUT");
  }
  if (input.customer.kind === "FICTITIOUS" && !/^DEMO-\d{6}$/.test(input.customer.ref)) {
    throw new TransactionError("El identificador ficticio no es válido.", 422, "INVALID_INPUT");
  }
  if (input.payment.method === "CASH") {
    if (
      !Number.isSafeInteger(input.payment.cashReceivedCents) ||
      input.payment.cashReceivedCents < 0 ||
      input.payment.cashReceivedCents > MAX_PAYMENT_CENTS
    ) {
      throw new TransactionError("El efectivo recibido no es válido.", 422, "INVALID_INPUT");
    }
  } else if (input.payment.method === "CARD") {
    if (!["sim_approved", "sim_rejected"].includes(input.payment.simulationToken)) {
      throw new TransactionError("El token de simulación no es válido.", 422, "INVALID_INPUT");
    }
  } else if (
    input.payment.method === "TRANSFER" &&
    !/^SIM-[A-Z0-9]{4,44}$/.test(input.payment.transferRef)
  ) {
    throw new TransactionError("La referencia ficticia no es válida.", 422, "INVALID_INPUT");
  }
  return {
    ...input,
    items: [...itemsByProduct.entries()]
      .map(([productId, item]) => ({ productId, ...item }))
      .sort((left, right) =>
        Buffer.compare(Buffer.from(left.productId), Buffer.from(right.productId)),
      ),
    customer:
      input.customer.kind === "FINAL"
        ? { kind: "FINAL" }
        : { kind: "FICTITIOUS", ref: input.customer.ref },
    payment: normalizePayment(input.payment),
  };
}

function customerSnapshot(customer: CheckoutInput["customer"]) {
  return customer.kind === "FINAL"
    ? { kind: "FINAL" as const, name: "Consumidor final", ref: null }
    : {
        kind: "FICTITIOUS" as const,
        name: `Cliente ficticio ${customer.ref}`,
        ref: customer.ref,
      };
}

function checkoutHash(input: CheckoutInput) {
  return hashCanonical({
    version: 2,
    operation: "CHECKOUT",
    items: input.items,
    discountBps: input.discountBps,
    expectedVatBps: input.expectedVatBps ?? null,
    customer: input.customer,
    payment: input.payment,
    ...(input.expressCode ? { expressCode: input.expressCode } : {}),
  });
}

function retryHash(saleId: string, payment: PaymentInput) {
  return hashCanonical({ version: 1, operation: "PAYMENT_RETRY", saleId, payment });
}

function voidHash(invoiceId: string, reason: string) {
  return hashCanonical({ version: 1, operation: "INVOICE_VOID", invoiceId, reason });
}

async function queryProductSnapshot(
  transaction: Transaction,
  items: CheckoutInput["items"],
) {
  const placeholders = items.map(() => "?").join(", ");
  const result = await transaction.execute({
    sql: `
      SELECT p.id, p.sku, p.name, p.price_cents, p.sellable, c.status AS category_status
      FROM products p
      JOIN categories c ON c.id = p.category_id
      WHERE p.id IN (${placeholders})
    `,
    args: items.map((item) => item.productId),
  });
  const products = new Map(result.rows.map((row) => [String(row.id), row]));
  if (products.size !== items.length) {
    throw new TransactionError("Uno o más productos no están disponibles.", 409, "PRODUCT_UNAVAILABLE");
  }
  for (const { productId } of items) {
    const product = products.get(productId);
    if (
      !product ||
      Number(product.sellable) !== 1 ||
      String(product.category_status) !== "ACTIVE" ||
      product.price_cents === null
    ) {
      throw new TransactionError("Uno o más productos no están disponibles.", 409, "PRODUCT_UNAVAILABLE");
    }
    const expected = items.find((item) => item.productId === productId);
    if (
      expected &&
      numberValue(product.price_cents) !== expected.expectedUnitPriceCents
    ) {
      throw new TransactionError(
        "El precio cambió desde que agregaste el producto. Actualiza el catálogo para confirmar el nuevo precio.",
        409,
        "PRICE_CHANGED",
      );
    }
  }
  const recipes = await transaction.execute({
    sql: `
      SELECT r.product_id, r.inventory_item_id, r.quantity_milli,
             i.active, i.on_hand_milli
      FROM recipe_components r
      JOIN inventory_items i ON i.id = r.inventory_item_id
      WHERE r.product_id IN (${placeholders})
      ORDER BY r.product_id, r.inventory_item_id
    `,
    args: items.map((item) => item.productId),
  });
  const byProduct = new Map<string, Row[]>();
  for (const row of recipes.rows) {
    const productId = stringValue(row.product_id);
    if (Number(row.active) !== 1) {
      throw new TransactionError("Uno o más productos no están disponibles.", 409, "PRODUCT_UNAVAILABLE");
    }
    const rows = byProduct.get(productId) ?? [];
    rows.push(row);
    byProduct.set(productId, rows);
  }
  if (items.some((item) => !byProduct.has(item.productId))) {
    throw new TransactionError("Uno o más productos no tienen receta.", 409, "PRODUCT_UNAVAILABLE");
  }
  return { products, recipes: byProduct };
}

async function loadCheckoutResult(
  transaction: Transaction,
  saleId: string,
  attemptNo: number,
): Promise<CheckoutResult> {
  const result = await transaction.execute({
    sql: `
      SELECT s.currency_code, s.gross_cents, s.discount_cents, s.taxable_cents,
             s.vat_cents, s.total_cents,
             p.id AS payment_id, p.attempt_no, p.method, p.status,
             p.decline_code, p.cash_change_cents,
             i.id AS invoice_id, i.series, i.fiscal_year,
             i.sequence_number, i.issued_at
      FROM sales s
      JOIN payments p ON p.sale_id = s.id AND p.attempt_no = ?
      LEFT JOIN invoices i ON i.id = p.approved_invoice_id
      WHERE s.id = ?
    `,
    args: [attemptNo, saleId],
  });
  const row = result.rows[0];
  if (!row) throw new Error("Committed checkout result could not be reconstructed.");
  const invoice: CheckoutResult["invoice"] =
    row.invoice_id === null
      ? null
      : {
          invoiceId: stringValue(row.invoice_id),
          series: stringValue(row.series),
          fiscalYear: numberValue(row.fiscal_year),
          sequenceNumber: numberValue(row.sequence_number),
          issuedAt: new Date(numberValue(row.issued_at)).toISOString(),
        };
  return {
    saleId,
    amounts: {
      currencyCode: stringValue(row.currency_code),
      grossCents: numberValue(row.gross_cents),
      discountCents: numberValue(row.discount_cents),
      taxableCents: numberValue(row.taxable_cents),
      vatCents: numberValue(row.vat_cents),
      totalCents: numberValue(row.total_cents),
    },
    payment: {
      paymentId: stringValue(row.payment_id),
      attemptNo: numberValue(row.attempt_no),
      status: stringValue(row.status) as "APPROVED" | "REJECTED",
      method: stringValue(row.method) as "CASH" | "CARD" | "TRANSFER",
      declineCode: row.decline_code === null ? null : stringValue(row.decline_code),
      cashChangeCents:
        row.cash_change_cents === null ? null : numberValue(row.cash_change_cents),
    },
    invoice,
  };
}

function resolvePayment(input: PaymentInput, totalCents: number) {
  if (input.method === "CASH") {
    if (input.cashReceivedCents < totalCents) {
      return {
        status: "REJECTED" as const,
        declineCode: "INSUFFICIENT_CASH",
        cashChangeCents: null,
        cashReceivedCents: input.cashReceivedCents,
        transferRef: null,
      };
    }
    return {
      status: "APPROVED" as const,
      declineCode: null,
      cashChangeCents: input.cashReceivedCents - totalCents,
      cashReceivedCents: input.cashReceivedCents,
      transferRef: null,
    };
  }
  if (input.method === "CARD") {
    return {
      status: input.simulationToken === "sim_approved" ? "APPROVED" as const : "REJECTED" as const,
      declineCode: input.simulationToken === "sim_approved" ? null : "SIM_DECLINED",
      cashChangeCents: null,
      cashReceivedCents: null,
      transferRef: null,
    };
  }
  return {
    status: "APPROVED" as const,
    declineCode: null,
    cashChangeCents: null,
    cashReceivedCents: null,
    transferRef: input.transferRef,
  };
}

async function insertPayment(
  transaction: Transaction,
  saleId: string,
  actorId: string,
  attemptNo: number,
  key: string | null,
  hash: Uint8Array | null,
  payment: PaymentInput,
  totalCents: number,
  now: number,
) {
  const decision = resolvePayment(payment, totalCents);
  let status = decision.status;
  let declineCode = decision.declineCode;
  if (payment.method === "TRANSFER" && decision.transferRef) {
    const used = await transaction.execute({
      sql: "SELECT 1 FROM payments WHERE method = 'TRANSFER' AND status = 'APPROVED' AND transfer_ref = ?",
      args: [decision.transferRef],
    });
    if (
      !decision.transferRef.startsWith("SIM-OK") ||
      used.rows.length > 0
    ) {
      status = "REJECTED";
      declineCode = "SIM_INVALID_REFERENCE";
    }
  }
  const approvedInvoiceId = status === "APPROVED" ? randomUUID() : null;
  const paymentId = randomUUID();
  await transaction.execute({
    sql: `
      INSERT INTO payments (
        id, sale_id, actor_user_id, attempt_no, retry_key, retry_hash,
        method, status, amount_cents, cash_received_cents, cash_change_cents,
        transfer_ref, decline_code, approved_invoice_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    args: [
      paymentId,
      saleId,
      actorId,
      attemptNo,
      key,
      hash,
      payment.method,
      status,
      totalCents,
      decision.cashReceivedCents,
      status === "APPROVED" ? decision.cashChangeCents : null,
      decision.transferRef,
      status === "REJECTED" ? declineCode : null,
      approvedInvoiceId,
      now,
    ],
  });
  let invoice: InvoiceRecord | null = null;
  if (approvedInvoiceId) {
    const settings = await transaction.execute({
      sql: "SELECT invoice_series FROM store_settings WHERE id = 1",
    });
    const series = stringValue(settings.rows[0]?.invoice_series);
    const fiscalYear = Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Guayaquil",
        year: "numeric",
      }).format(new Date(now)),
    );
    const currentSequence = await transaction.execute({
      sql: "SELECT last_number FROM invoice_sequences WHERE series = ? AND fiscal_year = ?",
      args: [series, fiscalYear],
    });
    if (
      currentSequence.rows[0] &&
      numberValue(currentSequence.rows[0].last_number) >= 999_999_999
    ) {
      throw new TransactionError(
        "La secuencia de facturación está agotada.",
        409,
        "INVOICE_SEQUENCE_EXHAUSTED",
      );
    }
    await transaction.execute({
      sql: `
        INSERT INTO invoice_sequences (series, fiscal_year, last_number)
        VALUES (?, ?, 1)
        ON CONFLICT(series, fiscal_year) DO UPDATE
          SET last_number = invoice_sequences.last_number + 1
      `,
      args: [series, fiscalYear],
    });
    const sequence = await transaction.execute({
      sql: "SELECT last_number FROM invoice_sequences WHERE series = ? AND fiscal_year = ?",
      args: [series, fiscalYear],
    });
    if (!sequence.rows[0]) throw new Error("Invoice sequence was not created.");
    const sequenceNumber = numberValue(sequence.rows[0].last_number);
    const sale = await transaction.execute({
      sql: `
        SELECT customer_kind, customer_name, customer_ref, currency_code,
               discount_bps, vat_bps, gross_cents, discount_cents,
               taxable_cents, vat_cents, total_cents
        FROM sales WHERE id = ?
      `,
      args: [saleId],
    });
    const snapshot = sale.rows[0];
    if (!snapshot) throw new Error("Committed sale snapshot is missing.");
    await transaction.execute({
      sql: `
        INSERT INTO invoices (
          id, sale_id, series, fiscal_year, sequence_number, issued_at,
          customer_kind, customer_name, customer_ref, currency_code,
          discount_bps, vat_bps, gross_cents, discount_cents,
          taxable_cents, vat_cents, total_cents
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        approvedInvoiceId,
        saleId,
        series,
        fiscalYear,
        sequenceNumber,
        now,
        snapshot.customer_kind,
        snapshot.customer_name,
        snapshot.customer_ref,
        snapshot.currency_code,
        snapshot.discount_bps,
        snapshot.vat_bps,
        snapshot.gross_cents,
        snapshot.discount_cents,
        snapshot.taxable_cents,
        snapshot.vat_cents,
        snapshot.total_cents,
      ],
    });
    invoice = {
      id: approvedInvoiceId,
      series,
      fiscal_year: fiscalYear,
      sequence_number: sequenceNumber,
      issued_at: now,
    };
  }
  return { paymentId, attemptNo, status, declineCode, invoice };
}

export async function checkout(
  client: Client,
  actor: AuthenticatedUser,
  rawInput: CheckoutInput,
  idempotencyKey: string,
  now = Date.now(),
): Promise<CheckoutResult> {
  assertIdempotencyKey(idempotencyKey);
  const input = normalizeCheckout(rawInput);
  const hash = checkoutHash(input);
  return withWriteTransaction(client, actor, ["ADMIN", "CASHIER"], now, async (transaction, currentActor) => {
    const existing = await transaction.execute({
      sql: "SELECT id, checkout_hash FROM sales WHERE cashier_user_id = ? AND checkout_key = ?",
      args: [currentActor.userId, idempotencyKey],
    });
    if (existing.rows[0]) {
      if (!hashesMatch(existing.rows[0].checkout_hash, hash)) {
        throw new TransactionError(
          "La clave de idempotencia ya se usó con otros datos.",
          409,
          "IDEMPOTENCY_CONFLICT",
        );
      }
      return loadCheckoutResult(transaction, stringValue(existing.rows[0].id), 1);
    }

    const { products, recipes } = await queryProductSnapshot(transaction, input.items);
    const settings = await transaction.execute({
      sql: "SELECT currency_code, vat_bps FROM store_settings WHERE id = 1",
    });
    const config = settings.rows[0];
    if (!config) throw new Error("Store settings are missing.");
    const currentVatBps = numberValue(config.vat_bps);
    if (input.expectedVatBps !== undefined && input.expectedVatBps !== currentVatBps) {
      throw new TransactionError(
        "El IVA cambió. Revisa el nuevo total antes de confirmar.",
        409,
        "VAT_CHANGED",
      );
    }
    const lines = input.items.map((item) => {
      const product = products.get(item.productId);
      if (!product) throw new Error("Validated product snapshot disappeared.");
      return {
        unitPriceCents: numberValue(product.price_cents),
        quantity: item.quantity,
      };
    });
    const calculation = calculateSale({
      lines,
      discountRateBps: input.discountBps,
      taxRateBps: currentVatBps,
    });
    if (
      calculation.subtotalCents > MAX_SALE_GROSS_CENTS ||
      calculation.totalCents > MAX_PAYMENT_CENTS
    ) {
      throw new TransactionError("El importe supera el límite permitido.", 422, "INVALID_INPUT");
    }
    const saleId = randomUUID();
    const customer = customerSnapshot(input.customer);
    await transaction.execute({
      sql: `
        INSERT INTO sales (
          id, cashier_user_id, checkout_key, checkout_hash, created_at,
          customer_kind, customer_name, customer_ref, currency_code,
          discount_bps, vat_bps, gross_cents, discount_cents,
          taxable_cents, vat_cents, total_cents
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      args: [
        saleId,
        currentActor.userId,
        idempotencyKey,
        hash,
        now,
        customer.kind,
        customer.name,
        customer.ref,
        stringValue(config.currency_code),
        input.discountBps,
        numberValue(config.vat_bps),
        calculation.subtotalCents,
        calculation.discountCents,
        calculation.taxableBaseCents,
        calculation.taxCents,
        calculation.totalCents,
      ],
    });
    for (const [index, item] of input.items.entries()) {
      const product = products.get(item.productId);
      const line = calculation.lines[index];
      if (!product || !line) throw new Error("Sale line snapshot is incomplete.");
      await transaction.execute({
        sql: `
          INSERT INTO sale_lines (
            sale_id, line_no, product_id, sku_snapshot, name_snapshot,
            quantity, unit_price_cents, gross_cents, discount_cents,
            taxable_cents, vat_cents, total_cents
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        args: [
          saleId,
          index + 1,
          item.productId,
          stringValue(product.sku),
          stringValue(product.name),
          item.quantity,
          line.unitPriceCents,
          line.subtotalCents,
          line.discountCents,
          line.taxableBaseCents,
          line.taxCents,
          line.totalCents,
        ],
      });
      for (const component of recipes.get(item.productId) ?? []) {
        const quantityMilli =
          numberValue(component.quantity_milli) * item.quantity;
        if (!Number.isSafeInteger(quantityMilli) || quantityMilli <= 0) {
          throw new TransactionError("La receta excede el límite permitido.", 422, "INVALID_INPUT");
        }
        await transaction.execute({
          sql: `
            INSERT INTO sale_consumptions
              (sale_id, line_no, inventory_item_id, quantity_milli)
            VALUES (?, ?, ?, ?)
          `,
          args: [
            saleId,
            index + 1,
            stringValue(component.inventory_item_id),
            quantityMilli,
          ],
        });
      }
    }
    if (input.expressCode) {
      const selection = JSON.stringify(input.items.map(({ productId, quantity }) => ({ productId, quantity })));
      const linked = await transaction.execute({
        sql: `UPDATE express_orders SET sale_id=?, updated_at=? WHERE code=? AND status='PENDING'
          AND sale_id IS NULL AND expires_at>? AND items_json=?
          AND EXISTS (SELECT 1 FROM express_settings WHERE id=1 AND enabled=1)`,
        args: [saleId, now, input.expressCode, now, selection],
      });
      if (linked.rowsAffected !== 1) throw new TransactionError(
        "El pedido Express venció, cambió o ya está vinculado a una venta.", 409, "EXPRESS_UNAVAILABLE",
      );
    }
    await insertPayment(
      transaction,
      saleId,
      currentActor.userId,
      1,
      null,
      null,
      input.payment,
      calculation.totalCents,
      now,
    );
    return loadCheckoutResult(transaction, saleId, 1);
  });
}

function normalizePayment(input: PaymentInput): PaymentInput {
  if (input.method === "TRANSFER") {
    return { method: "TRANSFER", transferRef: input.transferRef.trim().toUpperCase() };
  }
  return { ...input };
}

export async function retryPayment(
  client: Client,
  actor: AuthenticatedUser,
  saleId: string,
  rawPayment: PaymentInput,
  idempotencyKey: string,
  now = Date.now(),
) {
  assertIdempotencyKey(idempotencyKey);
  if (!saleId || saleId.length > 80) {
    throw new TransactionError("La venta no existe.", 404, "NOT_FOUND");
  }
  const payment = normalizePayment(rawPayment);
  const hash = retryHash(saleId, payment);
  return withWriteTransaction(client, actor, ["ADMIN", "CASHIER"], now, async (transaction, currentActor) => {
    const saleResult = await transaction.execute({
      sql: "SELECT id, cashier_user_id, total_cents FROM sales WHERE id = ?",
      args: [saleId],
    });
    const sale = saleResult.rows[0];
    if (!sale || (currentActor.role !== "ADMIN" && sale.cashier_user_id !== currentActor.userId)) {
      throw new TransactionError("La venta no existe.", 404, "NOT_FOUND");
    }
    const existing = await transaction.execute({
      sql: `
        SELECT id, retry_hash, attempt_no
        FROM payments
        WHERE sale_id = ? AND actor_user_id = ? AND retry_key = ?
      `,
      args: [saleId, currentActor.userId, idempotencyKey],
    });
    if (existing.rows[0]) {
      if (!hashesMatch(existing.rows[0].retry_hash, hash)) {
        throw new TransactionError(
          "La clave de idempotencia ya se usó con otros datos.",
          409,
          "IDEMPOTENCY_CONFLICT",
        );
      }
      return loadCheckoutResult(
        transaction,
        saleId,
        numberValue(existing.rows[0].attempt_no),
      );
    }
    const prior = await transaction.execute({
      sql: "SELECT MAX(attempt_no) AS attempt_no, MAX(status = 'APPROVED') AS approved FROM payments WHERE sale_id = ?",
      args: [saleId],
    });
    const attemptNo = numberValue(prior.rows[0]?.attempt_no ?? 0) + 1;
    if (Number(prior.rows[0]?.approved ?? 0) === 1) {
      throw new TransactionError("La venta ya tiene un pago aprobado.", 409, "SALE_ALREADY_PAID");
    }
    if (attemptNo > 1000) {
      throw new TransactionError("La venta alcanzó el límite de intentos.", 409, "ATTEMPT_LIMIT_REACHED");
    }
    await insertPayment(
      transaction,
      saleId,
      currentActor.userId,
      attemptNo,
      idempotencyKey,
      hash,
      payment,
      numberValue(sale.total_cents),
      now,
    );
    return loadCheckoutResult(transaction, saleId, attemptNo);
  });
}

export async function voidInvoice(
  client: Client,
  actor: AuthenticatedUser,
  invoiceId: string,
  rawReason: string,
  idempotencyKey: string,
  now = Date.now(),
) {
  assertIdempotencyKey(idempotencyKey);
  const reason = rawReason.normalize("NFC").trim();
  if (!reason || reason.length > 500) {
    throw new TransactionError("El motivo debe tener entre 1 y 500 caracteres.", 422, "INVALID_INPUT");
  }
  const hash = voidHash(invoiceId, reason);
  return withWriteTransaction(client, actor, ["ADMIN"], now, async (transaction, currentActor) => {
    const existing = await transaction.execute({
      sql: `
        SELECT invoice_id, void_hash, voided_at
        FROM invoice_voids WHERE actor_user_id = ? AND void_key = ?
      `,
      args: [currentActor.userId, idempotencyKey],
    });
    if (existing.rows[0]) {
      if (
        String(existing.rows[0].invoice_id) !== invoiceId ||
        !hashesMatch(existing.rows[0].void_hash, hash)
      ) {
        throw new TransactionError(
          "La clave de idempotencia ya se usó con otros datos.",
          409,
          "IDEMPOTENCY_CONFLICT",
        );
      }
      return {
        invoiceId,
        status: "VOID" as const,
        voidedAt: new Date(numberValue(existing.rows[0].voided_at)).toISOString(),
      };
    }
    const invoice = await transaction.execute({
      sql: `
        SELECT i.id, v.invoice_id AS voided_invoice_id
        FROM invoices i
        LEFT JOIN invoice_voids v ON v.invoice_id = i.id
        WHERE i.id = ?
      `,
      args: [invoiceId],
    });
    if (!invoice.rows[0]) {
      throw new TransactionError("La factura no existe.", 404, "NOT_FOUND");
    }
    if (invoice.rows[0].voided_invoice_id !== null) {
      throw new TransactionError("La factura ya está anulada.", 409, "INVOICE_ALREADY_VOID");
    }
    await transaction.execute({
      sql: `
        INSERT INTO invoice_voids
          (invoice_id, actor_user_id, void_key, void_hash, reason, voided_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [invoiceId, currentActor.userId, idempotencyKey, hash, reason, now],
    });
    await transaction.execute({
      sql: `
        INSERT INTO admin_audit
          (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
        VALUES (?, ?, 'INVOICE_VOID', 'invoice', ?, ?, ?)
      `,
      args: [
        randomUUID(),
        currentActor.userId,
        invoiceId,
        JSON.stringify({ reason }),
        now,
      ],
    });
    return {
      invoiceId,
      status: "VOID" as const,
      voidedAt: new Date(now).toISOString(),
    };
  });
}

export async function updateVatRate(
  client: Client,
  actor: AuthenticatedUser,
  vatBps: number,
  now = Date.now(),
) {
  if (!Number.isSafeInteger(vatBps) || vatBps < 0 || vatBps > 10_000) {
    throw new TransactionError("El IVA debe estar entre 0 y 10000 puntos base.", 422, "INVALID_INPUT");
  }
  return withWriteTransaction(client, actor, ["ADMIN"], now, async (transaction, currentActor) => {
    const current = await transaction.execute({
      sql: "SELECT vat_bps FROM store_settings WHERE id = 1",
    });
    if (!current.rows[0]) throw new Error("Store settings are missing.");
    const previousBps = numberValue(current.rows[0].vat_bps);
    if (previousBps !== vatBps) {
      await transaction.execute({
        sql: `
          UPDATE store_settings
          SET vat_bps = ?, updated_by = ?, updated_at = ?
          WHERE id = 1
        `,
        args: [vatBps, currentActor.userId, now],
      });
      await transaction.execute({
        sql: `
          INSERT INTO admin_audit
            (id, actor_user_id, action, entity_type, entity_id, detail_json, created_at)
          VALUES (?, ?, 'SETTINGS_CHANGE', 'store_settings', '1', ?, ?)
        `,
        args: [
          randomUUID(),
          currentActor.userId,
          JSON.stringify({ setting: "vat_bps", previousBps, vatBps }),
          now,
        ],
      });
    }
    return { vatBps };
  });
}

function encodeCursor(issuedAt: number, invoiceId: string) {
  return Buffer.from(JSON.stringify({ issuedAt, invoiceId })).toString("base64url");
}

function decodeCursor(cursor: string | null) {
  if (!cursor) return null;
  try {
    const decoded: unknown = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (
      typeof decoded === "object" &&
      decoded !== null &&
      "issuedAt" in decoded &&
      "invoiceId" in decoded &&
      Number.isSafeInteger(decoded.issuedAt) &&
      typeof decoded.invoiceId === "string" &&
      decoded.invoiceId.length > 0 &&
      decoded.invoiceId.length <= 80
    ) {
      return { issuedAt: decoded.issuedAt as number, invoiceId: decoded.invoiceId };
    }
  } catch {
    return null;
  }
  return null;
}

export async function listInvoices(
  client: Client,
  actor: AuthenticatedUser,
  { cursor, limit = 25 }: { cursor?: string | null; limit?: number } = {},
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    throw new TransactionError("El límite de página no es válido.", 400, "INVALID_REQUEST");
  }
  const decoded = decodeCursor(cursor ?? null);
  if (cursor && !decoded) {
    throw new TransactionError("El cursor no es válido.", 400, "INVALID_REQUEST");
  }
  return withReadTransaction(client, actor, ["ADMIN", "CASHIER"], async (transaction, currentActor) => {
    const args: (string | number)[] = [];
    const conditions = [];
    if (currentActor.role !== "ADMIN") {
      conditions.push("s.cashier_user_id = ?");
      args.push(currentActor.userId);
    }
    if (decoded) {
      conditions.push("(i.issued_at < ? OR (i.issued_at = ? AND i.id < ?))");
      args.push(decoded.issuedAt, decoded.issuedAt, decoded.invoiceId);
    }
    args.push(limit + 1);
    const result = await transaction.execute({
      sql: `
        SELECT i.id AS invoice_id, i.series, i.fiscal_year, i.sequence_number,
               i.issued_at, i.customer_name, i.currency_code, i.total_cents,
               p.method,
               CASE WHEN v.invoice_id IS NULL THEN 'ISSUED' ELSE 'VOID' END AS status
        FROM invoices i
        JOIN sales s ON s.id = i.sale_id
        JOIN payments p ON p.approved_invoice_id = i.id
        LEFT JOIN invoice_voids v ON v.invoice_id = i.id
        ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
        ORDER BY i.issued_at DESC, i.id DESC
        LIMIT ?
      `,
      args,
    });
    const rows = result.rows.slice(0, limit);
    const last = rows.at(-1);
    return {
      invoices: rows.map((row) => ({
        invoiceId: stringValue(row.invoice_id),
        series: stringValue(row.series),
        fiscalYear: numberValue(row.fiscal_year),
        sequenceNumber: numberValue(row.sequence_number),
        issuedAt: new Date(numberValue(row.issued_at)).toISOString(),
        customerName: stringValue(row.customer_name),
        currencyCode: stringValue(row.currency_code),
        totalCents: numberValue(row.total_cents),
        method: stringValue(row.method),
        status: stringValue(row.status),
      })),
      nextCursor:
        result.rows.length > limit && last
          ? encodeCursor(numberValue(last.issued_at), stringValue(last.invoice_id))
          : null,
    };
  });
}

export async function getInvoice(
  client: Client,
  actor: AuthenticatedUser,
  invoiceId: string,
) {
  return withReadTransaction(client, actor, ["ADMIN", "CASHIER"], async (transaction, currentActor) => {
  const result = await transaction.execute({
    sql: `
      SELECT i.*, s.cashier_user_id, p.id AS payment_id, p.method,
             p.status AS payment_status, p.cash_change_cents,
             e.turn AS express_order_number,
             v.reason AS void_reason, v.voided_at, v.actor_user_id AS void_actor
      FROM invoices i
      JOIN sales s ON s.id = i.sale_id
      JOIN payments p ON p.approved_invoice_id = i.id
      LEFT JOIN invoice_voids v ON v.invoice_id = i.id
      LEFT JOIN express_orders e ON e.sale_id = i.sale_id
      WHERE i.id = ?
    `,
    args: [invoiceId],
  });
  const row = result.rows[0];
  if (!row || (currentActor.role !== "ADMIN" && row.cashier_user_id !== currentActor.userId)) {
    throw new TransactionError("La factura no existe.", 404, "NOT_FOUND");
  }
  const lines = await transaction.execute({
    sql: `
      SELECT line_no, sku_snapshot AS sku, name_snapshot AS name,
             quantity, unit_price_cents, gross_cents, discount_cents,
             taxable_cents, vat_cents, total_cents
      FROM sale_lines WHERE sale_id = ?
      ORDER BY line_no
    `,
    args: [row.sale_id],
  });
  return {
    invoice: {
      invoiceId: stringValue(row.id),
      saleId: stringValue(row.sale_id),
      series: stringValue(row.series),
      fiscalYear: numberValue(row.fiscal_year),
      sequenceNumber: numberValue(row.sequence_number),
      expressOrderNumber: row.express_order_number === null ? null : numberValue(row.express_order_number),
      issuedAt: new Date(numberValue(row.issued_at)).toISOString(),
      status: row.voided_at === null ? "ISSUED" : "VOID",
      customer: {
        kind: stringValue(row.customer_kind),
        name: stringValue(row.customer_name),
        ref: row.customer_ref === null ? null : stringValue(row.customer_ref),
      },
      currencyCode: stringValue(row.currency_code),
      discountBps: numberValue(row.discount_bps),
      vatBps: numberValue(row.vat_bps),
      amounts: {
        grossCents: numberValue(row.gross_cents),
        discountCents: numberValue(row.discount_cents),
        taxableCents: numberValue(row.taxable_cents),
        vatCents: numberValue(row.vat_cents),
        totalCents: numberValue(row.total_cents),
      },
      payment: {
        paymentId: stringValue(row.payment_id),
        method: stringValue(row.method),
        cashChangeCents:
          row.cash_change_cents === null
            ? null
            : numberValue(row.cash_change_cents),
      },
      void: row.voided_at === null
        ? null
        : {
            reason: stringValue(row.void_reason),
            voidedAt: new Date(numberValue(row.voided_at)).toISOString(),
            actorUserId: stringValue(row.void_actor),
          },
      lines: lines.rows.map((line) => ({
        lineNo: numberValue(line.line_no),
        sku: stringValue(line.sku),
        name: stringValue(line.name),
        quantity: numberValue(line.quantity),
        unitPriceCents: numberValue(line.unit_price_cents),
        grossCents: numberValue(line.gross_cents),
        discountCents: numberValue(line.discount_cents),
        taxableCents: numberValue(line.taxable_cents),
        vatCents: numberValue(line.vat_cents),
        totalCents: numberValue(line.total_cents),
      })),
    },
  };
  });
}
