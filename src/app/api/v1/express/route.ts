import QRCode from "qrcode";
import { z } from "zod";
import { expressCode, expressItems, nextExpressStatus } from "@/lib/express";
import { errorResponse, hasValidCsrf, jsonResponse } from "@/server/auth/http";
import { AuthError } from "@/server/auth/service";
import { assertCurrentTransactionRole } from "@/server/auth/transaction-authorization";
import { authorizeCatalogAdmin, authorizePosUser, readCatalogBody } from "@/server/catalog/http";
import { createServerDatabaseClient } from "@/server/db/client";
import { createExpressOrder, findExpressOrder, findExpressOrderByNumber, getExpressSettings, publicOrder } from "@/server/express/service";
import { transactionHttpError } from "@/server/transactions/http";

const settingsSchema = z.object({ enabled: z.boolean(), ttlMinutes: z.number().int().min(5).max(120) }).strict();
const newOrder = z.object({ items: expressItems, requestKey: z.string().uuid() }).strict();
const transition = z.object({ code: z.string().regex(expressCode), from: z.enum(["PAID", "PREPARING", "READY"]) }).strict();
const missing = () => errorResponse(404, "EXPRESS_UNAVAILABLE", "El pedido no está disponible.");
const csrfFailure = () => errorResponse(403, "CSRF_REJECTED", "No se pudo validar la solicitud.");
const handleError = (error: unknown) => error instanceof AuthError
  ? errorResponse(error.status, error.code, "No se autorizó esta operación.")
  : transactionHttpError(error);

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const mode = query.get("mode");
  if (mode === "admin") {
    const access = await authorizeCatalogAdmin(request);
    if (!access.ok) return access.response;
  }
  if (mode === "pos" || mode === "queue") {
    const access = await authorizePosUser(request);
    if (!access.ok) return access.response;
  }
  try {
    const db = await createServerDatabaseClient();
    if (mode === "admin") return jsonResponse({ data: await getExpressSettings(db) });
    if (mode === "availability") {
      const settings = await getExpressSettings(db);
      if (!settings.enabled) return jsonResponse({ data: { enabled: false } });
      const { rows: [row] } = await db.execute("SELECT vat_bps FROM store_settings WHERE id=1");
      return jsonResponse({ data: { enabled: true, vatBps: Number(row?.vat_bps) } });
    }
    if (mode === "queue") {
      const orders = await db.execute("SELECT * FROM express_orders WHERE status IN ('PAID','PREPARING','READY') ORDER BY turn LIMIT 50");
      return jsonResponse({ data: orders.rows.map(row => publicOrder(row, Date.now(), true)) });
    }
    const lookup = request.headers.get("x-express-code") ?? "";
    // Sequential order numbers are accepted only behind the POS role check above.
    const row = mode === "pos" && /^[1-9][0-9]{0,15}$/.test(lookup)
      ? await findExpressOrderByNumber(db, Number(lookup))
      : await findExpressOrder(db, lookup);
    if (!row) return missing();
    const result = publicOrder(row, Date.now(), mode === "pos");
    if (mode === "pos" && (!((await getExpressSettings(db)).enabled) || row.sale_id != null || result.status !== "PENDING")) return missing();
    return jsonResponse({ data: result });
  } catch (error) { return handleError(error); }
}

export async function POST(request: Request) {
  if (!hasValidCsrf(request)) return csrfFailure();
  const reader = request.body?.getReader();
  if (!reader) return errorResponse(400, "INVALID_REQUEST", "El pedido está vacío.");
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  let input: unknown;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 8192) {
        await reader.cancel();
        return errorResponse(413, "INVALID_REQUEST", "El pedido supera el tamaño permitido.");
      }
      text += decoder.decode(value, { stream: true });
    }
    input = JSON.parse(text + decoder.decode());
  } catch {
    return errorResponse(400, "INVALID_REQUEST", "Revisa los datos del pedido.");
  }
  const body = newOrder.safeParse(input);
  if (!body.success) return errorResponse(400, "INVALID_REQUEST", "Revisa los productos y cantidades.");
  try {
    const db = await createServerDatabaseClient();
    const order = await createExpressOrder(db, body.data.items, body.data.requestKey);
    const qr = await QRCode.toDataURL(order.code, { errorCorrectionLevel: "M", width: 224, margin: 4 });
    return jsonResponse({ data: { ...order, qr } }, 201);
  } catch (error) { return handleError(error); }
}

export async function PUT(request: Request) {
  const access = await authorizeCatalogAdmin(request, true);
  if (!access.ok) return access.response;
  const body = await readCatalogBody(request, settingsSchema);
  if (!body.ok) return body.response;
  try {
    const db = await createServerDatabaseClient();
    const tx = await db.transaction("write");
    try {
      await assertCurrentTransactionRole(tx, access.actor, ["ADMIN"]);
      await tx.execute({
        sql: "UPDATE express_settings SET enabled=?, ttl_minutes=? WHERE id=1",
        args: [Number(body.data.enabled), body.data.ttlMinutes],
      });
      await tx.commit();
    } finally { tx.close(); }
    return jsonResponse({ data: body.data });
  } catch (error) { return handleError(error); }
}

export async function PATCH(request: Request) {
  const access = await authorizePosUser(request);
  if (!access.ok) return access.response;
  if (!hasValidCsrf(request)) return csrfFailure();
  const body = await readCatalogBody(request, transition);
  if (!body.ok) return body.response;
  try {
    const db = await createServerDatabaseClient();
    const tx = await db.transaction("write");
    try {
      await assertCurrentTransactionRole(tx, access.actor, ["ADMIN", "CASHIER"]);
      const status = nextExpressStatus[body.data.from];
      const updated = await tx.execute({
        sql: "UPDATE express_orders SET status=?, updated_at=? WHERE code=? AND status=?",
        args: [status, Date.now(), body.data.code, body.data.from],
      });
      if (updated.rowsAffected !== 1) return errorResponse(409, "EXPRESS_CONFLICT", "El estado cambió. Actualiza el turno.");
      await tx.commit();
      return jsonResponse({ data: { status } });
    } finally { tx.close(); }
  } catch (error) { return handleError(error); }
}
