import { describe, expect, it } from "vitest";
import { invoicePaperRule, receiptPickupLabel } from "@/lib/invoices/receipt-paper";

describe("comprobante térmico", () => {
  it("requests 58 mm or 80 mm and sizes the roll to the actual receipt height", () => {
    expect(invoicePaperRule("58", 200)).toBe("@page { size: 58mm 54mm; margin: 0; }");
    expect(invoicePaperRule("80", 400)).toBe("@page { size: 80mm 107mm; margin: 0; }");
  });
  it("keeps standard printing available and rejects invalid measurements", () => {
    expect(invoicePaperRule("standard", 200)).toBe("");
    expect(invoicePaperRule("58", Number.NaN)).toBe("");
    expect(invoicePaperRule("80", 0)).toBe("");
  });
});

it("keeps physical pickup calls distinct from web pickup calls at the same number", () => {
  expect(receiptPickupLabel({expressOrderNumber:58,sequenceNumber:13})).toBe("Orden #58");
  expect(receiptPickupLabel({expressOrderNumber:null,sequenceNumber:58})).toBe("Turno #58");
});
