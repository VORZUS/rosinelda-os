"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { expressCode, expressLabels } from "@/lib/express";
import { progressIndex, steps } from "@/lib/express-cart";
import { expressEndpoint, storedTicketCode, type OrderStatus } from "./express-cart";

const POLL_INTERVAL = 15_000;

export function ExpressTracking() {
  const [code, setCode] = useState("");
  const [current, setCurrent] = useState<{code: string; attempt: number}>();
  const [order, setOrder] = useState<OrderStatus>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const edited = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const previous = storedTicketCode();
      if (!edited.current && expressCode.test(previous)) {
        setCode(previous);
        setCurrent({code: previous, attempt: 0});
      }
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!current) return;
    const target = current.code;
    const lifecycle = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    let terminal = false;
    let loaded = false;
    function schedule() {
      clearTimeout(timer);
      if (document.visibilityState === "visible" && !terminal && !lifecycle.signal.aborted) {
        timer = setTimeout(() => void check(), POLL_INTERVAL);
      }
    }
    async function check() {
      if (active || terminal || lifecycle.signal.aborted || document.visibilityState !== "visible") return;
      active = true;
      if (!loaded) setLoading(true);
      try {
        const response = await fetch(expressEndpoint, {cache: "no-store",
          headers: {"x-express-code": target}, signal: AbortSignal.any([lifecycle.signal, AbortSignal.timeout(12_000)])});
        const result = await response.json();
        if (lifecycle.signal.aborted) return;
        if (!response.ok || result.data?.code !== target || !Object.hasOwn(expressLabels, result.data?.status)) {
          if (response.status === 404) terminal = true;
          setError(result.error?.message ?? "No se pudo verificar el estado.");
          return;
        }
        const next = result.data as OrderStatus;
        loaded = true;
        terminal = next.status === "CANCELLED" || next.status === "EXPIRED" || next.status === "DELIVERED";
        setOrder(next);
        setError("");
      } catch {
        if (!lifecycle.signal.aborted) setError("No se pudo actualizar el estado. Comprueba la conexión.");
      } finally {
        active = false;
        if (!lifecycle.signal.aborted) setLoading(false);
        schedule();
      }
    }
    function visibility() {
      if (document.visibilityState === "visible") void check();
      else clearTimeout(timer);
    }
    document.addEventListener("visibilitychange", visibility);
    void Promise.resolve().then(check);
    return () => {
      lifecycle.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [current]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    edited.current = true;
    const next = code.trim().toUpperCase();
    if (!expressCode.test(next)) { setError("Ingresa el código de 24 caracteres del ticket."); return; }
    setError("");
    setOrder(undefined);
    setLoading(true);
    setCurrent(previous => ({code: next, attempt: (previous?.attempt ?? 0) + 1}));
  }

  const index = order ? progressIndex(order.status) : -1;
  const statusText = order?.status === "READY" ? "Listo para retirar" : order ? expressLabels[order.status] : "";
  return <section className="rounded-card border border-border bg-surface p-5 sm:p-8" aria-labelledby="tracking-title">
    <header className="mb-5">
      <p className="express-kicker">LA ROSINELDA EXPRESS</p>
      <h1 id="tracking-title" className="mt-2 text-3xl font-bold">El estado de tu pedido</h1>
      <p className="mt-2 text-sm text-muted">Consulta el código de tu ticket para saber cuándo retirar tu pedido.</p>
    </header>
    <form className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end" onSubmit={submit}>
      <label className="grid min-w-0 gap-1 text-sm">Código de seguimiento
        <input autoComplete="off" autoCapitalize="characters" spellCheck={false} className="w-full rounded-control border border-border bg-background p-3 font-mono"
          value={code} onChange={event => { edited.current = true; setCode(event.target.value); }} maxLength={24}/>
      </label>
      <button className="express-button express-primary" disabled={loading}>Consultar estado</button>
    </form>
    {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
    {loading && !order && <p role="status" className="mt-3 text-sm text-muted">Consultando…</p>}
    {order && <div className="mt-6 border-t border-dashed border-border pt-5">
      <div aria-live="polite" className="flex flex-wrap items-center gap-3">
        <strong className="rounded-full border border-border px-3 py-1">{statusText}</strong>
        {order.turn != null && <span className="text-sm">Turno <strong>{order.turn}</strong></span>}
      </div>
      <p className="mt-2 break-all font-mono text-xs text-muted">{order.code}</p>
      {index >= 0 ? <ol aria-label="Progreso del pedido" className="mt-4 grid gap-2">
        {steps.map((step, i) => <li key={step} aria-current={index === i ? "step" : undefined} className={`flex items-center gap-3 rounded-control border px-3 py-2 ${i <= index ? "border-border bg-surface-muted" : "border-transparent text-muted"}`}>
          <span className="grid size-6 place-items-center rounded-full border border-border text-xs" aria-hidden="true">{i < index ? <Check size={15}/> : i + 1}</span>
          {step === "READY" ? "Listo para retirar" : expressLabels[step]}
        </li>)}
      </ol> : <p className="mt-4 text-sm text-muted">{order.status === "EXPIRED" ? "La vigencia de este pedido terminó." : "Este pedido ya no está activo."}</p>}
    </div>}
    <Link href="/catalogo" className="mt-5 inline-block text-sm font-semibold underline underline-offset-4">Volver a la carta</Link>
  </section>;
}
