import { z } from "zod";

export const expressCode = /^[A-F0-9]{24}$/;
export const expressItems = z.array(z.object({
  productId: z.string().min(1).max(80),
  quantity: z.number().int().min(1).max(10),
}).strict()).min(1).max(12).refine(items =>
  new Set(items.map(item => item.productId)).size === items.length &&
  items.reduce((sum, item) => sum + item.quantity, 0) <= 30);
export type ExpressItems = z.infer<typeof expressItems>;
export const expressLabels = {
  PENDING: "Pendiente de pago", PAID: "Pagado", PREPARING: "En preparación",
  READY: "Listo", DELIVERED: "Entregado", CANCELLED: "Cancelado", EXPIRED: "Vencido",
} as const;
export const nextExpressStatus = { PAID: "PREPARING", PREPARING: "READY", READY: "DELIVERED" } as const;
