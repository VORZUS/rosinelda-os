export const DEFAULT_TAX_RATE_BPS = 1_500;
export const MAX_PERCENTAGE_BPS = 10_000;

export interface SaleLine {
  unitPriceCents: number;
  quantity: number;
}

export interface SaleCalculationInput {
  lines: readonly SaleLine[];
  discountRateBps?: number;
  taxRateBps?: number;
  cashReceivedCents?: number;
}

export interface SaleLineCalculation extends SaleLine {
  subtotalCents: number;
  discountCents: number;
  taxableBaseCents: number;
  taxCents: number;
  totalCents: number;
}

export interface SaleCalculation {
  lines: SaleLineCalculation[];
  subtotalCents: number;
  discountRateBps: number;
  discountCents: number;
  taxableBaseCents: number;
  taxRateBps: number;
  taxCents: number;
  totalCents: number;
  cashReceivedCents?: number;
  changeCents?: number;
}

function assertNonNegativeSafeInteger(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer.`);
  }
}

function assertPercentageBps(value: number, name: string): void {
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_PERCENTAGE_BPS
  ) {
    throw new RangeError(
      `${name} must be an integer from 0 to ${MAX_PERCENTAGE_BPS} basis points.`,
    );
  }
}

function toSafeCents(value: bigint, name: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${name} exceeds the maximum safe amount in cents.`);
  }

  return Number(value);
}

function roundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (numerator * BigInt(2) + denominator) / (denominator * BigInt(2));
}

function calculatePercentageCents(
  amountCents: number,
  rateBps: number,
): number {
  const amount = BigInt(amountCents);
  const rate = BigInt(rateBps);
  const denominator = BigInt(MAX_PERCENTAGE_BPS);

  return toSafeCents(
    roundHalfUp(amount * rate, denominator),
    "Percentage amount",
  );
}

function allocateProportionally(
  amountCents: number,
  weights: readonly bigint[],
  totalWeight: bigint,
): number[] {
  if (totalWeight === BigInt(0)) {
    if (amountCents !== 0) {
      throw new RangeError("Cannot allocate a non-zero amount over zero.");
    }

    return weights.map(() => 0);
  }

  const amount = BigInt(amountCents);
  const shares = weights.map((weight, index) => {
    const numerator = amount * weight;

    return {
      index,
      cents: numerator / totalWeight,
      remainder: numerator % totalWeight,
    };
  });
  const allocated = shares.reduce((sum, share) => sum + share.cents, BigInt(0));
  const remaining = amount - allocated;

  if (remaining > BigInt(shares.length)) {
    throw new RangeError("Proportional allocation could not be reconciled.");
  }

  const ranked = [...shares].sort((left, right) => {
    if (left.remainder === right.remainder) {
      return left.index - right.index;
    }

    return left.remainder > right.remainder ? -1 : 1;
  });

  for (let index = 0; index < Number(remaining); index += 1) {
    ranked[index].cents += BigInt(1);
  }

  return shares.map((share) =>
    toSafeCents(share.cents, "Allocated line amount"),
  );
}

export function calculateChange(
  totalCents: number,
  cashReceivedCents: number,
): number {
  assertNonNegativeSafeInteger(totalCents, "totalCents");
  assertNonNegativeSafeInteger(cashReceivedCents, "cashReceivedCents");

  if (cashReceivedCents < totalCents) {
    throw new RangeError("Cash received cannot be less than the total.");
  }

  return cashReceivedCents - totalCents;
}

export function calculateSale(
  input: SaleCalculationInput,
): SaleCalculation {
  if (input === null || typeof input !== "object") {
    throw new TypeError("Sale input must be an object.");
  }

  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new RangeError("At least one sale line is required.");
  }

  const discountRateBps =
    input.discountRateBps === undefined ? 0 : input.discountRateBps;
  const taxRateBps =
    input.taxRateBps === undefined
      ? DEFAULT_TAX_RATE_BPS
      : input.taxRateBps;

  assertPercentageBps(discountRateBps, "discountRateBps");
  assertPercentageBps(taxRateBps, "taxRateBps");

  let subtotal = BigInt(0);
  const lineSubtotals: bigint[] = [];

  for (const [index, line] of input.lines.entries()) {
    if (line === null || typeof line !== "object") {
      throw new TypeError(`lines[${index}] must be an object.`);
    }

    assertNonNegativeSafeInteger(
      line.unitPriceCents,
      `lines[${index}].unitPriceCents`,
    );

    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
      throw new RangeError(
        `lines[${index}].quantity must be a positive safe integer.`,
      );
    }

    const lineSubtotal =
      BigInt(line.unitPriceCents) * BigInt(line.quantity);
    subtotal += lineSubtotal;
    lineSubtotals.push(lineSubtotal);
  }

  const subtotalCents = toSafeCents(subtotal, "Subtotal");
  const discountCents = calculatePercentageCents(
    subtotalCents,
    discountRateBps,
  );
  const taxableBaseCents = subtotalCents - discountCents;
  const lineDiscounts = allocateProportionally(
    discountCents,
    lineSubtotals,
    subtotal,
  );
  const lineTaxableBases = lineSubtotals.map(
    (lineSubtotal, index) => lineSubtotal - BigInt(lineDiscounts[index]),
  );
  const taxCents = calculatePercentageCents(taxableBaseCents, taxRateBps);
  const lineTaxes = allocateProportionally(
    taxCents,
    lineTaxableBases,
    BigInt(taxableBaseCents),
  );
  const totalCents = toSafeCents(
    BigInt(taxableBaseCents) + BigInt(taxCents),
    "Total",
  );
  const calculatedLines = input.lines.map((line, index) => {
    const lineSubtotalCents = toSafeCents(
      lineSubtotals[index],
      `lines[${index}].subtotalCents`,
    );
    const lineTaxableBaseCents = toSafeCents(
      lineTaxableBases[index],
      `lines[${index}].taxableBaseCents`,
    );
    const lineTotalCents = toSafeCents(
      BigInt(lineTaxableBaseCents) + BigInt(lineTaxes[index]),
      `lines[${index}].totalCents`,
    );

    return {
      unitPriceCents: line.unitPriceCents,
      quantity: line.quantity,
      subtotalCents: lineSubtotalCents,
      discountCents: lineDiscounts[index],
      taxableBaseCents: lineTaxableBaseCents,
      taxCents: lineTaxes[index],
      totalCents: lineTotalCents,
    };
  });

  const result: SaleCalculation = {
    lines: calculatedLines,
    subtotalCents,
    discountRateBps,
    discountCents,
    taxableBaseCents,
    taxRateBps,
    taxCents,
    totalCents,
  };

  if (input.cashReceivedCents !== undefined) {
    result.cashReceivedCents = input.cashReceivedCents;
    result.changeCents = calculateChange(totalCents, input.cashReceivedCents);
  }

  return result;
}
