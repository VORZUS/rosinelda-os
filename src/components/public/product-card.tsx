import manifest from "@/lib/media/contest-release.json";
import { contestProductMedia } from "@/lib/media/contest-release";
import Link from "next/link";

import type { CatalogCategory, CatalogProduct } from "@/lib/catalog/schema";
import { contestAssetsByProductId } from "@/lib/media/contest-assets.generated";

import { ProductPhoto } from "./product-photo";

export function ProductCard({
  product,
  category,
  localContestPreview = false,
}: {
  product: CatalogProduct;
  category: CatalogCategory;
  localContestPreview?: boolean;
}) {
  const isDemo = product.commercialStatus === "demostracion";
  const commercialStatus =
    isDemo ? "de demostración" : product.commercialStatus === "pendiente_confirmacion"
      ? "pendiente de confirmación"
      : "confirmada";
  const statusLabel =
    isDemo ? "Demostración" : product.commercialStatus === "pendiente_confirmacion"
      ? "En revisión"
      : product.identificationStatus === "manual"
        ? "Dato manual"
        : "Confirmado";
  const media = contestAssetsByProductId[product.id];
  const official = manifest[product.id as keyof typeof manifest];
  const officialPhoto = product.imageUrl === "/api/v1/media/vibe-" + product.id;

  return (
    <article className="group min-w-0 rounded-card border border-border bg-surface p-3 transition-transform duration-200 hover:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none sm:p-4">
      <Link
        aria-label={`Ver ficha de ${product.name}${isDemo ? " (demostración)" : ""}`}
          className="block rounded-control focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        href={`/catalogo/${product.slug}`}
      >
        <ProductPhoto
          alt={(officialPhoto && official && "photoAlt" in official ? official.photoAlt : media?.photoAlt) ?? `Fotografía oficial pendiente para ${product.name}`}
          assetId={media?.photoId}
          className="aspect-[4/3] border border-border"
          imageUrl={product.imageUrl}
          intrinsicHeight={media?.photoHeight}
          intrinsicWidth={media?.photoWidth}
          localContestPreview={localContestPreview}
          responsiveSource={officialPhoto ? contestProductMedia(product.id, "photo-640") : undefined}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
        />
        <div className="flex items-start justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              {category.name} · categoría {category.status}
            </p>
            <h3 className="mt-1.5 truncate text-lg font-bold tracking-tight text-primary transition-colors group-hover:text-accent">
              {product.name}
            </h3>
            <p className="mt-1 text-xs text-muted">
              Identificación {product.identificationStatus} · datos comerciales{" "}
              {commercialStatus}
            </p>
          </div>
          <span className="mt-1 inline-flex shrink-0 rounded-full border border-primary bg-caution-soft px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-primary">
            {statusLabel}
          </span>
        </div>
      </Link>
    </article>
  );
}
