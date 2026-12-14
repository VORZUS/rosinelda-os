"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatInvoiceNumber } from "@/lib/invoices/format-invoice-number";

type InvoiceSummary = {
  invoiceId: string;
  series: string;
  fiscalYear: number;
  sequenceNumber: number;
  issuedAt: string;
  customerName: string;
  currencyCode: string;
  totalCents: number;
  method: string;
  status: string;
};
type PageResult = {
  invoices: InvoiceSummary[];
  nextCursor: string | null;
};

function formatPrice(cents: number) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function InvoiceHistory({ initial }: { initial: PageResult }) {
  const [invoices, setInvoices] = useState<InvoiceSummary[]>(initial.invoices);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceStatus, setInvoiceStatus] = useState("ISSUED");
  const visibleInvoices = invoices.filter(invoice => (!invoiceStatus || invoice.status === invoiceStatus) &&
    formatInvoiceNumber(invoice.series, invoice.fiscalYear, invoice.sequenceNumber).includes(invoiceSearch.trim()));
  const [cursor, setCursor] = useState<string | null>(initial.nextCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadPage(nextCursor?: string | null, append = false) {
    setLoading(true);
    setError("");
    try {
      const query = nextCursor ? `?cursor=${encodeURIComponent(nextCursor)}` : "";
      const response = await fetch(`/api/v1/invoices${query}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const result = (await response.json()) as
        | { data: PageResult }
        | { error: { message?: string } };
      if (!response.ok || !("data" in result)) {
        throw new Error(
          ("error" in result ? result.error?.message : undefined) ??
            "No se pudo cargar el historial.",
        );
      }
      setInvoices((current) =>
        append ? [...current, ...result.data.invoices] : result.data.invoices,
      );
      setCursor(result.data.nextCursor);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el historial.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Facturas y ventas aprobadas</CardTitle>
        <p className="text-sm text-muted">Comprobantes internos de demostración, sin validez tributaria. Para revisar el historial, selecciona Anuladas o Todas.</p>
      </CardHeader>
      <CardContent>
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-sm">Número en facturas cargadas<input className="mt-1 block min-h-11 rounded-control border border-border bg-surface px-3" type="search" value={invoiceSearch} onChange={event => setInvoiceSearch(event.target.value)} /></label>
          <label className="text-sm">Estado<select className="mt-1 block min-h-11 rounded-control border border-border bg-surface px-3" value={invoiceStatus} onChange={event => setInvoiceStatus(event.target.value)}><option value="ISSUED">Emitidas</option><option value="VOID">Anuladas</option><option value="">Todas</option></select></label>
        </div>
        {error ? <p className="mb-4 text-sm text-danger" role="alert">{error}</p> : null}
        {loading && invoices.length === 0 ? (
          <p aria-live="polite" className="py-8 text-sm text-muted" role="status">Cargando facturas…</p>
        ) : invoices.length === 0 ? (
          <p className="rounded-control border border-dashed border-border p-8 text-center text-sm text-muted">
            Todavía no hay facturas aprobadas.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-left text-sm">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-3 pr-4">Comprobante</th>
                  <th className="py-3 pr-4">Fecha</th>
                  <th className="py-3 pr-4">Cliente</th>
                  <th className="py-3 pr-4">Pago</th>
                  <th className="py-3 pr-4 text-right">Total</th>
                  <th className="py-3 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visibleInvoices.length === 0 && <tr><td className="py-6" colSpan={6}>{invoiceStatus === "ISSUED" && !invoiceSearch.trim() ? "No hay facturas vigentes en las páginas cargadas." : "Ningún comprobante coincide en las páginas cargadas."}</td></tr>}
                {visibleInvoices.map((invoice) => (
                  <tr key={invoice.invoiceId}>
                    <td className="py-3 pr-4">
                      <Link
                        className="font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
                        href={`/invoices/${encodeURIComponent(invoice.invoiceId)}`}
                      >
                        {formatInvoiceNumber(invoice.series, invoice.fiscalYear, invoice.sequenceNumber)}
                      </Link>
                    </td>
                    <td className="py-3 pr-4 text-muted">
                      {new Date(invoice.issuedAt).toLocaleString("es-EC", { timeZone: "America/Guayaquil" })}
                    </td>
                    <td className="py-3 pr-4">{invoice.customerName}</td>
                    <td className="py-3 pr-4">{invoice.method}</td>
                    <td className="py-3 pr-4 text-right tabular-nums">{formatPrice(invoice.totalCents)}</td>
                    <td className="py-3 text-right">{invoice.status === "VOID" ? "Anulada" : "Emitida"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {cursor ? (
          <div className="mt-4">
            <Button disabled={loading} onClick={() => void loadPage(cursor, true)} variant="secondary">
              {loading ? "Cargando…" : "Cargar más"}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
