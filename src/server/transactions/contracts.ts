import { z } from "zod";
import { expressCode } from "@/lib/express";

const paymentSchema = z.discriminatedUnion("method", [
  z
    .object({
      method: z.literal("CASH"),
      cashReceivedCents: z.number().int(),
    })
    .strict(),
  z
    .object({
      method: z.literal("CARD"),
      simulationToken: z.enum(["sim_approved", "sim_rejected"]),
    })
    .strict(),
  z
    .object({
      method: z.literal("TRANSFER"),
      transferRef: z.string().trim(),
    })
    .strict(),
]);

export const checkoutSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            productId: z.string(),
            quantity: z.number().int(),
            expectedUnitPriceCents: z.number().int(),
          })
          .strict(),
      )
      .max(1000),
    discountBps: z.number().int().optional().default(0),
    expectedVatBps: z.number().int().min(0).max(10_000),
    expressCode: z.string().regex(expressCode).optional(),
    customer: z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("FINAL") }).strict(),
        z
          .object({
            kind: z.literal("FICTITIOUS"),
            ref: z.string(),
          })
          .strict(),
      ])
      .optional()
      .default({ kind: "FINAL" }),
    payment: paymentSchema,
  })
  .strict();

export const paymentRetrySchema = z
  .object({ payment: paymentSchema })
  .strict();

export const invoiceVoidSchema = z
  .object({ reason: z.string() })
  .strict();

export type CheckoutRequest = z.infer<typeof checkoutSchema>;
export type PaymentRetryRequest = z.infer<typeof paymentRetrySchema>;
export type InvoiceVoidRequest = z.infer<typeof invoiceVoidSchema>;
