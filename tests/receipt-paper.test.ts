import { describe, expect, it } from "vitest";
import { invoicePaperRule } from "@/lib/invoices/receipt-paper";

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
