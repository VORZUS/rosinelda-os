import { describe, expect, it } from "vitest";
import { formatInvoiceNumber } from "../../src/lib/invoices/format-invoice-number";

describe("formatInvoiceNumber", () => {
  it("uses a consistent nine digit display without changing the sequence", () => {
    expect(formatInvoiceNumber("ROS", 2026, 1001)).toBe("ROS-2026-000001001");
  });
});
