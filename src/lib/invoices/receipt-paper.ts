export type InvoicePaper = "58" | "80" | "standard";

export function invoicePaperRule(paper: InvoicePaper, heightPx: number) {
  if ((paper !== "58" && paper !== "80") || !Number.isFinite(heightPx) || heightPx <= 0) return "";
  const heightMm = Math.ceil(heightPx * 25.4 / 96 + 1);
  return `@page { size: ${paper}mm ${heightMm}mm; margin: 0; }`;
}

export function receiptPickupLabel(invoice: {expressOrderNumber?: number | null; sequenceNumber: number}) {
  return invoice.expressOrderNumber == null
    ? `Turno #${invoice.sequenceNumber}`
    : `Orden #${invoice.expressOrderNumber}`;
}
