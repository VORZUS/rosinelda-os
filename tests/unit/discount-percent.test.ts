import { describe, expect, it } from "vitest";
import { parsePercentToBasisPoints } from "../../src/lib/money/discount-percent";

describe("parsePercentToBasisPoints", () => {
  it.each([["0.29", 29], ["7.30", 730], ["100", 10_000], ["0", 0]])(
    "parses %s exactly as %i basis points",
    (input, expected) => expect(parsePercentToBasisPoints(input)).toBe(expected),
  );
  it.each(["", "-1", "100.01", "1.001", "abc", "1e2"])(
    "rejects invalid percentage %s",
    (input) => expect(parsePercentToBasisPoints(input)).toBeNull(),
  );
});
