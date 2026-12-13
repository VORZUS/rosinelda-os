import { describe, expect, it } from "vitest";

import {
  calculateChange,
  calculateSale,
  DEFAULT_TAX_RATE_BPS,
} from "../../src/lib/money";

describe("calculateSale", () => {
  it("calculates a sale with discount, tax, and cash change", () => {
    expect(
      calculateSale({
        lines: [
          { unitPriceCents: 1_000, quantity: 2 },
          { unitPriceCents: 500, quantity: 1 },
        ],
        discountRateBps: 1_000,
        cashReceivedCents: 3_000,
      }),
    ).toEqual({
      lines: [
        {
          unitPriceCents: 1_000,
          quantity: 2,
          subtotalCents: 2_000,
          discountCents: 200,
          taxableBaseCents: 1_800,
          taxCents: 270,
          totalCents: 2_070,
        },
        {
          unitPriceCents: 500,
          quantity: 1,
          subtotalCents: 500,
          discountCents: 50,
          taxableBaseCents: 450,
          taxCents: 68,
          totalCents: 518,
        },
      ],
      subtotalCents: 2_500,
      discountRateBps: 1_000,
      discountCents: 250,
      taxableBaseCents: 2_250,
      taxRateBps: DEFAULT_TAX_RATE_BPS,
      taxCents: 338,
      totalCents: 2_588,
      cashReceivedCents: 3_000,
      changeCents: 412,
    });
  });

  it("uses the default 15% tax rate when none is provided", () => {
    const result = calculateSale({
      lines: [{ unitPriceCents: 1_000, quantity: 1 }],
    });

    expect(result.taxRateBps).toBe(1_500);
    expect(result.taxCents).toBe(150);
    expect(result.totalCents).toBe(1_150);
  });

  it("rounds exact half-cent discounts and taxes up", () => {
    expect(
      calculateSale({
        lines: [{ unitPriceCents: 1, quantity: 1 }],
        discountRateBps: 5_000,
        taxRateBps: 0,
      }).discountCents,
    ).toBe(1);

    expect(
      calculateSale({
        lines: [{ unitPriceCents: 1, quantity: 1 }],
        taxRateBps: 5_000,
      }).taxCents,
    ).toBe(1);
  });

  it("rounds tax once over the aggregate taxable base", () => {
    const result = calculateSale({
      lines: [
        { unitPriceCents: 1, quantity: 1 },
        { unitPriceCents: 1, quantity: 1 },
      ],
      taxRateBps: 5_000,
    });

    expect(result.taxCents).toBe(1);
  });

  it("supports a full discount and zero-valued prices", () => {
    expect(
      calculateSale({
        lines: [{ unitPriceCents: 100, quantity: 1 }],
        discountRateBps: 10_000,
      }),
    ).toMatchObject({
      discountCents: 100,
      taxableBaseCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it("supports a zero-percent discount", () => {
    const result = calculateSale({
      lines: [{ unitPriceCents: 101, quantity: 1 }],
      discountRateBps: 0,
    });

    expect(result.discountCents).toBe(0);
    expect(result.taxableBaseCents).toBe(result.subtotalCents);
  });

  it("reconciles all invoice line amounts to the sale totals", () => {
    const result = calculateSale({
      lines: [
        { unitPriceCents: 1, quantity: 1 },
        { unitPriceCents: 1, quantity: 1 },
        { unitPriceCents: 1, quantity: 1 },
      ],
      discountRateBps: 3_333,
      taxRateBps: 5_000,
    });

    expect(result.lines.map((line) => line.discountCents)).toEqual([1, 0, 0]);
    expect(
      result.lines.reduce((sum, line) => sum + line.subtotalCents, 0),
    ).toBe(result.subtotalCents);
    expect(
      result.lines.reduce((sum, line) => sum + line.discountCents, 0),
    ).toBe(result.discountCents);
    expect(
      result.lines.reduce((sum, line) => sum + line.taxableBaseCents, 0),
    ).toBe(result.taxableBaseCents);
    expect(
      result.lines.reduce((sum, line) => sum + line.taxCents, 0),
    ).toBe(result.taxCents);
    expect(
      result.lines.reduce((sum, line) => sum + line.totalCents, 0),
    ).toBe(result.totalCents);
  });

  it("returns JSON-serializable values", () => {
    const result = calculateSale({
      lines: [{ unitPriceCents: 1_000, quantity: 2 }],
      cashReceivedCents: 3_000,
    });

    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it("accepts the largest safe cent amount when no additional amount is added", () => {
    const result = calculateSale({
      lines: [{ unitPriceCents: Number.MAX_SAFE_INTEGER, quantity: 1 }],
      taxRateBps: 0,
    });

    expect(result.totalCents).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("rejects empty sales", () => {
    expect(() => calculateSale({ lines: [] })).toThrow(RangeError);
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN])(
    "rejects invalid quantities (%s)",
    (quantity) => {
      expect(() =>
        calculateSale({
          lines: [{ unitPriceCents: 100, quantity }],
        }),
      ).toThrow(RangeError);
    },
  );

  it.each([-1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN])(
    "rejects invalid prices (%s)",
    (unitPriceCents) => {
      expect(() =>
        calculateSale({
          lines: [{ unitPriceCents, quantity: 1 }],
        }),
      ).toThrow(RangeError);
    },
  );

  it.each([
    { discountRateBps: -1 },
    { discountRateBps: 10_001 },
    { discountRateBps: 1.5 },
    { taxRateBps: -1 },
    { taxRateBps: 10_001 },
    { taxRateBps: 1.5 },
  ])("rejects invalid rates (%s)", (rates) => {
    expect(() =>
      calculateSale({
        lines: [{ unitPriceCents: 100, quantity: 1 }],
        ...rates,
      }),
    ).toThrow(RangeError);
  });

  it("rejects subtotal and total overflow", () => {
    expect(() =>
      calculateSale({
        lines: [{ unitPriceCents: Number.MAX_SAFE_INTEGER, quantity: 2 }],
        taxRateBps: 0,
      }),
    ).toThrow(RangeError);

    expect(() =>
      calculateSale({
        lines: [{ unitPriceCents: Number.MAX_SAFE_INTEGER, quantity: 1 }],
        taxRateBps: 1,
      }),
    ).toThrow(RangeError);
  });

  it("omits cash fields when no cash amount is supplied", () => {
    const result = calculateSale({
      lines: [{ unitPriceCents: 100, quantity: 1 }],
    });

    expect(result).not.toHaveProperty("cashReceivedCents");
    expect(result).not.toHaveProperty("changeCents");
  });
});

describe("calculateChange", () => {
  it("returns received cash minus the total", () => {
    expect(calculateChange(1_250, 2_000)).toBe(750);
    expect(calculateChange(2_000, 2_000)).toBe(0);
  });

  it("rejects insufficient cash and invalid cent amounts", () => {
    expect(() => calculateChange(1_000, 999)).toThrow(RangeError);
    expect(() => calculateChange(-1, 1_000)).toThrow(RangeError);
    expect(() => calculateChange(1_000, Number.MAX_SAFE_INTEGER + 1)).toThrow(
      RangeError,
    );
  });
});
