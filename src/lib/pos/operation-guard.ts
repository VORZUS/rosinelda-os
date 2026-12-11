export function pendingOperationBelongsTo(ownerUserId: string, currentUserId: string | null) {
  return currentUserId !== null && ownerUserId === currentUserId;
}

export function rejectedSaleIsFrozen(status: string | undefined) {
  return status === "REJECTED";
}

export function historicalSaleAmounts(amounts: {
  grossCents: number;
  discountCents: number;
  taxableCents: number;
  vatCents: number;
  totalCents: number;
}) {
  return {
    subtotalCents: amounts.grossCents,
    discountCents: amounts.discountCents,
    taxableBaseCents: amounts.taxableCents,
    taxCents: amounts.vatCents,
    totalCents: amounts.totalCents,
  };
}
