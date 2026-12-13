"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { expressCode, expressLabels } from "@/lib/express";
import { calculateSale } from "@/lib/money";
import type { CatalogProduct } from "@/lib/catalog/schema";

const endpoint = "/api/v1/express";
const money = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });
type Order = { code: string; status: keyof typeof expressLabels; turn: number | null; qr?: string;
  quote?: { subtotalCents: number; vatCents: number; totalCents: number };
};

export function ExpressOrder({ products, trackingOnly = false }: { products: readonly CatalogProduct[]; trackingOnly?: boolean }) {
  const [enabled, setEnabled] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [vatBps, setVatBps] = useState<number>();
  const [code, setCode] = useState("");
  const [order, setOrder] = useState<Order>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestKey = useRef<{ payload: string; key: string }>(null);

  useEffect(() => {
    const abort = new AbortController();
    if (trackingOnly) return () => abort.abort();
    fetch(endpoint + "?mode=availability", { signal: abort.signal })
      .then(response => response.json()).then(result => {
        setEnabled(result.data?.enabled === true);
        setVatBps(result.data?.vatBps);
      }).catch(() => {});
    return () => abort.abort();
  }, [trackingOnly]);

  async function submit(event: FormEvent<HTMLFormElement>, track: boolean) {
    event.preventDefault();
    const targetCode = code.trim().toUpperCase();
    const items = Object.entries(counts).filter(([, quantity]) => quantity > 0)
      .map(([productId, quantity]) => ({ productId, quantity }));
    setBusy(true);
    setError("");
    try {
      let response: Response;
      if (track) {
        if (!expressCode.test(targetCode)) throw new Error("Revisa el código.");
        response = await fetch(endpoint, { headers: { "x-express-code": targetCode } });
      } else {
        const payload = JSON.stringify(items);
        if (requestKey.current?.payload !== payload) requestKey.current = { payload, key: crypto.randomUUID() };
        response = await fetch(endpoint, {
          method: "POST", headers: { "content-type": "application/json", "x-csrf-token": await fetchCsrfToken() },
          body: JSON.stringify({ items, requestKey: requestKey.current.key }),
        });
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "No se pudo consultar el pedido.");
      const next: Order = result.data;
      setOrder(previous => previous?.code === next.code ? { ...previous, ...next } : next);
      setCode(next.code);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "No se pudo consultar el pedido.");
    } finally { setBusy(false); }
  }

  if (!enabled && !trackingOnly) return null;
  const selected = products.filter(product => Number.isSafeInteger(counts[product.id]) &&
    counts[product.id] > 0 && counts[product.id] <= 10 && product.priceCents !== null);
  const estimate = vatBps !== undefined && selected.length > 0 ? calculateSale({
    lines: selected.map(product => ({ unitPriceCents: product.priceCents!, quantity: counts[product.id] })),
    discountRateBps: 0, taxRateBps: vatBps,
  }) : null;
  return <section className="rounded-card border border-border bg-surface p-5" aria-labelledby="express-title">
    <h2 id="express-title" className="text-2xl font-semibold">Rosinelda Express</h2>
    <p className="mb-4 text-sm text-muted">{trackingOnly ? "Consulta el estado con el código de tu pedido." : "Haz tu pedido anticipado y presenta el código para pagarlo en caja."}</p>
    {!trackingOnly && <details className="mb-4">
      <summary className="cursor-pointer font-semibold">Preparar un pedido</summary>
      <form onSubmit={event => void submit(event, false)} className="mt-3 grid gap-2 sm:grid-cols-2">
        {products.filter(product => product.availability === true && product.priceCents !== null).map(product =>
          <label key={product.id} className="flex items-center justify-between gap-2 rounded-control border border-border p-2">
            <span>{product.name} <small>{money.format(product.priceCents! / 100)}</small></span>
            <input aria-label={"Cantidad de " + product.name} className="w-16 rounded-control border border-border p-2" type="number" min="0" max="10" value={counts[product.id] ?? 0}
              onChange={event => setCounts({ ...counts, [product.id]: Number(event.target.value) })} />
          </label>)}
        {estimate && <p className="sm:col-span-2" aria-live="polite">Estimado · Subtotal {money.format(estimate.subtotalCents / 100)} · IVA {money.format(estimate.taxCents / 100)} · Total {money.format(estimate.totalCents / 100)}</p>}
        <button className="min-h-11 rounded-control bg-primary px-4 text-primary-foreground" disabled={busy || !estimate}>Generar pedido y QR</button>
      </form>
    </details>}
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => void submit(event, true)}>
      <label className="grid gap-1">Código de seguimiento
        <input autoComplete="off" className="max-w-full rounded-control border border-border p-2" value={code} onChange={event => setCode(event.target.value)} maxLength={24} />
      </label>
      <button className="min-h-11 rounded-control border border-border px-3" disabled={busy}>Consultar estado</button>
    </form>
    <p role="status" className="mt-3">{error}</p>
    {order && <div className="mt-3 space-y-2" aria-live="polite">
      <p>Código <strong className="break-all">{order.code}</strong> · {expressLabels[order.status]}</p>
      {order.turn !== null && <p>Turno {order.turn}</p>}
      {order.quote && <p>Estimado · Subtotal {money.format(order.quote.subtotalCents / 100)} · IVA {money.format(order.quote.vatCents / 100)} · Total {money.format(order.quote.totalCents / 100)}</p>}
      {order.qr && <Image unoptimized width={224} height={224} src={order.qr} alt="QR con el código del pedido para presentar en caja" />}
      {!trackingOnly && <a href="/pedido" className="inline-block underline underline-offset-4">Página de seguimiento</a>}
    </div>}
  </section>;
}
