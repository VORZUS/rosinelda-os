import type { PublicCatalogItem } from "@/lib/contracts/public";

import { ProductCard } from "./product-card";

export function ProductGrid({
  products,
}: {
  products: readonly PublicCatalogItem[];
}) {
  return (
    <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}
