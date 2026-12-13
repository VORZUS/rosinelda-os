import { calculateSale } from "@/lib/money";
import { expressItems, type ExpressItems } from "@/lib/express";

export type CartProduct = {id: string; name: string; priceCents: number; available: boolean; image: string | null};
export type CartLine = CartProduct & {quantity: number};
export type RequestKey = {payload: string; key: string};

export function orderItems(cart: readonly CartLine[]) {
  return expressItems.safeParse(cart.map(({id, quantity}) => ({productId: id, quantity}))
    .sort((a, b) => a.productId.localeCompare(b.productId)));
}

export function changeQuantity(cart: CartLine[], product: CartProduct, delta: number): CartLine[] {
  if (!Number.isSafeInteger(delta) || delta === 0 || (delta > 0 && !product.available)) return cart;
  const previous = cart.find(line => line.id === product.id);
  const quantity = (previous?.quantity ?? 0) + delta;
  const next = quantity <= 0 ? cart.filter(line => line.id !== product.id)
    : previous ? cart.map(line => line.id === product.id ? { ...product, quantity } : line)
    : [...cart, { ...product, quantity }];
  return next.length === 0 || orderItems(next).success ? next : cart;
}

export function readCart(raw: string | null): CartLine[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return [];
    let result: CartLine[] = [];
    for (const row of parsed.slice(0, 30)) {
      if (!row || typeof row !== "object" || typeof row.id !== "string" || typeof row.name !== "string" ||
        row.name.length > 200 || !Number.isSafeInteger(row.priceCents) || row.priceCents < 0 ||
        result.some(line => line.id === row.id)) continue;
      const item: CartProduct = { id: row.id, name: row.name, priceCents: row.priceCents, available: true,
        image: typeof row.image === "string" && /^\/(?!\/)(?:api\/|media\/)/.test(row.image) ? row.image : null };
      result = changeQuantity(result, item, row.quantity);
    }
    return result;
  } catch { return []; }
}

export function estimateCart(cart: CartLine[], vat: number) {
  if (!orderItems(cart).success || cart.some(row => !row.available)) return null;
  try {
    return calculateSale({ lines: cart.map(line => ({unitPriceCents: line.priceCents, quantity: line.quantity})), taxRateBps: vat, discountRateBps: 0 });
  } catch { return null; }
}

export function submissionKey(cart: CartLine[], previous: RequestKey | undefined, fresh: () => string): RequestKey {
  const parsed = orderItems(cart);
  if (!parsed.success) throw new Error("Revisa los productos y cantidades.");
  const payload = JSON.stringify(parsed.data satisfies ExpressItems);
  return previous?.payload === payload ? previous : {payload, key: fresh()};
}

export const steps = ["PENDING", "PAID", "PREPARING", "READY", "DELIVERED"] as const;
export function progressIndex(status: string) {
  return steps.findIndex(step => step === status);
}

export function expressTrigger(cartCount: number, ticket?: {quote: {lines: {quantity: number}[]}}) {
  const count = cartCount || ticket?.quote.lines.reduce((sum, line) => sum + line.quantity, 0) || 0;
  const label = cartCount === 0 && ticket ? "Ver ticket" : "Ver mi pedido";
  return {label, count, ariaLabel: `${label} · ${count} ${count === 1 ? "unidad" : "unidades"}`};
}

export function mergeExpressHistory<T extends {code: string}>(tickets: readonly T[], newest?: T): T[] {
  const seen = new Set<string>();
  return (newest ? [newest, ...tickets] : tickets).filter(ticket => {
    if (seen.size >= 30 || seen.has(ticket.code)) return false;
    seen.add(ticket.code);
    return true;
  });
}

type TicketStatus = {code: string; status: string; expiresAt: number; orderNumber?: number; turn?: number | null};

export function dueExpressTickets(tickets: readonly TicketStatus[], now: number) {
  return tickets.filter(ticket => ticket.status === "PENDING" && ticket.expiresAt <= now).map(ticket => ticket.code);
}

export function reconcileExpressHistory<T extends TicketStatus>(tickets: readonly T[], updates: readonly TicketStatus[]): readonly T[] {
  const byCode = new Map(updates.map(update => [update.code, update]));
  let changed = false;
  const next = tickets.flatMap(ticket => {
    const update = byCode.get(ticket.code);
    if (ticket.status === "EXPIRED" || update?.status === "EXPIRED") {
      changed = true;
      return [];
    }
    if (!update || (ticket.status === update.status && ticket.expiresAt === update.expiresAt &&
      ticket.orderNumber === update.orderNumber && ticket.turn === update.turn)) return [ticket];
    changed = true;
    return [{...ticket, ...update}];
  });
  return changed ? next : tickets;
}
