import { describe, expect, it } from "vitest";
import { changeQuantity, estimateCart, readCart, submissionKey, progressIndex, type CartProduct } from "@/lib/express-cart";

const a: CartProduct = { id: "copa", name: "Copa", priceCents: 275, available: true, image: null };
const b: CartProduct = { ...a, id: "waffle", priceCents: 301 };

describe("Express premium", () => {
  it("accumulates, removes and rejects unavailable items", () => {
    let cart = changeQuantity([], a, 1);
    cart = changeQuantity(cart, a, 1);
    expect(cart[0].quantity).toBe(2);
    expect(changeQuantity(cart, { ...b, available: false }, 1)).toEqual(cart);
    expect(changeQuantity(cart, a, -2)).toEqual([]);
  });

  it("preserves and validates browser data and the server's limits", () => {
    const line = (id: string, quantity: number) => ({ ...a, id, quantity });
    const restored = readCart(JSON.stringify([line("a", 10), line("b", 10), line("c", 10), line("d", 1), line("a", 1)]));
    expect(restored.map(item => item.id)).toEqual(["a", "b", "c"]);
    expect(changeQuantity(restored, b, 1)).toEqual(restored);
    expect(readCart("not json")).toEqual([]);
    expect(readCart(JSON.stringify([line("a", 0), line("b", 11)]))).toEqual([]);
    let many = Array.from({ length: 12 }, (_, i) => line(String(i), 1));
    many = changeQuantity(many, a, 1);
    expect(many).toHaveLength(12);
  });

  it("uses the shared cent-based engine and does not estimate an empty order", () => {
    const cart = changeQuantity(changeQuantity([], a, 2), b, 1);
    expect(estimateCart(cart, 1500)).toMatchObject({ subtotalCents: 851, taxCents: 128, totalCents: 979 });
    expect(estimateCart([], 1500)).toBeNull();
    expect(estimateCart(cart, -1)).toBeNull();
  });

  it("reuses an identical retry key regardless of line order but not for a changed order", () => {
    const cart = changeQuantity(changeQuantity([], a, 1), b, 1);
    const one = submissionKey(cart, undefined, () => "one");
    expect(submissionKey([...cart].reverse(), one, () => "two")).toEqual(one);
    expect(submissionKey(changeQuantity(cart, a, 1), one, () => "two").key).toBe("two");
  });

  it("does not imply progress for cancelled, expired or unknown server statuses", () => {
    expect(progressIndex("PENDING")).toBe(0);
    expect(progressIndex("READY")).toBe(3);
    expect(progressIndex("DELIVERED")).toBe(4);
    for (const status of ["EXPIRED", "CANCELLED", "UNKNOWN"]) expect(progressIndex(status)).toBe(-1);
  });
});

it("labels the saved ticket with its own quantity instead of the cleared cart", async () => {
  const { expressTrigger } = await import("@/lib/express-cart");
  const ticket = { quote: { lines: [{quantity: 1}, {quantity: 2}] } };
  expect(expressTrigger(0, ticket)).toEqual({label: "Ver ticket", count: 3, ariaLabel: "Ver ticket · 3 unidades"});
  expect(expressTrigger(1, ticket)).toEqual({label: "Ver mi pedido", count: 1, ariaLabel: "Ver mi pedido · 1 unidad"});
  expect(expressTrigger(0, undefined).count).toBe(0);
});

it("retains multiple distinct tickets, migrates the last legacy ticket once and deduplicates retries", async () => {
  const { mergeExpressHistory } = await import("@/lib/express-cart");
  let tickets = mergeExpressHistory([], {code:"old"});
  for (let i=1;i<=5;i++) tickets = mergeExpressHistory(tickets, {code:String(i)});
  expect(tickets.map(ticket=>ticket.code)).toEqual(["5","4","3","2","1","old"]);
  expect(mergeExpressHistory(tickets, {code:"3"}).map(ticket=>ticket.code)).toEqual(["3","5","4","2","1","old"]);
  expect(mergeExpressHistory(tickets).length).toBe(6);
  expect(mergeExpressHistory(Array.from({length:150},(_,i)=>({code:String(i)}))).length).toBe(30);
});

it("removes only server-confirmed expired tickets, including legacy snapshots", async () => {
  const { reconcileExpressHistory, dueExpressTickets } = await import("@/lib/express-cart");
  const tickets = [
    {code:"paid", status:"PENDING", expiresAt:10, quote:"keep me"},
    {code:"expired", status:"PENDING", expiresAt:10},
    {code:"unknown", status:"PENDING", expiresAt:10},
    {code:"active", status:"PENDING", expiresAt:30},
    {code:"delivered", status:"DELIVERED", expiresAt:5},
    {code:"old", status:"EXPIRED", expiresAt:5},
  ];
  expect(dueExpressTickets(tickets, 10)).toEqual(["paid","expired","unknown"]);
  const result = reconcileExpressHistory(tickets, [
    {code:"paid", status:"PAID", expiresAt:10, turn:4},
    {code:"expired", status:"EXPIRED", expiresAt:10},
  ]);
  expect(result.map(ticket=>ticket.code)).toEqual(["paid","unknown","active","delivered"]);
  expect(result[0]).toMatchObject({status:"PAID",quote:"keep me",turn:4});
  expect(dueExpressTickets(result, 10)).toEqual(["unknown"]);
});
