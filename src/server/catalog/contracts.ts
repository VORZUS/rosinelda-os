import { z } from "zod";

const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const skuSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[A-Z0-9][A-Z0-9._-]*$/);
const nameSchema = z.string().trim().min(1).max(160);
const baseQuantitySchema = z.number().int().min(0).max(1_000_000_000);

export const categoryCreateSchema = z
  .object({
    slug: slugSchema,
    name: nameSchema,
    sortOrder: z.number().int().min(1).max(10_000),
    status: z.enum(["PROPOSED", "ACTIVE"]).default("PROPOSED"),
  })
  .strict();

export const categoryUpdateSchema = z
  .object({
    slug: slugSchema.optional(),
    name: nameSchema.optional(),
    sortOrder: z.number().int().min(1).max(10_000).optional(),
    status: z.enum(["PROPOSED", "ACTIVE", "INACTIVE"]).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const productCreateSchema = z
  .object({
    sku: skuSchema,
    slug: slugSchema,
    name: nameSchema,
    categoryId: z.string().trim().min(1).max(80),
    description: z.string().trim().max(4000).default(""),
    priceCents: z.number().int().min(0).max(100_000_000).nullable().default(null),
    catalogState: z.enum(["DRAFT", "ACTIVE"]).default("DRAFT"),
    imageAssetId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/).nullable().optional(),
  })
  .strict();

export const productUpdateSchema = z
  .object({
    sku: skuSchema.optional(),
    slug: slugSchema.optional(),
    name: nameSchema.optional(),
    categoryId: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(4000).optional(),
    priceCents: z
      .number()
      .int()
      .min(0)
      .max(100_000_000)
      .nullable()
      .optional(),
    commercialStatus: z.enum(["PENDING_CONFIRMATION", "CONFIRMED"]).optional(),
    catalogState: z.enum(["DRAFT", "ACTIVE", "INACTIVE"]).optional(),
    sellable: z.boolean().optional(),
    imageAssetId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0);

export const recipeUpdateSchema = z
  .object({
    components: z
      .array(
        z
          .object({
            inventoryItemId: z.string().trim().min(1).max(80),
            quantity: z.number().int().min(1).max(100_000),
          })
          .strict(),
      )
      .max(100),
  })
  .strict()
  .superRefine(({ components }, context) => {
    const inventoryItemIds = new Set<string>();
    for (const [index, component] of components.entries()) {
      if (inventoryItemIds.has(component.inventoryItemId)) {
        context.addIssue({
          code: "custom",
          message: "Duplicate inventory item in recipe.",
          path: ["components", index, "inventoryItemId"],
        });
      }
      inventoryItemIds.add(component.inventoryItemId);
    }
  });

export const inventoryItemCreateSchema = z
  .object({
    sku: skuSchema,
    name: nameSchema,
    unit: z.enum(["g", "ml", "unidad"]),
    initialQuantity: baseQuantitySchema.default(0),
    initialReason: z.string().trim().min(1).max(500).optional(),
    lowStockQuantity: baseQuantitySchema.default(0),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.initialQuantity > 0 && !value.initialReason) {
      context.addIssue({
        code: "custom",
        message: "A reason is required for initial stock.",
        path: ["initialReason"],
      });
    }
  });

export const inventoryItemUpdateSchema = z
  .object({
    name: nameSchema.optional(),
    lowStockQuantity: baseQuantitySchema.optional(),
    active: z.boolean().optional(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0)
  .superRefine((value, context) => {
    if (
      (value.active !== undefined || value.lowStockQuantity !== undefined) &&
      !value.reason
    ) {
      context.addIssue({
        code: "custom",
        message: "A reason is required for inventory settings changes.",
        path: ["reason"],
      });
    }
  });

export const inventoryAdjustmentSchema = z
  .object({
    idempotencyKey: z.string().trim().min(16).max(128),
    deltaQuantity: z
      .number()
      .int()
      .min(-1_000_000_000)
      .max(1_000_000_000)
      .refine((value) => value !== 0),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

export type CategoryCreateInput = z.infer<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.infer<typeof categoryUpdateSchema>;
export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export type RecipeUpdateInput = z.infer<typeof recipeUpdateSchema>;
export type InventoryItemCreateInput = z.infer<typeof inventoryItemCreateSchema>;
export type InventoryItemUpdateInput = z.infer<typeof inventoryItemUpdateSchema>;
export type InventoryAdjustmentInput = z.infer<typeof inventoryAdjustmentSchema>;
