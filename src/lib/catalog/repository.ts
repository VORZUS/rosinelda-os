import catalogData from "../../data/catalog.json";

import { CatalogDataSchema } from "./schema";
import type { CatalogData, CatalogProduct } from "./schema";

export interface CatalogRepository {
  getCatalogSnapshot(): Promise<CatalogData>;
  getProductBySlug(slug: string): Promise<CatalogProduct | null>;
}

export class JsonCatalogRepository implements CatalogRepository {
  private readonly snapshot: CatalogData;

  constructor(data: unknown = catalogData) {
    this.snapshot = CatalogDataSchema.parse(data);
  }

  async getCatalogSnapshot(): Promise<CatalogData> {
    return this.snapshot;
  }

  async getProductBySlug(slug: string): Promise<CatalogProduct | null> {
    return this.snapshot.products.find((product) => product.slug === slug) ?? null;
  }
}

export const catalogRepository: CatalogRepository = new JsonCatalogRepository();
