"use client";

import { useEffect, useState, type FormEvent } from "react";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { expressLabels, nextExpressStatus, type ExpressItems } from "@/lib/express";

const endpoint = "/api/v1/express";
export type ExpressQuote = {
  vatBps: number;
  lines: (ExpressItems[number] & { name: string; unitPriceCents: number })[];
};
type QueueStatus = keyof typeof nextExpressStatus;
type Ticket = { code: string; turn: number; status: QueueStatus; quote: ExpressQuote };

export function ExpressCounter({ recover, blocked, invoiceId }: {
  blocked: boolean;
  invoiceId?: string;
  recover: (code: string, quote: ExpressQuote) => void;
}) {
  const [enabled, setEnabled] = useState(false);
  const [code, setCode] = useState("");
  const [queue, setQueue] = useState<Ticket[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    fetch(endpoint + "?mode=availability", { signal: abort.signal })
      .then(response => response.json()).then(result => setEnabled(result.data?.enabled === true)).catch(() => {});
    return () => abort.abort();
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    fetch(endpoint + "?mode=queue", { signal: abort.signal })
      .then(response => response.json()).then(result => { if (Array.isArray(result.data)) setQueue(result.data); }).catch(() => {});
    return () => abort.abort();
  }, [invoiceId]);

  async function refresh() {
    const response = await fetch(endpoint + "?mode=queue");
    const result = await response.json();
    if (!response.ok) throw new Error("No se pudieron cargar los turnos.");
    setQueue(result.data);
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Operación Express no disponible."); }
    finally { setBusy(false); }
  }

  function lookup(event: FormEvent) {
    event.preventDefault();
    if (!enabled || blocked || busy) return;
    const key = code.trim().toUpperCase();
    void run(async () => {
      const response = await fetch(endpoint + "?mode=pos", { headers: { "x-express-code": key } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Pedido no disponible.");
      recover(result.data.code, result.data.quote);
      setCode("");
      setMessage(`Orden #${result.data.orderNumber} cargada. Revisa el carrito antes de cobrar.`);
    });
  }

  if (!enabled && queue.length === 0) return null;
  return <details className="mb-4 rounded-card border border-border bg-surface p-4">
    <summary className="cursor-pointer font-semibold">Rosinelda Express</summary>
    <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={lookup}>
      <label className="grid gap-1">Número de orden, código o QR
        <input className="rounded-control border border-border p-2" autoComplete="off" placeholder="Ej. 7" value={code} onChange={event => setCode(event.target.value)} maxLength={24} required disabled={!enabled} />
      </label>
      <button className="min-h-11 rounded-control border border-border px-3" disabled={!enabled || blocked || busy}>Recuperar pedido</button>
      <button type="button" className="min-h-11 rounded-control border border-border px-3" disabled={busy} onClick={() => void run(refresh)}>Actualizar turnos</button>
    </form>
    <p role="status" className="mt-2 text-sm">{message}</p>
    <ul className="mt-2 divide-y divide-border">
      {queue.map(ticket => <li key={ticket.code} className="flex flex-wrap items-center justify-between gap-2 py-3">
        <div><strong>Turno {ticket.turn}</strong> · {expressLabels[ticket.status]}
          <p className="text-sm text-muted">{ticket.quote.lines.map(line => `${line.quantity} × ${line.name}`).join(", ")}</p>
        </div>
        <button type="button" className="min-h-11 rounded-control border border-border px-3" disabled={busy} onClick={() => void run(async () => {
          const response = await fetch(endpoint, {
            method: "PATCH", headers: { "content-type": "application/json", "x-csrf-token": await fetchCsrfToken() },
            body: JSON.stringify({ code: ticket.code, from: ticket.status }),
          });
          if (!response.ok) throw new Error("El turno cambió. Actualiza la lista.");
          await refresh();
        })}>{expressLabels[nextExpressStatus[ticket.status]]}</button>
      </li>)}
    </ul>
  </details>;
}
