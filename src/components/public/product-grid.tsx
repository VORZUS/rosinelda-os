import type { CatalogCategory, CatalogProduct } from "@/lib/catalog/schema";

import { ProductCard } from "./product-card";

export function ProductGrid({
  products,
  categories,
}: {
  products: readonly CatalogProduct[];
  categories: readonly CatalogCategory[];
}) {
  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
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
            product={product}
          />
        );
      })}
    </div>
  );
}
