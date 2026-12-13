"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { expressCode, expressLabels } from "@/lib/express";
import { progressIndex, steps } from "@/lib/express-cart";
import { storedTicketCode } from "./express-cart";
import { orderStatusText, useExpressStatus } from "./use-express-status";

export function ExpressTracking() {
  const [code, setCode] = useState("");
  const [current, setCurrent] = useState<{code: string; attempt: number}>();
  const [validation, setValidation] = useState("");
  const {order, error, loading} = useExpressStatus(current?.code, current?.attempt);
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


  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    edited.current = true;
    const next = code.trim().toUpperCase();
    if (!expressCode.test(next)) { setValidation("Ingresa el código de 24 caracteres del ticket."); return; }
    setValidation("");
    setCurrent(previous => ({code: next, attempt: (previous?.attempt ?? 0) + 1}));
  }

  const index = order ? progressIndex(order.status) : -1;
  const statusText = order ? orderStatusText(order.status) : "";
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
    {(validation || error) && <p role="alert" className="mt-3 text-sm">{validation || error}</p>}
    {loading && !order && <p role="status" className="mt-3 text-sm text-muted">Consultando…</p>}
    {order && <div className="mt-6 border-t border-dashed border-border pt-5">
      <div aria-live="polite" className="flex flex-wrap items-center gap-3">
        {order.orderNumber !== undefined && <strong>Orden #{order.orderNumber}</strong>}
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
