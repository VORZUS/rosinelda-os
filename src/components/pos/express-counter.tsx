"use client";

import { useEffect, useState, type FormEvent } from "react";
import { BellRing, Check, ChevronDown, ChefHat, Clock3, RefreshCw, Ticket as TicketIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { expressLabels, nextExpressStatus, type ExpressItems } from "@/lib/express";

const endpoint = "/api/v1/express";
export type ExpressQuote = {
  vatBps: number;
  lines: (ExpressItems[number] & { name: string; unitPriceCents: number })[];
};
type QueueStatus = keyof typeof nextExpressStatus;
const lanes = [
  {status: "PAID", title: "Por preparar", action: "Empezar preparación", icon: Clock3, tone: "bg-caution-soft text-primary"},
  {status: "PREPARING", title: "En preparación", action: "Marcar listo para retirar", icon: ChefHat, tone: "bg-surface-muted text-primary"},
  {status: "READY", title: "Listo para retirar", action: "Marcar entregado", icon: BellRing, tone: "bg-success/10 text-success"},
] as const;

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
  return <details className="group mb-4 overflow-hidden rounded-card border border-border bg-surface">
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 bg-surface-muted/60 px-4 py-3 [&::-webkit-details-marker]:hidden">
      <span className="grid size-9 shrink-0 place-items-center rounded-control bg-primary text-primary-foreground"><TicketIcon size={19} aria-hidden="true"/></span>
      <span className="min-w-0 flex-1"><strong className="block text-primary">Rosinelda Express</strong><span className="block text-xs text-muted">Pedidos web · preparación y entrega</span></span>
      <span className="shrink-0 rounded-full border border-border bg-surface px-2 py-1 text-xs font-bold">{queue.length} {queue.length === 1 ? "orden" : "órdenes"}</span>
      <ChevronDown aria-hidden="true" size={16} className="shrink-0 group-open:rotate-180"/>
    </summary>
    <div className="space-y-4 p-4">
      <form className="flex flex-wrap items-end gap-2" onSubmit={lookup}>
        <label className="grid min-w-40 flex-1 gap-1 text-sm font-semibold sm:max-w-xs">Número de orden, código o QR
          <input className="min-h-11 rounded-control border border-border px-3 font-normal" autoComplete="off" placeholder="Ej. 58" value={code} onChange={event => setCode(event.target.value)} maxLength={24} required disabled={!enabled} />
        </label>
        <Button type="submit" disabled={!enabled || blocked || busy}>Recuperar pedido</Button>
        <Button variant="outline" disabled={busy} onClick={() => void run(refresh)}><RefreshCw aria-hidden="true" size={16}/> Actualizar turnos</Button>
      </form>
      <p role="status" className={message ? "rounded-control bg-surface-muted px-3 py-2 text-sm" : "sr-only"}>{message}</p>
      <div className="grid gap-3 md:grid-cols-3">
        {lanes.map(({status, title, action, icon: Icon, tone}) => {
          const tickets = queue.filter(ticket => ticket.status === status);
          return <section key={status} className="min-w-0 overflow-hidden rounded-control border border-border" aria-labelledby={`express-queue-${status}`}>
            <header className={`flex min-h-12 items-center gap-2 px-3 py-2 ${tone}`}>
              <Icon aria-hidden="true" size={17} className="shrink-0"/>
              <h3 className="flex-1 text-sm font-bold" id={`express-queue-${status}`}>{title}</h3>
              <span className="rounded-full border border-current px-2 py-0.5 text-xs font-bold">{tickets.length}</span>
            </header>
            {tickets.length === 0 ? <p className="px-3 py-3 text-xs text-muted">Sin pedidos en esta etapa.</p> : (
              <ul className="max-h-72 space-y-2 overflow-y-auto p-2">
                {tickets.map(ticket => <li key={ticket.code} className="rounded-control border border-border bg-surface p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <strong className="text-lg font-extrabold text-primary">Orden #{ticket.turn}</strong>
                    {status === "PAID" && <span className="text-xs font-bold text-success">Pagado</span>}
                  </div>
                  <p className="mt-1 break-words text-sm text-muted">{ticket.quote.lines.map(line => `${line.quantity} × ${line.name}`).join(", ")}</p>
                  <Button className="mt-3 w-full whitespace-normal" variant={status === "READY" ? "primary" : "secondary"} size="sm"
                    aria-label={`${action}: orden ${ticket.turn}`} disabled={busy} onClick={() => void run(async () => {
                      const next = nextExpressStatus[ticket.status];
                      const response = await fetch(endpoint, {
                        method: "PATCH", headers: { "content-type": "application/json", "x-csrf-token": await fetchCsrfToken() },
                        body: JSON.stringify({ code: ticket.code, from: ticket.status }),
                      });
                      if (!response.ok) throw new Error("El turno cambió. Actualiza la lista.");
                      await refresh();
                      setMessage(`Orden #${ticket.turn} · ${next === "READY" ? "Listo para retirar" : expressLabels[next]}.`);
                    })}>{status === "READY" && <Check aria-hidden="true" size={16}/>} {action}</Button>
                </li>)}
              </ul>
            )}
          </section>;
        })}
      </div>
    </div>
  </details>;
}
