import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import normalizedCatalogData from "../../src/data/catalog.json";
import { CatalogDataSchema } from "../../src/lib/catalog/schema";
import {
  SourceCatalogDocumentsSchema,
  SourceCatalogFileSchema,
  SourceCategoriesFileSchema,
  SourceContactFileSchema,
  SourceHistoryFileSchema,
} from "../../src/lib/catalog/source-schema";

const sourceDirectory = process.env.CATALOG_SOURCE_DIR;

function readJson(filename: string): unknown {
  try {
    return JSON.parse(
      readFileSync(join(sourceDirectory!, filename), "utf8"),
    ) as unknown;
  } catch {
    throw new Error(`Could not read valid JSON from ${filename}.`);
  }
}

function validateSource<S extends z.ZodType>(
  schema: S,
  data: unknown,
  filename: string,
): z.infer<S> {
  const result = schema.safeParse(data);

  if (!result.success) {
    const paths = result.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(`${filename} failed validation at: ${paths}`);
  }

  return result.data;
}

if (sourceDirectory) {
  describe("authorized catalog source documents", () => {
    it("validates all four JSON files and their product/category references", () => {
      const catalog = validateSource(
        SourceCatalogFileSchema,
        readJson("catalogo.json"),
        "catalogo.json",
      );
      const categories = validateSource(
        SourceCategoriesFileSchema,
        readJson("categorias.json"),
        "categorias.json",
      );
      const contact = validateSource(
        SourceContactFileSchema,
        readJson("contacto.json"),
        "contacto.json",
      );
      const history = validateSource(
        SourceHistoryFileSchema,
        readJson("historia.json"),
        "historia.json",
      );
      const documents = validateSource(
        SourceCatalogDocumentsSchema,
        { catalog, categories, contact, history },
        "catalog source bundle",
      );
      const normalizedCatalog = CatalogDataSchema.parse(normalizedCatalogData);

      expect(documents.catalog.productos).toHaveLength(21);
      expect(documents.categories.categorias).toHaveLength(8);
      expect(documents.contact.publicacion_autorizada).toBeNull();
      expect(documents.history.apertura.anio).toBe(1988);
      expect(normalizedCatalog.products.map((product) => product.id).sort())
        .toEqual(documents.catalog.productos.map((product) => product.id).sort());
      expect(normalizedCatalog.products.map((product) => product.name).sort())
        .toEqual(
          documents.catalog.productos.map((product) => product.nombre).sort(),
        );
      expect(normalizedCatalog.categories.map((category) => category.id).sort())
        .toEqual(
          documents.categories.categorias.map((category) => category.id).sort(),
        );
      expect(
        normalizedCatalog.contact.channels.map((channel) => channel.id).sort(),
      ).toEqual(documents.contact.canales.map((channel) => channel.id).sort());
      expect(normalizedCatalog.history.milestones.map(({ id }) => id)).toEqual(
        documents.history.hitos.map(({ id }) => id),
      );
    });
  });
}
