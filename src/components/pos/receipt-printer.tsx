"use client";

import { useId, useRef } from "react";
import { Printer } from "lucide-react";
import { RosineldaLogo } from "@/components/brand/rosinelda-logo";
import { Button } from "@/components/ui/button";
import { formatInvoiceNumber } from "@/lib/invoices/format-invoice-number";
import { invoicePaperRule, receiptPickupLabel, type InvoicePaper } from "@/lib/invoices/receipt-paper";

type Receipt = {
  series: string; fiscalYear: number; sequenceNumber: number; issuedAt: string; status: string;
  customer: {name: string};
  expressOrderNumber?: number | null;
  amounts: {grossCents: number; discountCents: number; taxableCents: number; vatCents: number; totalCents: number};
  payment: {method: string; cashChangeCents: number | null};
  lines: {lineNo: number; name: string; quantity: number; unitPriceCents: number; totalCents: number}[];
  void?: {reason: string} | null;
};
const money = new Intl.NumberFormat("es-EC", {style: "currency", currency: "USD"});
const price = (cents: number) => money.format(cents / 100);
const paymentLabel: Record<string,string> = {CASH:"Efectivo", CARD:"Tarjeta simulada", TRANSFER:"Transferencia simulada"};

export function ReceiptPrinter({invoice, paper, onPaper, standard = false}: {
  invoice: Receipt; paper: InvoicePaper; onPaper: (value: InvoicePaper) => void; standard?: boolean;
}) {
  const id = useId();
  const receipt = useRef<HTMLElement>(null);
  const pageStyle = useRef<HTMLStyleElement>(null);

  async function print() {
    const logo = receipt.current?.querySelector("img");
    if (logo && !logo.complete) {
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try { await Promise.race([logo.decode().catch(() => {}), new Promise<void>(resolve => {timeout = setTimeout(resolve, 800);})]); }
      finally { clearTimeout(timeout); }
    }
    if (pageStyle.current) pageStyle.current.textContent = invoicePaperRule(paper, receipt.current?.scrollHeight ?? 0);
    window.print();
  }

  const rows: [string, string][] = [
    ["Subtotal", price(invoice.amounts.grossCents)],
    ...(invoice.amounts.discountCents ? [["Descuento", "−"+price(invoice.amounts.discountCents)] as [string,string]] : []),
    ["IVA", price(invoice.amounts.vatCents)], ["Total", price(invoice.amounts.totalCents)],
    ["Pago", paymentLabel[invoice.payment.method] ?? invoice.payment.method],
    ...(invoice.payment.cashChangeCents !== null ? [["Vuelto",price(invoice.payment.cashChangeCents)] as [string,string]] : []),
  ];

  return <>
    <div className="flex flex-wrap items-end gap-2 print:hidden">
      <label htmlFor={id} className="grid gap-1 text-xs">Papel
        <select id={id} className="min-h-10 rounded-control border border-border bg-surface p-2 text-sm"
          value={paper} onChange={event => onPaper(event.target.value as InvoicePaper)}>
          <option value="58">Térmico 58 mm</option><option value="80">Térmico 80 mm</option>
          {standard && <option value="standard">Hoja normal</option>}
        </select>
      </label>
      <Button onClick={print} variant="secondary"><Printer aria-hidden="true" size={16}/> Imprimir comprobante</Button>
    </div>
    <style key={paper} ref={pageStyle} media="print"/>
    {paper !== "standard" && <section data-print-invoice ref={receipt} aria-hidden="true"
      className="thermal-receipt" style={{width: paper === "58" ? "58mm" : "80mm"}}>
      <header>
        <RosineldaLogo alt="" priority className="thermal-receipt-logo grayscale contrast-125" />
        <h2>La Rosinelda</h2>
        <p className="thermal-receipt-kicker">{invoice.status === "VOID" ? "COMPROBANTE ANULADO" : "COMPROBANTE DE CAJA"}</p>
        <p className="thermal-receipt-reference">{formatInvoiceNumber(invoice.series, invoice.fiscalYear, invoice.sequenceNumber)}</p>
        <p className="thermal-receipt-meta">{new Date(invoice.issuedAt).toLocaleString("es-EC", {timeZone:"America/Guayaquil"})}</p>
        <p className="thermal-receipt-meta">{invoice.customer.name}</p>
        <p className="thermal-receipt-order">{receiptPickupLabel(invoice)}</p>
        {invoice.expressOrderNumber == null && <p className="thermal-receipt-kicker">Compra en mostrador</p>}
      </header>
      <ul>{invoice.lines.map(line => <li key={line.lineNo}>
        <span>{line.name}<small>{line.quantity} × {price(line.unitPriceCents)}</small></span>
        <strong>{price(line.totalCents)}</strong>
      </li>)}</ul>
      <dl>{rows.map(([label, value]) => <div key={label} data-receipt-total={label === "Total" || undefined}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {invoice.void && <p>Motivo: {invoice.void.reason}</p>}
      <footer>Demostración · Sin validez tributaria</footer>
    </section>}
  </>;
}
