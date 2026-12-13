import type { CatalogCategory, CatalogProduct } from "@/lib/catalog/schema";

import { ProductCard } from "./product-card";

export function ProductGrid({
  products,
  categories,
  localContestPreview = false,
}: {
  products: readonly CatalogProduct[];
  categories: readonly CatalogCategory[];
  localContestPreview?: boolean;
}) {
  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => {
        const category = categories.find(
          (item) => item.id === product.categoryId,
        );

        if (!category) {
          throw new Error(`Missing category for product ${product.id}`);
        }

        return (
          <ProductCard
            category={category}
            key={product.id}
            localContestPreview={localContestPreview}
            product={product}
          />
        );
      })}
    </div>
  );
}
