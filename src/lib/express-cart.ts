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

export function makeTicketDocument(ticket: {
  code: string; status: string; qr: string; expires: string; turn?: number | null; orderNumber?: number; payable?: boolean;
  totals: [string, string, string]; lines: {quantity: number; name: string}[];
}) {
  const escape = (value: string) => value.replace(/[&<>"]/g, character =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]!);
  const qr = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(ticket.qr) ? ticket.qr : "";
  return `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ticket Rosinelda Express</title>
<style>body{margin:1rem;font:16px system-ui;color:#241b17;background:#fff}main{max-width:25rem;margin:auto;padding:1.2rem;border:1px solid #775346;border-radius:1rem}header,figure{text-align:center}code{overflow-wrap:anywhere}img{display:block;width:224px;max-width:100%;margin:1rem auto}dl{border-top:1px dashed;padding-top:.7rem}dl div{display:flex;justify-content:space-between}dd{margin:0}</style>
<main><header><p>LA ROSINELDA EXPRESS</p><h1>${ticket.orderNumber ? `Orden #${ticket.orderNumber}` : "Tu pedido"}</h1><p>${escape(ticket.status)}</p>${ticket.turn != null ? `<p>Turno ${ticket.turn}</p>` : ""}</header>
<figure><code>${escape(ticket.code)}</code>${qr ? `<img src="${qr}" alt="QR con el código del pedido">` : ""}</figure>
<ul>${ticket.lines.map(line => `<li>${line.quantity} × ${escape(line.name)}</li>`).join("")}</ul>
<dl>${["Subtotal", "IVA", "Total"].map((label, index) => `<div><dt>${label}</dt><dd>${escape(ticket.totals[index])}</dd></div>`).join("")}</dl>
${ticket.payable !== false ? `<p>Vigencia: ${escape(ticket.expires)} (hora de Ecuador continental).</p><p>Presenta este QR en caja para pagar y activar tu turno.</p>` : ""}
<p>Este ticket no es una factura.</p></main></html>`;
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
