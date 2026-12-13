# Money calculations

Amounts are non-negative integer cents and rates are integer basis points
(100 basis points = 1%). The default tax rate is 1,500 basis points (15%).
Discount and tax rates must be between 0 and 10,000 basis points.

The discount is calculated once from the order subtotal, then subtracted to
produce the taxable base. Tax is calculated once from that aggregate base.
Both percentage results use exact integer arithmetic and round half-up to the
nearest cent: fractions below half a cent round down, and fractions at or above
half a cent round up. For example, 0.5 cent becomes 1 cent. This avoids
floating-point rounding and per-line rounding differences. Cash change is the
amount received minus the total; insufficient cash is rejected.

The aggregate discount and tax are distributed to lines proportionally using
the largest-remainder method. Any remaining cents go to the largest
remainders; ties follow input order. This ensures that line subtotals,
discounts, taxable bases, taxes, and totals each sum exactly to their order
counterparts without independently rounding line taxes. The returned values
contain only JSON-safe numbers, not intermediate `bigint` values.
