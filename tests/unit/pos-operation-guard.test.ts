import { describe, expect, it } from "vitest";
import { historicalSaleAmounts, pendingOperationBelongsTo, rejectedSaleIsFrozen } from "../../src/lib/pos/operation-guard";

describe("POS recovery and rejected order guards", () => {
  it("allows uncertain recovery only to the owning authenticated identity", () => {
    expect(pendingOperationBelongsTo("cashier-a", "cashier-a")).toBe(true);
    expect(pendingOperationBelongsTo("cashier-a", "cashier-b")).toBe(false);
    expect(pendingOperationBelongsTo("cashier-a", null)).toBe(false);
  });
  it("freezes rejected sales and renders their persisted amounts", () => {
    expect(rejectedSaleIsFrozen("REJECTED")).toBe(true);
    expect(rejectedSaleIsFrozen("APPROVED")).toBe(false);
    expect(historicalSaleAmounts({ grossCents: 600, discountCents: 100, taxableCents: 500, vatCents: 75, totalCents: 575 }))
      .toEqual({ subtotalCents: 600, discountCents: 100, taxableBaseCents: 500, taxCents: 75, totalCents: 575 });
  });
});
