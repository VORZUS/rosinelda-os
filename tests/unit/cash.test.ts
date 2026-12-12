import { expect, it } from "vitest";
import { parseCashCents } from "../../src/lib/money/cash";

it("preserves exact cents for either decimal separator and rejects ambiguous grouping", () => {
  for (const input of ["5,75", "5.75", " 5,75 "]) expect(parseCashCents(input)).toBe(575);
  expect(parseCashCents("5,70")).toBe(570);
  expect(parseCashCents("10")).toBe(1000);
  for (const input of ["5,750", "1.000,50", "5.7,5", "-5,75", "1e3", "99999999999999999"]) {
    expect(parseCashCents(input)).toBeNull();
  }
});
