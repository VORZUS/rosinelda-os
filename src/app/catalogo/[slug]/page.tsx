import manifest from "@/lib/media/contest-release.json";
import { contestProductMedia } from "@/lib/media/contest-release";
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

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
  const officialVideo = process.env.ROSI_BLOB_PUBLIC_MEDIA === "1" &&
    official && "video" in official.assets && product.identificationStatus === "documentada";

  const local = isLocalContestMediaEnabled();
  const frame = officialVideo && !officialPhoto && ["mocaccino", "granizado-natural"].includes(product.id);
  const video = officialVideo ? contestProductMedia(product.id, "video") : local && media?.videoId ? "/api/contest-media/" + media.videoId : undefined;
  const poster = officialVideo ? contestProductMedia(product.id, "poster-640") : undefined;

  return (
    <PublicFrame>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-20">
        <Link
          className="inline-flex min-h-10 items-center gap-2 rounded-control px-2 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus"
          href="/catalogo"
        >
          <ArrowLeft aria-hidden="true" size={17} />
          Volver al catálogo
        </Link>

        <div className="mt-7 grid items-start gap-8 lg:grid-cols-2 lg:gap-14">
          <FadeIn>
            <ProductGallery title={product.name} video={video} poster={poster} description={officialVideo && "videoDescription" in official ? official.videoDescription : media?.videoDescription}>
            <ProductPhoto
              alt={frame ? `Fotograma del video de ${product.name}` : (officialPhoto && official && "photoAlt" in official ? official.photoAlt : media?.photoAlt) ?? `Fotografía oficial pendiente para ${product.name}`}
              assetId={media?.photoId}
              className="aspect-[4/3] border border-border shadow-card"
              imageUrl={product.imageUrl}
              intrinsicHeight={media?.photoHeight}
              intrinsicWidth={media?.photoWidth}
              localContestPreview={isLocalContestMediaEnabled()}
              responsiveSource={frame ? poster : officialPhoto ? contestProductMedia(product.id, "photo-640") : undefined}
              fit={product.id === "copa-tropical" ? "contain" : "cover"}
              responsiveWidths={frame ? [320, 640] : undefined}
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
            </ProductGallery>
          </FadeIn>
          <FadeIn className="space-y-6" delay={0.06}>
            <div>
              <p className="text-sm font-medium text-primary">
                {category.name}
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {product.name}
              </h1>
            </div>

            {product.description && <p className="text-base leading-7 text-muted">{product.description}</p>}

            <dl className="grid gap-3 rounded-card border border-border bg-surface p-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="font-medium text-muted">Precio</dt>
                <dd className="mt-1 text-foreground">
                  {product.priceCents === null
                    ? "Pendiente de confirmación"
                    : priceFormatter.format(product.priceCents / 100)}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-muted">Disponibilidad</dt>
                <dd className="mt-1 text-foreground">
                  {product.availability === null
                    ? "Pendiente de confirmación"
                    : product.availability
                      ? "Disponible"
                      : "No disponible"}
                </dd>
              </div>
            </dl>

            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              href="/catalogo"
            >
              Volver al catálogo
            </Link>
          </FadeIn>
        </div>
      </div>
    </PublicFrame>
  );
}
