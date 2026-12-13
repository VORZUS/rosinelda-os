import manifest from "@/lib/media/contest-release.json";
import { contestProductMedia } from "@/lib/media/contest-release";
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ExpressAdd } from "@/components/public/express-cart";
import { ProductGallery } from "@/components/public/product-gallery";
import { ProductPhoto } from "@/components/public/product-photo";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { contestAssetsByProductId } from "@/lib/media/contest-assets.generated";
import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";
import { publicCatalogPageRepository } from "@/server/catalog/repository";

const priceFormatter = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const product = await publicCatalogPageRepository.getProductBySlug(slug);
  if (!product) return { title: "Producto no encontrado", robots: { index: false } };
  if (product.identificationStatus === "demostracion") {
    return { title: product.name, robots: { index: false, follow: false } };
  }
  const description = product.description ??
    `Consulta la información disponible de ${product.name} en el catálogo de La Rosinelda.`;
  return {
    title: `${product.name} · catálogo`,
    description,
    alternates: { canonical: `/catalogo/${encodeURIComponent(product.slug)}` },
    openGraph: { title: `${product.name} · La Rosinelda`, description, url: `/catalogo/${encodeURIComponent(product.slug)}` },
  };
}

export default function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <PublicFrame>
          <p aria-live="polite" className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted" role="status">
            Cargando ficha…
          </p>
        </PublicFrame>
      }
    >
      <ProductPageContent params={params} />
    </Suspense>
  );
}

async function ProductPageContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const { slug } = await params;
  const product = await publicCatalogPageRepository.getProductBySlug(slug);

  if (!product) notFound();

  const catalog = await publicCatalogPageRepository.getCatalogSnapshot();
  const category = catalog.categories.find(
    (item) => item.id === product.categoryId,
  );

  if (!category) notFound();
  const media = contestAssetsByProductId[product.id];
  const official = manifest[product.id as keyof typeof manifest];
  const officialPhoto = product.imageUrl === "/api/v1/media/vibe-" + product.id;
  const officialVideo = official && "video" in official.assets && product.identificationStatus === "documentada";

  const local = isLocalContestMediaEnabled();
  const frame = officialVideo && !officialPhoto && ["mocaccino", "granizado-natural"].includes(product.id);
  const video = officialVideo ? contestProductMedia(product.id, "video") : local && media?.videoId ? "/api/contest-media/" + media.videoId : undefined;
  const poster = officialVideo ? contestProductMedia(product.id, "poster-640") : undefined;

  return (
    <PublicFrame>
      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <Link
          className="inline-flex min-h-10 items-center gap-2 rounded-control px-2 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus"
          href="/catalogo"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          Volver al catálogo
        </Link>

        <div className="editorial-detail product-detail mt-4">
          <header className="product-detail-heading">
            <p className="cinema-kicker">{category.name}</p>
            <h1 className="mt-2 text-4xl leading-none font-semibold tracking-tight sm:text-5xl">{product.name}</h1>
          </header>

          <FadeIn className="product-detail-media">
            <ProductGallery title={product.name} video={video} poster={poster} description={officialVideo && "videoDescription" in official ? official.videoDescription : media?.videoDescription}>
              <ProductPhoto
                alt={frame ? `Fotograma del video de ${product.name}` : (officialPhoto && official && "photoAlt" in official ? official.photoAlt : media?.photoAlt) ?? product.name}
                assetId={media?.photoId}
                className={video ? "size-full !rounded-none" : "aspect-[4/3] shadow-card"}
                imageUrl={product.imageUrl}
                intrinsicHeight={media?.photoHeight}
                intrinsicWidth={media?.photoWidth}
                localContestPreview={local}
                responsiveSource={frame ? poster : officialPhoto ? contestProductMedia(product.id, "photo-640") : undefined}
                fit={video ? "cover" : "contain"}
                responsiveWidths={frame ? [320, 640] : undefined}
                sizes="(max-width: 767px) 100vw, 56vw"
              />
            </ProductGallery>
          </FadeIn>

          <div className="product-detail-info space-y-4">
            <dl className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <div>
                <dt className="sr-only">Precio</dt>
                <dd className="text-2xl font-bold text-primary">
                  {product.priceCents === null ? "Precio por confirmar" : priceFormatter.format(product.priceCents / 100)}
                </dd>
              </div>
              <div>
                <dt className="sr-only">Disponibilidad</dt>
                <dd className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted">
                  <span aria-hidden="true" className={`size-1.5 rounded-full ${product.availability === true ? "bg-[var(--season-status,#7DCBE3)]" : "bg-current"}`} />
                  {product.availability === null ? "Disponibilidad por confirmar" : product.availability ? "Disponible" : "No disponible"}
                </dd>
              </div>
            </dl>
            {product.description && <p className="max-w-prose text-base leading-7 text-muted">{product.description}</p>}
            <ExpressAdd product={{ id: product.id, name: product.name, priceCents: product.priceCents ?? 0,
              available: product.availability === true && product.priceCents !== null && product.identificationStatus !== "demostracion",
              image: officialPhoto || frame ? contestProductMedia(product.id, frame && !officialPhoto ? "poster-320" : "photo-320") : product.imageUrl }} />
            <Link className="cinema-cta mt-0! w-fit" href="/catalogo">
              Explorar más productos <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </div>
      </div>
    </PublicFrame>
  );
}
