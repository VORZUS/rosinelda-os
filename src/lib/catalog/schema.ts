import { z } from "zod";
import { isPublicImagePath } from "../media/public-image";

const sourceIdSchema = z.string().regex(/^R\d+$/);
const nullableStringSchema = z.string().nullable();

export const CatalogProductSchema = z
  .object({
    id: z.string().min(1),
    slug: z.string().min(1),
    name: z.string().min(1),
    originalName: nullableStringSchema,
    categoryId: z.string().min(1),
    identificationStatus: z.enum([
      "documentada",
      "historica",
      "demostracion",
      "manual",
    ]),
    categoryStatus: z.enum(["propuesta", "aprobada"]),
    commercialStatus: z.enum([
      "pendiente_confirmacion",
      "confirmado",
      "demostracion",
    ]),
    description: nullableStringSchema,
    priceCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
    ingredients: z.array(z.string()).nullable(),
    recipe: nullableStringSchema,
    allergens: z.array(z.string()).nullable(),
    availability: z.boolean().nullable(),
    portions: z.number().int().positive().nullable(),
    variants: z.array(z.string()).nullable(),
    imageUrl: z.string().refine((value) => isPublicImagePath(value) || z.url().safeParse(value).success).nullable(),
    mediaStatus: z.enum([
      "pendiente_autorizacion",
      "publicado",
      "no_disponible",
    ]),
    historicalReferences: z.array(
      z
        .object({
          status: z.literal("historica"),
          date: z.iso.date(),
          sourceIds: z.array(sourceIdSchema),
          summary: z.string().min(1),
        })
        .strict(),
    ),
    sourceIds: z.array(sourceIdSchema),
  })
  .strict();

export const CatalogCategorySchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    status: z.enum(["propuesta", "aprobada"]),
    order: z.number().int().positive(),
    productIds: z.array(z.string().min(1)).min(1),
    sourceIds: z.array(sourceIdSchema),
  })
  .strict();

const CatalogContactChannelSchema = z
  .object({
    id: z.string().min(1),
    type: z.string().min(1),
    status: z.enum(["documentada", "historica", "propuesta"]),
    value: nullableStringSchema,
    operationalValidity: nullableStringSchema,
  })
  .strict();

const CatalogContactSchema = z
  .object({
    publicationAuthorized: z.boolean().nullable(),
    location: z
      .object({
        status: z.enum(["documentada", "historica", "propuesta"]),
        city: nullableStringSchema,
        province: nullableStringSchema,
        country: nullableStringSchema,
        address: nullableStringSchema,
        operationalStatus: nullableStringSchema,
        hours: nullableStringSchema,
      })
      .strict(),
    channels: z.array(CatalogContactChannelSchema),
    historicalLocations: z.array(
      z
        .object({
          status: z.literal("historica"),
          city: nullableStringSchema,
          address: z.null(),
          evidenceYear: z.number().int().positive(),
          sourceIds: z.array(sourceIdSchema).min(1),
        })
        .strict(),
    ),
    pendingConfirmation: z.array(z.string().min(1)),
  })
  .strict();

const CatalogHistoryMilestoneSchema = z
  .object({
    id: z.string().min(1),
    title: z.string().min(1),
    status: z.enum(["documentada", "historica"]),
    year: z.number().int().positive().nullable(),
    date: z.iso.date().nullable(),
    summary: z.string().min(1),
    sourceIds: z.array(sourceIdSchema).min(1),
  })
  .strict();

const CatalogHistorySchema = z
  .object({
    publicationAuthorized: z.boolean().nullable(),
    city: z.string().min(1),
    country: z.string().min(1),
    openingYear: z.number().int().positive(),
    openingStatus: z.literal("documentada"),
    milestones: z.array(CatalogHistoryMilestoneSchema).min(1),
  })
  .strict();

const CatalogSourceMetadataSchema = z
  .object({
    schemaVersion: z.number().int().positive(),
    reviewDate: z.iso.date(),
    environment: z.literal("revision"),
    publicationAuthorized: z.boolean().nullable(),
    commercialStatus: z.literal("pendiente_confirmacion"),
    priceUnit: z.literal("centavos_usd"),
  })
  .strict();

export const CatalogDataSchema = z
  .object({
    source: CatalogSourceMetadataSchema,
    products: z.array(CatalogProductSchema),
    categories: z.array(CatalogCategorySchema),
    contact: CatalogContactSchema,
    history: CatalogHistorySchema,
  })
  .strict()
  .superRefine((catalog, context) => {
    const productIds = new Set<string>();
    const productSlugs = new Set<string>();
    const categoryIds = new Set<string>();
    const categoryOrder = new Set<number>();
    const productToCategory = new Map<string, string>();

    for (const product of catalog.products) {
      if (productIds.has(product.id)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate product ID: ${product.id}`,
          path: ["products"],
        });
      }
      productIds.add(product.id);

      if (
        product.identificationStatus !== "manual" &&
        product.identificationStatus !== "demostracion" &&
        product.sourceIds.length === 0
      ) {
        context.addIssue({
          code: "custom",
          message: "Non-manual products require at least one source reference.",
          path: ["products", product.id, "sourceIds"],
        });
      }

      if (productSlugs.has(product.slug)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate product slug: ${product.slug}`,
          path: ["products"],
        });
      }
      productSlugs.add(product.slug);

      if (
        (product.identificationStatus === "demostracion") !==
        (product.commercialStatus === "demostracion")
      ) {
        context.addIssue({
          code: "custom",
          message: "Demo products must have a demo commercial status.",
          path: ["products", product.id, "commercialStatus"],
        });
      }

      if (
        product.identificationStatus !== "manual" &&
        product.identificationStatus !== "demostracion" &&
        product.id !== product.slug
      ) {
        context.addIssue({
          code: "custom",
          message: "Product slug must match its stable ID.",
          path: ["products"],
        });
      }

      if (
        product.commercialStatus === "pendiente_confirmacion" &&
        [
          product.description,
          product.priceCents,
          product.ingredients,
          product.recipe,
          product.allergens,
          product.availability,
          product.portions,
          product.variants,
        ].some((value) => value !== null)
      ) {
        context.addIssue({
          code: "custom",
          message:
            "Unconfirmed products cannot contain current commercial details.",
          path: ["products", product.id],
        });
      }

      if (
        catalog.source.publicationAuthorized !== true &&
        product.imageUrl !== null && !isPublicImagePath(product.imageUrl)
      ) {
        context.addIssue({
          code: "custom",
          message: "Unapproved media cannot be published.",
          path: ["products", product.id, "imageUrl"],
        });
      }

      if ((product.mediaStatus === "publicado") !== (product.imageUrl !== null)) {
        context.addIssue({
          code: "custom",
          message: "Published media must have an approved image URL.",
          path: ["products", product.id, "mediaStatus"],
        });
      }
    }

    for (const category of catalog.categories) {
      if (categoryIds.has(category.id)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate category ID: ${category.id}`,
          path: ["categories"],
        });
      }
      categoryIds.add(category.id);

      if (categoryOrder.has(category.order)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate category order: ${category.order}`,
          path: ["categories"],
        });
      }
      categoryOrder.add(category.order);

      for (const productId of category.productIds) {
        if (!productIds.has(productId)) {
          context.addIssue({
            code: "custom",
            message: `Unknown product ID in category: ${productId}`,
            path: ["categories", category.id, "productIds"],
          });
          continue;
        }

        if (productToCategory.has(productId)) {
          context.addIssue({
            code: "custom",
            message: `Product belongs to multiple categories: ${productId}`,
            path: ["categories", category.id, "productIds"],
          });
        }
        productToCategory.set(productId, category.id);
      }
    }

    for (const product of catalog.products) {
      if (!categoryIds.has(product.categoryId)) {
        context.addIssue({
          code: "custom",
          message: `Unknown category ID: ${product.categoryId}`,
          path: ["products", product.id, "categoryId"],
        });
      } else if (productToCategory.get(product.id) !== product.categoryId) {
        context.addIssue({
          code: "custom",
          message: "Product/category relationships do not match.",
          path: ["products", product.id, "categoryId"],
        });
      }
    }

    if (catalog.contact.publicationAuthorized !== true) {
      if (catalog.contact.location.address !== null) {
        context.addIssue({
          code: "custom",
          message: "Unapproved contact details cannot be published.",
          path: ["contact", "location", "address"],
        });
      }

      for (const channel of catalog.contact.channels) {
        if (channel.value !== null) {
          context.addIssue({
            code: "custom",
            message: "Unapproved contact details cannot be published.",
            path: ["contact", "channels", channel.id, "value"],
          });
        }
      }
    }
  });

export type CatalogProduct = z.infer<typeof CatalogProductSchema>;
export type CatalogCategory = z.infer<typeof CatalogCategorySchema>;
export type CatalogContact = z.infer<typeof CatalogContactSchema>;
export type CatalogHistory = z.infer<typeof CatalogHistorySchema>;
export type CatalogData = z.infer<typeof CatalogDataSchema>;
