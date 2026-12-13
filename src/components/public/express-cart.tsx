"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Check, IceCreamBowl, Minus, Plus, ShoppingBag, Trash2, X } from "lucide-react";
import { RosineldaLogo } from "@/components/brand/rosinelda-logo";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { expressCode } from "@/lib/express";
import { changeQuantity, estimateCart, expressTrigger, makeTicketDocument, readCart, submissionKey, type CartLine, type CartProduct, type RequestKey } from "@/lib/express-cart";

import { expressEndpoint, orderStatusText, useExpressStatus, type OrderStatus } from "./use-express-status";
const CART_KEY = "rosinelda:express:cart:v1";
const TICKET_KEY = "rosinelda:express:ticket:v1";
const HIDDEN_TICKET_KEY = "rosinelda:express:ticket-hidden:v1";
const REQUEST_KEY = "rosinelda:express:request:v1";
const money = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });
const usd = (value: number) => money.format(value / 100);
type Totals = {subtotalCents: number; vatCents: number; totalCents: number};
type Ticket = OrderStatus & {qr: string; quote: Totals & {lines: {productId: string; name: string; quantity: number; unitPriceCents: number}[]}};
type Availability = {vatBps: number};
type Pending = RequestKey & {uncertain: boolean};
const storageMemory = new Map<string, string>();

function stored(key: string) {
  if (typeof window === "undefined") return null;
  try { return sessionStorage.getItem(key) ?? storageMemory.get(key) ?? null; }
  catch { return storageMemory.get(key) ?? null; }
}

function store(key: string, value: unknown) {
  if (value === undefined || value === null) storageMemory.delete(key);
  else storageMemory.set(key, JSON.stringify(value));
  try {
    const raw = storageMemory.get(key);
    if (raw === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, raw);
  } catch { /* Fallback retains data for navigation if browser storage is unavailable. */ }
}

function parseStored<T>(key: string): T | undefined {
  try { return JSON.parse(stored(key) ?? "null") ?? undefined; }
  catch { return undefined; }
}

function isTicket(value: Ticket | undefined): value is Ticket {
  return !!(value && expressCode.test(value.code) && Number.isFinite(value.expiresAt) &&
    typeof value.qr === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value.qr) &&
    value.quote && [value.quote.subtotalCents, value.quote.vatCents, value.quote.totalCents].every(Number.isSafeInteger) &&
    Array.isArray(value.quote.lines) && value.quote.lines.every(line => typeof line?.name === "string" && Number.isSafeInteger(line.quantity)));
}

function lastTicket() {
  const value = parseStored<Ticket>(TICKET_KEY);
  return isTicket(value) ? value : undefined;
}

export function storedTicketCode() { return lastTicket()?.code ?? ""; }

type Context = { enabled: boolean; cart: CartLine[]; count: number; ticket: Ticket | undefined;
  busy: boolean; uncertain: boolean; open: () => void; change: (product: CartProduct, delta: number) => void };
const ExpressContext = createContext<Context | null>(null);

export function ExpressProvider({children}: {children: ReactNode}) {
  const [availability, setAvailability] = useState<Availability>();
  const [cart, setCart] = useState(() => readCart(stored(CART_KEY)));
  const [ticket, setTicket] = useState(lastTicket);
  const [hiddenTicket, setHiddenTicket] = useState(() => parseStored<string>(HIDDEN_TICKET_KEY));
  const [pending, setPending] = useState(() => parseStored<Pending>(REQUEST_KEY));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const cartRef = useRef(cart);
  const dialog = useRef<HTMLDialogElement>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const abort = new AbortController();
    fetch(expressEndpoint + "?mode=availability", {signal: abort.signal, cache: "no-store"})
      .then(response => response.ok ? response.json() : undefined)
      .then(result => {
        const data = result?.data;
        if (data?.enabled === true && Number.isInteger(data.vatBps) && data.vatBps >= 0 && data.vatBps <= 10_000) {
          setAvailability({vatBps: data.vatBps});
        }
      }).catch(() => {});
    return () => abort.abort();
  }, []);

  const visibleTicket = ticket?.code === hiddenTicket ? undefined : ticket;
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const trigger = expressTrigger(count, visibleTicket);
  const estimate = availability ? estimateCart(cart, availability.vatBps) : null;

  function open() {
    if (dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      setDrawerOpen(true);
    }
  }

  function change(product: CartProduct, delta: number) {
    if (!availability || inFlight.current || pending?.uncertain) return;
    const current = cartRef.current;
    const next = changeQuantity(current, product, delta);
    if (next === current) return setAnnouncement("No se puede aumentar más la cantidad de este pedido.");
    cartRef.current = next;
    store(CART_KEY, next);
    setCart(next);
    setError("");
    const quantity = next.find(item => item.id === product.id)?.quantity ?? 0;
    setAnnouncement(quantity ? `${product.name}: ${quantity} en el pedido.` : `${product.name} se quitó del pedido.`);
  }

  async function submit() {
    if (!availability || !estimate || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const key = submissionKey(cartRef.current, pending, () => crypto.randomUUID());
      const csrf = await fetchCsrfToken();
      const attempt = {...key, uncertain: true};
      setPending(attempt);
      store(REQUEST_KEY, attempt);
      const response = await fetch(expressEndpoint, {
        method: "POST", headers: {"content-type": "application/json", "x-csrf-token": csrf},
        body: JSON.stringify({items: JSON.parse(key.payload), requestKey: key.key}),
        signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json();
      if (!response.ok) {
        // A definitive client-side rejection permits editing; an interrupted/5xx response must retry the same key.
        if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
          const rejected = {...key, uncertain: false};
          setPending(rejected);
          store(REQUEST_KEY, rejected);
        }
        if (result.error?.code === "EXPRESS_DISABLED") setAvailability(undefined);
        throw new Error(result.error?.message ?? "No se pudo generar el pedido.");
      }
      if (!isTicket(result.data)) throw new Error("No llegó el ticket completo. Reintenta el mismo pedido.");
      const next = result.data;
      store(TICKET_KEY, next);
      store(HIDDEN_TICKET_KEY, undefined);
      setHiddenTicket(undefined);
      store(CART_KEY, []);
      store(REQUEST_KEY, undefined);
      cartRef.current = [];
      setTicket(next);
      setCart([]);
      setPending(undefined);
      setAnnouncement("Ticket generado. Presenta el código en caja.");
    } catch (failure) {
      setError(failure instanceof DOMException && failure.name === "TimeoutError"
        ? "No se pudo confirmar la respuesta. Reintenta el mismo pedido."
        : failure instanceof Error ? failure.message : "No se pudo generar el pedido. Reintenta.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return <ExpressContext.Provider value={{enabled: !!availability, cart, count, ticket: visibleTicket, busy, uncertain: !!pending?.uncertain, open, change}}>
    {children}
    {availability && <>
      <p role="status" aria-live="polite" className="sr-only">{announcement}</p>
      {(count > 0 || visibleTicket) && <div className="express-mobile-wrap">
        <div className="express-mobile-bar">
          <div className="min-w-0"><strong>{`${trigger.count} ${trigger.count === 1 ? "unidad" : "unidades"}`}</strong>
            {estimate && <small className="block text-muted">{usd(estimate.totalCents)} estimado</small>}</div>
          <button type="button" className="express-button express-primary" aria-haspopup="dialog" onClick={open}>{trigger.label}</button>
        </div>
      </div>}
      <dialog className="express-drawer" ref={dialog} onClose={() => setDrawerOpen(false)} aria-labelledby="express-drawer-title" onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="express-drawer-content">
          <header className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-7">
            <div><p className="express-kicker">LA ROSINELDA EXPRESS</p><h2 id="express-drawer-title" className="text-2xl font-bold">Mi pedido</h2></div>
            <button type="button" className="express-button express-icon" aria-label="Cerrar pedido" onClick={() => dialog.current?.close()}><X aria-hidden="true" size={20}/></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7">
            {visibleTicket && count === 0 ? <DigitalTicket key={visibleTicket.code} order={visibleTicket} active={drawerOpen} onNew={() => {
              store(HIDDEN_TICKET_KEY, visibleTicket.code);
              setHiddenTicket(visibleTicket.code);
              setError("");
              dialog.current?.close();
            }} /> : cart.length === 0 ? <div className="py-12 text-center text-muted">
              <ShoppingBag className="mx-auto mb-4" aria-hidden="true"/>
              <p>Tu carrito está vacío. Elige algo rico en la carta.</p>
              <button type="button" className="express-button mt-4" onClick={() => dialog.current?.close()}>Seguir explorando</button>
            </div> : <ul className="divide-y divide-border">
              {cart.map(line => <li key={line.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 py-4 sm:gap-3">
                <CartThumbnail image={line.image}/>
                <div className="min-w-0">
                  <p className="break-words font-bold">{line.name}</p><p className="text-xs text-muted">{usd(line.priceCents)} c/u</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <button type="button" disabled={busy || pending?.uncertain} className="express-button express-icon" aria-label={`Restar ${line.name}`} onClick={() => change(line, -1)}><Minus size={14} aria-hidden="true"/></button>
                    <span className="min-w-5 text-center tabular-nums">{line.quantity}</span>
                    <button type="button" disabled={busy || pending?.uncertain || line.quantity >= 10 || count >= 30} className="express-button express-icon" aria-label={`Sumar ${line.name}`} onClick={() => change(line, 1)}><Plus size={14} aria-hidden="true"/></button>
                  </div>
                </div>
                <div className="grid justify-items-end gap-2">
                  <strong className="text-sm tabular-nums">{usd(line.priceCents * line.quantity)}</strong>
                  <button type="button" disabled={busy || pending?.uncertain} className="express-button express-icon" aria-label={`Quitar ${line.name}`} onClick={() => change(line, -line.quantity)}><Trash2 size={15} aria-hidden="true"/></button>
                </div>
              </li>)}
            </ul>}
          </div>
          {count > 0 && <footer className="express-checkout shrink-0 space-y-2 border-t border-border px-5 pt-3 sm:px-7">
            {estimate && <PriceBreakdown totals={{subtotalCents: estimate.subtotalCents, vatCents: estimate.taxCents, totalCents: estimate.totalCents}} estimated/>}
            {pending?.uncertain && <p className="text-xs text-muted">Para no imprimir un pedido duplicado, confirma primero el intento anterior.</p>}
            {error && <p role="alert" className="text-sm">{error}</p>}
            <button type="button" className="express-button express-primary w-full" disabled={busy || !estimate} onClick={() => void submit()}>{busy ? "Generando…" : pending?.uncertain ? "Reintentar el mismo pedido" : "Generar pedido y QR"}</button>
            <p className="text-center text-xs text-muted">No se cobra aquí. Verifica el total en caja.</p>
          </footer>}
        </div>
      </dialog>
    </>}
  </ExpressContext.Provider>;
}

export function ExpressCartTrigger() {
  const state = useContext(ExpressContext);
  if (!state?.enabled) return null;
  const trigger = expressTrigger(state.count, state.ticket);
  return <button type="button" onClick={state.open} aria-haspopup="dialog" aria-label={trigger.ariaLabel} title={trigger.ariaLabel} className="express-button express-icon express-desktop-cart">
    <ShoppingBag size={19} aria-hidden="true"/><span className="express-cart-count">{trigger.count}</span>
  </button>;
}

export function ExpressAdd({product}: {product: CartProduct}) {
  const state = useContext(ExpressContext);
  if (!state?.enabled) return null;
  if (!product.available) return <p className="mt-3 text-xs text-muted">No disponible para Express</p>;
  const count = state.cart.find(item => item.id === product.id)?.quantity ?? 0;
  return <div className="express-add mt-3 flex flex-wrap items-center gap-1.5">
    {count === 0 ? <button type="button" aria-label={`Añadir ${product.name} al pedido`} disabled={state.busy || state.uncertain || state.count >= 30 || state.cart.length >= 12} className="express-button express-primary" onClick={() => state.change(product, 1)}>
      <Plus size={16} aria-hidden="true"/> Añadir al pedido
    </button> : <>
      <button type="button" className="express-button express-icon" disabled={state.busy || state.uncertain} aria-label={`Restar ${product.name}`} onClick={() => state.change(product, -1)}><Minus size={16} aria-hidden="true"/></button>
      <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-1 text-xs font-bold"><Check size={14} aria-hidden="true"/> {count} en pedido</span>
      <button type="button" className="express-button express-icon" disabled={state.busy || state.uncertain || count >= 10 || state.count >= 30} aria-label={`Sumar ${product.name}`} onClick={() => state.change(product, 1)}><Plus size={16} aria-hidden="true"/></button>
      <button type="button" className="express-button express-icon" disabled={state.busy || state.uncertain} aria-label={`Quitar ${product.name}`} onClick={() => state.change(product, -count)}><Trash2 size={14} aria-hidden="true"/></button>
    </>}
  </div>;
}

function CartThumbnail({image}: {image: string | null}) {
  const [failed, setFailed] = useState<string | null>(null);
  return image && failed !== image
    ? <Image src={image} width={48} height={48} alt="" unoptimized onError={() => setFailed(image)} className="size-12 rounded-control object-cover"/>
    : <span className="grid size-12 place-items-center rounded-control bg-surface-muted"><IceCreamBowl aria-hidden="true" size={18}/></span>;
}

function PriceBreakdown({totals, estimated}: {totals: Totals; estimated?: boolean}) {
  return <dl className="space-y-1 text-sm tabular-nums">
    <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{usd(totals.subtotalCents)}</dd></div>
    <div className="flex justify-between gap-3"><dt>IVA</dt><dd>{usd(totals.vatCents)}</dd></div>
    <div className="flex justify-between gap-3 font-bold"><dt>{estimated ? "Total estimado" : "Total"}</dt><dd>{usd(totals.totalCents)}</dd></div>
  </dl>;
}

function DigitalTicket({order, active, onNew}: {order: Ticket; active: boolean; onNew: () => void}) {
  const {order: live, loading, error} = useExpressStatus(active ? order.code : undefined);
  const current = live ?? order;
  const orderNumber = live?.orderNumber ?? order.orderNumber;
  const units = order.quote.lines.reduce((total, line) => total + line.quantity, 0);
  const pending = current.status === "PENDING";
  const [now, setNow] = useState(() => Date.now());
  const [copy, setCopy] = useState("");
  useEffect(() => {
    if (!active || !pending) return;
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [active, pending]);
  const remaining = Math.max(0, Math.ceil((current.expiresAt - now) / 1000));
  const showPayment = pending && remaining > 0;
  const status = pending && !remaining ? "Vigencia por confirmar" : orderStatusText(current.status);
  return <section className="express-ticket rounded-card border border-border bg-surface p-4 sm:p-6">
    <header className="flex items-center gap-3">
      <RosineldaLogo className="size-10 shrink-0 object-contain"/>
      <div className="min-w-0">
        <p className="express-kicker">TICKET DIGITAL · ROSINELDA EXPRESS</p>
        <h3 className="text-xl font-bold">{orderNumber ? `Orden #${orderNumber}` : "Tu pedido"}</h3>
      </div>
    </header>
    <div className="mt-3 rounded-control border border-border bg-surface-muted px-3 py-2" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="font-bold">{status}</p>
        <p className="text-sm tabular-nums">{units} {units === 1 ? "unidad" : "unidades"} · <strong>{usd(order.quote.totalCents)}</strong></p>
      </div>
      {current.turn != null && <p className="text-lg font-bold">Turno {current.turn}</p>}
      {error ? <p className="text-xs text-muted">No se pudo actualizar el estado. Mostrando el último conocido.</p>
        : loading && !live ? <p className="text-xs text-muted">Actualizando estado…</p> : null}
    </div>
    <details className="express-ticket-details mt-3">
      <summary className="express-button w-full list-none [&::-webkit-details-marker]:hidden"><span className="express-show-details">Ver detalle{showPayment ? " y QR" : ""}</span><span className="express-hide-details">Ocultar detalle</span></summary>
    <div className="my-3 space-y-1 border-y border-dashed border-border py-3">
      <p className="text-xs text-muted">{showPayment ? "Código para caja" : "Código del pedido"}</p>
      <p className="break-all font-mono text-sm font-bold tracking-wide">{order.code}</p>
      {showPayment && <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Image unoptimized alt="QR con el código del pedido" width={224} height={224} src={order.qr} className="express-qr w-40 shrink-0"/>
        <div className="min-w-28 flex-1">
          <p className="text-sm font-semibold">{`Vence en ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`}</p>
          <p className="text-xs text-muted">Dicta el código o presenta el QR en caja para pagar.</p>
        </div>
      </div>}
    </div>
    <ul className="mb-3 space-y-1 text-sm">
      {order.quote.lines.map(line => <li key={line.productId}>{line.quantity} × {line.name}</li>)}
    </ul>
    <PriceBreakdown totals={order.quote}/>
    <div className="express-ticket-actions mt-4 flex flex-wrap gap-2 border-t border-dashed border-border pt-4">
      <button type="button" className="express-button" title="Descargar una copia para guardar o imprimir" onClick={() => {
        const html = makeTicketDocument({
          code: order.code, status, turn: current.turn, orderNumber, payable: showPayment, qr: showPayment ? order.qr : "", lines: order.quote.lines,
          expires: new Intl.DateTimeFormat("es-EC", {dateStyle: "short", timeStyle: "short", timeZone: "America/Guayaquil"}).format(order.expiresAt),
          totals: [usd(order.quote.subtotalCents), usd(order.quote.vatCents), usd(order.quote.totalCents)],
        });
        const link = document.createElement("a");
        const url = URL.createObjectURL(new Blob([html], {type: "text/html;charset=utf-8"}));
        link.href = url;
        link.download = `rosinelda-ticket-${order.code}.html`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      }}>Guardar ticket</button>
      {showPayment && <a className="express-button" download={`rosinelda-${order.code}.png`} href={order.qr}>Descargar QR</a>}
      <button type="button" className="express-button" onClick={async () => {
        try { await navigator.clipboard.writeText(order.code); setCopy("Código copiado."); }
        catch { setCopy("No se pudo copiar. Selecciona el código del ticket."); }
      }}>Copiar código</button>
      <Link className="express-button express-primary" href="/pedido">Consultar seguimiento</Link>
      <button type="button" className="express-button" onClick={onNew}>Nuevo pedido</button>
      <span className="w-full text-xs text-muted" role="status">{copy}</span>
    </div>
    </details>
  </section>;
}
