import type { CatalogProduct } from "./schema";

export interface CatalogFilters {
  query: string;
  categoryId: string | null;
}

export function normalizeCatalogQuery(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function filterCatalogProducts(
  products: readonly CatalogProduct[],
  filters: CatalogFilters,
): CatalogProduct[] {
  const query = normalizeCatalogQuery(filters.query);

  return products.filter((product) => {
    const matchesCategory =
      filters.categoryId === null ||
      product.categoryId === filters.categoryId;
    const searchableText = normalizeCatalogQuery(
      `${product.name} ${product.originalName ?? ""}`,
    );
    const matchesQuery = query.length === 0 || searchableText.includes(query);

    return matchesCategory && matchesQuery;
  });
}
