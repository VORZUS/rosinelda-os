"use client";

import { RosineldaLogo } from "@/components/brand/rosinelda-logo";

import { useEffect, useRef, useState } from "react";
import { ReceiptPrinter } from "./receipt-printer";
import { receiptPickupLabel, type InvoicePaper } from "@/lib/invoices/receipt-paper";

import { Button } from "@/components/ui/button";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form";
import { formatInvoiceNumber } from "@/lib/invoices/format-invoice-number";

type Invoice = {
  invoiceId: string;
  series: string;
  fiscalYear: number;
  sequenceNumber: number;
  expressOrderNumber?: number | null;
  issuedAt: string;
  status: string;
  customer: { name: string; ref: string | null };
  currencyCode: string;
  discountBps: number;
  vatBps: number;
  amounts: {
    grossCents: number;
    discountCents: number;
    taxableCents: number;
    vatCents: number;
    totalCents: number;
  };
  payment: { method: string; cashChangeCents: number | null };
  void: { reason: string; voidedAt: string; actorUserId: string } | null;
  lines: Array<{
    lineNo: number;
    sku: string;
    name: string;
    quantity: number;
    unitPriceCents: number;
    grossCents: number;
    discountCents: number;
    taxableCents: number;
    vatCents: number;
    totalCents: number;
  }>;
};

function formatPrice(cents: number) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}


export function InvoiceDetail({ invoiceId, canVoid }: { invoiceId: string; canVoid: boolean }) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [paper, setPaper] = useState<InvoicePaper>("58");
  const [reason, setReason] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const voidKey = useRef<{ reason: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/v1/invoices/${encodeURIComponent(invoiceId)}`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        const result = (await response.json()) as
          | { data: { invoice: Invoice } }
          | { error: { message?: string } };
        if (!response.ok || !("data" in result)) {
          throw new Error(
            ("error" in result ? result.error?.message : undefined) ??
              "No se pudo cargar la factura.",
          );
        }
        if (active) setInvoice(result.data.invoice);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "No se pudo cargar la factura.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [invoiceId, refresh]);

  async function submitVoid() {
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const normalizedReason = reason.normalize("NFC").trim();
      if (!normalizedReason || normalizedReason.length > 500) {
        throw new Error("El motivo debe tener entre 1 y 500 caracteres.");
      }
      if (voidKey.current?.reason !== normalizedReason) {
        voidKey.current = { reason: normalizedReason, key: crypto.randomUUID() };
      }
      const token = await fetchCsrfToken();
      const response = await fetch(`/api/v1/invoices/${encodeURIComponent(invoiceId)}/void`, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": token,
          "idempotency-key": voidKey.current.key,
        },
        body: JSON.stringify({ reason: normalizedReason }),
      });
      const result = (await response.json()) as { data?: { status: string }; error?: { message?: string } };
      if (!response.ok || !result.data) {
        throw new Error(result.error?.message ?? "No se pudo anular la factura.");
      }
      voidKey.current = null;
      setMessage("Factura anulada y movimientos de inventario revertidos.");
      setRefresh((value) => value + 1);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "No se pudo anular la factura.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return <p aria-live="polite" className="text-sm text-muted" role="status">Cargando comprobante…</p>;
  }
  if (!invoice) {
    return <p className="text-sm text-danger" role="alert">{error || "No se encontró la factura."}</p>;
  }

  return (
    <Card data-print-invoice={paper === "standard" || undefined} className="print:border-0 print:shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <RosineldaLogo alt="La Rosinelda" className="size-12 shrink-0 object-contain" />
        <div className="mr-auto">
          <CardTitle>
            {formatInvoiceNumber(invoice.series, invoice.fiscalYear, invoice.sequenceNumber)}
          </CardTitle>
          <p className="mt-1 text-lg font-extrabold text-primary">{receiptPickupLabel(invoice)}{invoice.expressOrderNumber != null && " · Express"}</p>
          <p className="mt-1 text-sm text-muted">
            {invoice.customer.name} · {new Date(invoice.issuedAt).toLocaleString("es-EC", { timeZone: "America/Guayaquil" })}
          </p>
          <p className={`mt-2 text-sm font-semibold ${invoice.status === "VOID" ? "text-danger" : "text-success"}`}>
            {invoice.status === "VOID" ? "Anulada" : "Emitida"}
          </p>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div aria-label="Productos de la factura" className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-focus print:overflow-visible" role="region" tabIndex={0}>
          <table className="w-full min-w-[38rem] text-left text-sm print:min-w-0">
            <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
              <tr><th className="py-2">Producto</th><th className="py-2 text-right">Cantidad</th><th className="py-2 text-right">Unitario</th><th className="py-2 text-right">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoice.lines.map((line) => (
                <tr className="print:break-inside-avoid" key={line.lineNo}>
                  <td className="py-3"><span className="font-medium">{line.name}</span><span className="block text-xs text-muted">{line.sku}</span></td>
                  <td className="py-3 text-right tabular-nums">{line.quantity}</td>
                  <td className="py-3 text-right tabular-nums">{formatPrice(line.unitPriceCents)}</td>
                  <td className="py-3 text-right tabular-nums">{formatPrice(line.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-sm text-muted">Comprobante interno de demostración · sin validez tributaria.</p>
        <dl className="ml-auto max-w-sm space-y-2 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted">Subtotal</dt><dd>{formatPrice(invoice.amounts.grossCents)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Descuento</dt><dd>−{formatPrice(invoice.amounts.discountCents)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Base imponible</dt><dd>{formatPrice(invoice.amounts.taxableCents)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">IVA ({(invoice.vatBps / 100).toFixed(2)}%)</dt><dd>{formatPrice(invoice.amounts.vatCents)}</dd></div>
          <div className="flex justify-between gap-4 border-t border-border pt-3 text-base font-bold"><dt>Total</dt><dd>{formatPrice(invoice.amounts.totalCents)}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted">Medio de pago</dt><dd>{invoice.payment.method}</dd></div>
          {invoice.payment.cashChangeCents !== null ? (
            <div className="flex justify-between gap-4"><dt className="text-muted">Vuelto</dt><dd>{formatPrice(invoice.payment.cashChangeCents)}</dd></div>
          ) : null}
        </dl>
        {invoice.void ? (
          <div className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm">
            <p className="font-semibold text-danger">Motivo de anulación</p>
            <p className="mt-1">{invoice.void.reason}</p>
          </div>
        ) : null}
        {canVoid && invoice.status === "ISSUED" ? (
          <div className="max-w-xl space-y-3 border-t border-border pt-5 print:hidden">
            <div>
              <Label htmlFor="invoice-void-reason">Motivo obligatorio de anulación</Label>
              <Input
                id="invoice-void-reason"
                maxLength={500}
                onChange={(event) => {
                  setReason(event.target.value);
                  setMessage("");
                }}
                value={reason}
              />
            </div>
            <Button disabled={submitting || reason.trim().length === 0} onClick={() => void submitVoid()} variant="danger">
              {submitting ? "Anulando…" : "Anular factura y restaurar stock"}
            </Button>
          </div>
        ) : null}
        {error ? <p className="text-sm text-danger print:hidden" role="alert">{error}</p> : null}
        {message ? <p aria-live="polite" className="text-sm text-success print:hidden" role="status">{message}</p> : null}
      </CardContent>
      <div className={paper === "standard" ? "px-5 pb-5 print:hidden" : "px-5 pb-5"}><ReceiptPrinter invoice={invoice} paper={paper} onPaper={setPaper} standard/></div>
    </Card>
  );
}
