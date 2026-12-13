import { describe, expect, it } from "vitest";

import catalogData from "../../src/data/catalog.json";
import {
  CatalogDataSchema,
  type CatalogProduct,
} from "../../src/lib/catalog/schema";
import {
  filterCatalogProducts,
  normalizeCatalogQuery,
} from "../../src/lib/catalog/search";
import { JsonCatalogRepository } from "../../src/lib/catalog/repository";

const catalog = CatalogDataSchema.parse(catalogData);

describe("catalog data", () => {
  it("validates synthetic products, proposed categories, and their relationships", () => {
    expect(catalog.products).toHaveLength(2);
    expect(catalog.categories).toHaveLength(2);
    expect(catalog.products.every((product) => product.categoryStatus === "propuesta"))
      .toBe(true);
    expect(catalog.products.every((product) => product.commercialStatus === "pendiente_confirmacion"))
      .toBe(true);
  });

  it("allows documented products with explicitly fictitious commercial data", () => {
    const sample = structuredClone(catalog);
    sample.products[0].commercialStatus = "demostracion";
    sample.products[0].priceCents = 300;
    expect(CatalogDataSchema.safeParse(sample).success).toBe(true);
    sample.products[0].commercialStatus = "pendiente_confirmacion";
    expect(CatalogDataSchema.safeParse(sample).success).toBe(false);
  });

  it("keeps unconfirmed commercial, media, and contact values null", () => {
    expect(
      catalog.products.every(
        (product) =>
          product.priceCents === null &&
          product.description === null &&
          product.ingredients === null &&
          product.recipe === null &&
          product.imageUrl === null,
      ),
    ).toBe(true);
    expect(catalog.contact.publicationAuthorized).toBeNull();
    expect(catalog.contact.location.address).toBeNull();
    expect(catalog.contact.channels.every((channel) => channel.value === null))
      .toBe(true);
  });

  it("rejects duplicate IDs, broken category relations, and unauthorized values", () => {
    const duplicateProduct = {
      ...catalog,
      products: [...catalog.products, catalog.products[0]],
    };
    const brokenCategory = {
      ...catalog,
      products: catalog.products.map((product) =>
        product.id === catalog.products[0].id
          ? { ...product, categoryId: "unknown-category" }
          : product,
      ),
    };
    const unauthorizedContact = {
      ...catalog,
      contact: {
        ...catalog.contact,
        channels: catalog.contact.channels.map((channel, index) =>
          index === 0 ? { ...channel, value: "not-authorized" } : channel,
        ),
      },
    };
    const unpublishedMedia = {
      ...catalog,
      products: catalog.products.map((product, index) =>
        index === 0 ? { ...product, mediaStatus: "publicado" as const } : product,
      ),
    };

    expect(CatalogDataSchema.safeParse(duplicateProduct).success).toBe(false);
    expect(CatalogDataSchema.safeParse(brokenCategory).success).toBe(false);
    expect(CatalogDataSchema.safeParse(unauthorizedContact).success).toBe(false);
    expect(CatalogDataSchema.safeParse(unpublishedMedia).success).toBe(false);
  });

  it("resolves products through the asynchronous repository contract", async () => {
    const repository = new JsonCatalogRepository(catalogData);

    await expect(repository.getProductBySlug("demo-copa-frutal")).resolves.toMatchObject({
      id: "demo-copa-frutal",
      name: "Copa frutal ficticia",
    });
    await expect(repository.getProductBySlug("not-a-product")).resolves.toBeNull();
  });
});

describe("catalog search and filters", () => {
  it("normalizes accents and whitespace for Spanish names", () => {
    expect(normalizeCatalogQuery("  CRÚJIENTE  ")).toBe("crujiente");
    expect(
      filterCatalogProducts(catalog.products, {
        query: "crujiente",
        categoryId: null,
      }).map((product) => product.id),
    ).toContain("demo-bocado-crocante");
  });

  it("filters by category and combines category with text search", () => {
    const copas = filterCatalogProducts(catalog.products, {
      query: "",
      categoryId: "demo-copas",
    });
    const matchingCopaNames = filterCatalogProducts(catalog.products, {
      query: "copa",
      categoryId: "demo-copas",
    });

    expect(copas).toHaveLength(1);
    expect(matchingCopaNames.length).toBeGreaterThan(0);
    expect(
      matchingCopaNames.every(
        (product: CatalogProduct) => product.categoryId === "demo-copas",
      ),
    ).toBe(true);
    expect(matchingCopaNames.every((product) => product.name.toLowerCase().includes("copa")))
      .toBe(true);
  });
});
