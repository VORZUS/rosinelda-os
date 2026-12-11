export function formatInvoiceNumber(series: string, fiscalYear: number, sequenceNumber: number) {
  return `${series}-${fiscalYear}-${String(sequenceNumber).padStart(9, "0")}`;
}
