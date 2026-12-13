import { createClient } from "@libsql/client";
import QRCode from "qrcode";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const { getDatabase } = vi.hoisted(() => ({getDatabase: vi.fn()}));
vi.mock("@/server/db/client", () => ({createServerDatabaseClient: getDatabase}));
// Real route, role allowlist and database queries; replace only session verification.
vi.mock("@/server/auth/next", () => ({
  requireRequestRole: async (request: Request, roles: string[]) => {
    const role = request.headers.get("x-fixture-role");
    return role && roles.includes(role)
      ? {ok: true}
      : {ok: false, response: new Response(null, {status: role ? 403 : 401})};
  },
}));
vi.mock("@/server/auth/http", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/server/auth/http")>(),
  hasValidCsrf: (request: Request) => request.headers.get("x-csrf-token") === "local-test",
}));

import { GET, POST } from "@/app/api/v1/express/route";

const db = createClient({url: ":memory:"});
const endpoint = "http://127.0.0.1/api/v1/express";
const key = "e8923424-90ef-4d1e-9c44-8c6d79f2067e";
const submit = (quantity: number, requestKey = key) => POST(new Request(endpoint, {
  method: "POST", headers: {"x-csrf-token": "local-test", "content-type": "application/json"},
  body: JSON.stringify({items: [{productId: "a", quantity}], requestKey}),
}));

beforeAll(async () => {
  // Minimal in-memory schema fixture: no project migrations and no hosted database.
  getDatabase.mockResolvedValue(db);
  await db.executeMultiple(`
    CREATE TABLE express_settings (id INTEGER PRIMARY KEY,enabled INTEGER,ttl_minutes INTEGER);
    CREATE TABLE store_settings (id INTEGER PRIMARY KEY,vat_bps INTEGER);
    CREATE TABLE express_orders (turn INTEGER PRIMARY KEY AUTOINCREMENT,code TEXT UNIQUE,request_key TEXT UNIQUE,items_json TEXT,quote_json TEXT,
       created_at INTEGER,expires_at INTEGER,updated_at INTEGER,status TEXT DEFAULT 'PENDING',sale_id TEXT);
    CREATE TABLE categories (id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE products (id TEXT PRIMARY KEY,category_id TEXT,slug TEXT,name TEXT,price_cents INTEGER,catalog_state TEXT,sellable INTEGER,source_kind TEXT);
    CREATE TABLE inventory_items (id TEXT PRIMARY KEY,active INTEGER,on_hand_milli INTEGER);
    CREATE TABLE recipe_components (product_id TEXT,inventory_item_id TEXT,quantity_milli INTEGER);
    INSERT INTO store_settings VALUES (1,1500);
    INSERT INTO express_settings VALUES (1,0,30);
    INSERT INTO categories VALUES ('copas','ACTIVE');
    INSERT INTO products VALUES ('a','copas','copa','Copa Rosinelda',300,'ACTIVE',1,'DOCUMENTED');
    INSERT INTO inventory_items VALUES ('leche',1,5000);
    INSERT INTO recipe_components VALUES ('a','leche',1000);
  `);
});
afterAll(() => db.close());

it("creates a scannable-server QR once, with authoritative totals, no inventory movement and the same code in POS", async () => {
  expect(await (await GET(new Request(endpoint + "?mode=availability"))).json()).toEqual({data:{enabled:false}});
  expect((await submit(2)).status).toBe(404);
  await db.execute("UPDATE express_settings SET enabled=1");
  expect((await submit(0)).status).toBe(400);
  expect((await submit(6)).status).toBe(409);
  const created = await submit(2);
  expect(created.status).toBe(201);
  const {data: ticket} = await created.json();
  expect(ticket).toMatchObject({status:"PENDING",turn:null,orderNumber:1,quote:{subtotalCents:600,vatCents:90,totalCents:690}});
  expect(ticket.qr).toBe(await QRCode.toDataURL(ticket.code, {errorCorrectionLevel:"M",width:224,margin:4}));
  expect(await (await submit(2)).json()).toMatchObject({data:{code:ticket.code}});
  expect((await submit(1)).status).toBe(409);
  expect((await db.execute("SELECT count(*) AS total FROM express_orders")).rows[0].total).toBe(1);
  expect((await db.execute("SELECT on_hand_milli FROM inventory_items")).rows[0].on_hand_milli).toBe(5000);
  const headers = {"x-express-code":ticket.code};
  expect(await (await GET(new Request(endpoint+"?mode=pos",{headers:{...headers,"x-fixture-role":"CASHIER"}}))).json())
    .toMatchObject({data:{code:ticket.code,orderNumber:1,quote:{totalCents:690}}});
  expect(await (await GET(new Request(endpoint,{headers}))).json())
    .toEqual({data:{code:ticket.code,status:"PENDING",turn:null,orderNumber:1,expiresAt:ticket.expiresAt}});
});

it("retains the order number after payment and does not authorize lookup by serial", async () => {
  const created = await submit(1, "13776d11-2186-4965-8093-40a72cf74027");
  const {data:{code,orderNumber}} = await created.json();
  expect(orderNumber).toBe(2);
  expect((await GET(new Request(endpoint,{headers:{"x-express-code":"2"}}))).status).toBe(404);
  await db.execute("UPDATE express_orders SET status='PAID' WHERE code=?", [code]);
  const status = await GET(new Request(endpoint,{headers:{"x-express-code":code}}));
  expect(await status.json()).toMatchObject({data:{orderNumber:2,turn:2,status:"PAID"}});
});

it("recovers an active order by number only in authenticated POS, using the canonical checkout code", async () => {
  await db.execute("UPDATE express_settings SET enabled=1");
  const created = await submit(1, "87242096-2914-4aeb-afa7-07c9294bc8d5");
  const {data: ticket} = await created.json();
  const serial = String(ticket.orderNumber);
  const lookup = (value: string, role?: string, mode = "?mode=pos") => GET(new Request(endpoint + mode, {
    headers: {"x-express-code": value, ...(role ? {"x-fixture-role": role} : {})},
  }));
  expect((await lookup(serial)).status).toBe(401);
  expect((await lookup(serial, "STUDENT")).status).toBe(403);
  expect((await lookup(serial, undefined, "")).status).toBe(404);
  for (const role of ["CASHIER", "ADMIN"]) {
    const response = await lookup(serial, role);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({data:{code:ticket.code,orderNumber:ticket.orderNumber,status:"PENDING",quote:{
      lines:[{name:"Copa Rosinelda",quantity:1}],totalCents:345,
    }}});
  }
  for (const value of ["0", "9007199254740992", "7.1", "99999999"]) {
    expect((await lookup(value, "CASHIER")).status).toBe(404);
  }
  await db.execute({sql:"UPDATE express_orders SET expires_at=0 WHERE code=?",args:[ticket.code]});
  expect((await lookup(serial, "CASHIER")).status).toBe(404);
  await db.execute({sql:"UPDATE express_orders SET expires_at=?,status='PAID' WHERE code=?",args:[ticket.expiresAt,ticket.code]});
  expect((await lookup(serial, "CASHIER")).status).toBe(404);
});
