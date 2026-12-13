import { z } from "zod";

const sourceIdSchema = z.string().regex(/^R\d+$/);

const sourceMetadataSchema = {
  version_esquema: z.number().int().positive(),
  fecha_revision: z.iso.date(),
  entorno: z.string().min(1),
  publicacion_autorizada: z.null(),
};

const sourceHistoricalReferenceSchema = z
  .object({
    estado: z.literal("historica"),
    fecha: z.iso.date(),
    fuentes: z.array(sourceIdSchema).min(1),
  })
  .passthrough();

const sourceProductSchema = z
  .object({
    id: z.string().min(1),
    nombre: z.string().min(1),
    nombre_original_en_recurso: z.string().nullable(),
    categoria_id: z.string().min(1),
    estado_identificacion: z.literal("documentada"),
    estado_categoria: z.literal("propuesta"),
    estado_comercial: z.literal("pendiente_confirmacion"),
    descripcion_vigente: z.null(),
    precio_usd_centavos: z.null(),
    ingredientes: z.null(),
    receta: z.null(),
    alergenos: z.null(),
    disponibilidad: z.null(),
    porciones: z.null(),
    variantes_vigentes: z.null(),
    fuentes: z.array(sourceIdSchema).min(1),
    referencias_historicas: z
      .array(sourceHistoricalReferenceSchema)
      .nullable(),
  })
  .passthrough();

export const SourceCatalogFileSchema = z
  .object({
    ...sourceMetadataSchema,
    estado_comercial: z.literal("pendiente_confirmacion"),
    unidad_precio_objetivo: z.literal("centavos_usd"),
    productos: z.array(sourceProductSchema).length(21),
  })
  .passthrough()
  .superRefine((catalog, context) => {
    const ids = new Set<string>();

    for (const [index, product] of catalog.productos.entries()) {
      if (ids.has(product.id)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate product ID: ${product.id}`,
          path: ["productos", index, "id"],
        });
      }
      ids.add(product.id);
    }
  });

const sourceCategorySchema = z
  .object({
    id: z.string().min(1),
    nombre: z.string().min(1),
    estado: z.literal("propuesta"),
    orden: z.number().int().positive(),
    productos: z.array(z.string().min(1)).min(1),
    fuentes: z.array(sourceIdSchema).min(1),
  })
  .passthrough();

export const SourceCategoriesFileSchema = z
  .object({
    ...sourceMetadataSchema,
    categorias: z.array(sourceCategorySchema).length(8),
  })
  .passthrough()
  .superRefine((categories, context) => {
    const ids = new Set<string>();
    const orders = new Set<number>();

    for (const [index, category] of categories.categorias.entries()) {
      if (ids.has(category.id)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate category ID: ${category.id}`,
          path: ["categorias", index, "id"],
        });
      }
      ids.add(category.id);

      if (orders.has(category.orden)) {
        context.addIssue({
          code: "custom",
          message: `Duplicate category order: ${category.orden}`,
          path: ["categorias", index, "orden"],
        });
      }
      orders.add(category.orden);
    }
  });

const sourceContactChannelSchema = z
  .object({
    id: z.string().min(1),
    tipo: z.string().min(1),
    estado: z.literal("documentada"),
    valor: z.string().min(1),
    vigencia_operativa: z.null(),
    fuentes: z.array(sourceIdSchema).min(1),
  })
  .passthrough();

const sourceHistoricalLocationSchema = z
  .object({
    estado: z.literal("historica"),
    ciudad: z.string().min(1),
    anio_evidencia: z.number().int().positive(),
    operativa: z.null(),
    fuentes: z.array(sourceIdSchema).min(1),
  })
  .passthrough();

export const SourceContactFileSchema = z
  .object({
    ...sourceMetadataSchema,
    publicacion_autorizada: z.null(),
    matriz: z
      .object({
        ciudad: z.string().min(1),
        provincia: z.string().min(1),
        pais: z.string().min(1),
        estado: z.literal("documentada"),
        estado_operativo_actual: z.null(),
        horario: z.null(),
        horario_feriados: z.null(),
        fuentes: z.array(sourceIdSchema).min(1),
      })
      .passthrough(),
    canales: z.array(sourceContactChannelSchema).min(1),
    sucursales_historicas: z
      .array(sourceHistoricalLocationSchema)
      .min(1),
    pendientes: z.array(z.string().min(1)),
  })
  .passthrough();

const sourceHistoryMilestoneSchema = z
  .object({
    id: z.string().min(1),
    estado: z.enum(["documentada", "historica"]),
    descripcion: z.string().min(1),
    fecha: z.iso.date().nullish(),
    fecha_publicacion_evidencia: z.iso.date().nullish(),
    fuentes: z.array(sourceIdSchema).min(1),
  })
  .passthrough();

export const SourceHistoryFileSchema = z
  .object({
    ...sourceMetadataSchema,
    publicacion_autorizada: z.null(),
    apertura: z
      .object({
        anio: z.literal(1988),
        estado: z.literal("documentada"),
      })
      .passthrough(),
    promociones_vigentes: z.null(),
    recetas_vigentes: z.null(),
    hitos: z.array(sourceHistoryMilestoneSchema).min(1),
  })
  .passthrough();

export const SourceCatalogDocumentsSchema = z
  .object({
    catalog: SourceCatalogFileSchema,
    categories: SourceCategoriesFileSchema,
    contact: SourceContactFileSchema,
    history: SourceHistoryFileSchema,
  })
  .strict()
  .superRefine((documents, context) => {
    const products = documents.catalog.productos;
    const categories = documents.categories.categorias;
    const productCategories = new Map<string, string>();

    for (const category of categories) {
      for (const productId of category.productos) {
        if (productCategories.has(productId)) {
          context.addIssue({
            code: "custom",
            message: `Product belongs to multiple categories: ${productId}`,
            path: ["categories", "categorias", category.id, "productos"],
          });
        }
        productCategories.set(productId, category.id);
      }
    }

    for (const product of products) {
      if (productCategories.get(product.id) !== product.categoria_id) {
        context.addIssue({
          code: "custom",
          message: `Invalid category relationship for product: ${product.id}`,
          path: ["catalog", "productos", product.id, "categoria_id"],
        });
      }
    }

    for (const productId of productCategories.keys()) {
      if (!products.some((product) => product.id === productId)) {
        context.addIssue({
          code: "custom",
          message: `Unknown product ID in category: ${productId}`,
          path: ["categories", "categorias"],
        });
      }
    }
  });
