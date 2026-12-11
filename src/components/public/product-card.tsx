import Link from "next/link";

import type { PublicCatalogItem } from "@/lib/contracts/public";

import { ProductPhoto } from "./product-photo";

export function ProductCard({ product }: { product: PublicCatalogItem }) {
  return (
    <article className="group min-w-0">
      <Link
        aria-label={`Ver ficha de demostración: ${product.name}`}
        className="block rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        href={`/catalogo/${product.slug}`}
      >
        <ProductPhoto
          alt={`Imagen de demostración para ${product.name}`}
          className="aspect-[4/3] transition-transform duration-300 group-hover:scale-[1.01] motion-reduce:transform-none"
          imageUrl={product.imageUrl}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
        />
        <div className="flex items-start justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-[0.12em] text-muted">
              {product.category} · demostración
            </p>
            <h3 className="mt-1.5 truncate text-lg font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary">
              {product.name}
            </h3>
          </div>
          <span className="mt-1 inline-flex shrink-0 rounded-full border border-accent/20 bg-accent-soft px-2.5 py-1 text-[0.65rem] font-semibold uppercase tracking-wide text-foreground">
            Demo
          </span>
        </div>
      </Link>
    </article>
  );
}
