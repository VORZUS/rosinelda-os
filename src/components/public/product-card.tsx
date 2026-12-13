import { ProductPreview } from "./product-preview";
import manifest from "@/lib/media/contest-release.json";
import { contestProductMedia } from "@/lib/media/contest-release";
import Link from "next/link";

import type { CatalogCategory, CatalogProduct } from "@/lib/catalog/schema";
import { contestAssetsByProductId } from "@/lib/media/contest-assets.generated";

import { ExpressAdd } from "./express-cart";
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
  const media = contestAssetsByProductId[product.id];
  const official = manifest[product.id as keyof typeof manifest];
  const frame = ["mocaccino", "granizado-natural"].includes(product.id) && product.identificationStatus === "documentada";
  const officialPhoto = product.imageUrl === "/api/v1/media/vibe-" + product.id;

  const documentedVideo = official && "video" in official.assets && product.identificationStatus === "documentada";
  const video = documentedVideo ? contestProductMedia(product.id, "video")
    : localContestPreview && media?.videoId ? "/api/contest-media/" + media.videoId : undefined;

  return (
    <ProductPreview source={video} title={product.name} className="editorial-product group min-w-0 rounded-card border border-border bg-surface p-3 transition-colors motion-reduce:transition-none sm:p-4">
      <Link
        aria-label={`Ver ficha de ${product.name}`}
          className="block rounded-control focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        href={`/catalogo/${product.slug}`}
      >
        <ProductPhoto
          alt={frame ? `Fotograma del video de ${product.name}` : (official && "photoAlt" in official ? official.photoAlt : media?.photoAlt) ?? product.name}
          assetId={media?.photoId ?? (documentedVideo || officialPhoto ? "product-photo-" + product.id : undefined)}
          className="aspect-[4/3] bg-[var(--season-thumbnail,#eee0cb)]"
          imageUrl={product.imageUrl}
          intrinsicHeight={media?.photoHeight}
          intrinsicWidth={media?.photoWidth}
          localContestPreview={localContestPreview}
          responsiveSource={officialPhoto || frame ? contestProductMedia(product.id, frame && !officialPhoto ? "poster-640" : "photo-640") : undefined}
          fit="cover"
          responsiveWidths={frame && !officialPhoto ? [320, 640] : undefined}
          sizes="(max-width: 640px) 90vw, (max-width: 1024px) 45vw, 30vw"
        />
        <div className="flex items-start justify-between gap-3 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted">
              {category.name}
            </p>
            <h3 className="mt-1.5 truncate text-2xl font-bold tracking-tight text-primary transition-colors group-hover:text-accent">
              {product.name}
            </h3>
            {product.priceCents !== null && <p className="mt-1 font-bold tabular-nums text-primary">{new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(product.priceCents / 100)}</p>}
            {product.description && <p className="mt-1 text-sm text-muted">{product.description}</p>}
          </div>
        </div>
      </Link>
      <ExpressAdd product={{ id: product.id, name: product.name, priceCents: product.priceCents ?? 0,
        available: product.availability === true && product.priceCents !== null && product.identificationStatus !== "demostracion",
        image: officialPhoto || frame ? contestProductMedia(product.id, frame && !officialPhoto ? "poster-320" : "photo-320") : product.imageUrl }} />
    </ProductPreview>
  );
}
