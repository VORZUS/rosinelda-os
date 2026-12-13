import manifest from "@/lib/media/contest-release.json";
import { contestProductMedia } from "@/lib/media/contest-release";
import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { StatusNotice } from "@/components/public/status-notice";
import { ProductPhoto } from "@/components/public/product-photo";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { ContestVideo } from "@/components/public/contest-video";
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
    `Consulta la información disponible de ${product.name} en el catálogo de La Rosinelda. Los datos comerciales pendientes se identifican en la ficha.`;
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

  const commercialStatus =
    product.commercialStatus === "demostracion" ? "de demostración" : product.commercialStatus === "pendiente_confirmacion"
      ? "pendiente de confirmación"
      : "confirmada";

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
            <ProductPhoto
              alt={(officialPhoto && official && "photoAlt" in official ? official.photoAlt : media?.photoAlt) ?? `Fotografía oficial pendiente para ${product.name}`}
              assetId={media?.photoId}
              className="aspect-[4/3] border border-border shadow-card"
              imageUrl={product.imageUrl}
              intrinsicHeight={media?.photoHeight}
              intrinsicWidth={media?.photoWidth}
              localContestPreview={isLocalContestMediaEnabled()}
              responsiveSource={officialPhoto ? contestProductMedia(product.id, "photo-640") : undefined}
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </FadeIn>
          <FadeIn className="space-y-6" delay={0.06}>
            <div>
              <p className="text-sm font-medium text-primary">
                {category.name} · categoría {category.status}
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {product.name}
              </h1>
            </div>

            <StatusNotice>
              Identificación {product.identificationStatus}; categoría{" "}
              {category.status}. La información comercial permanece{" "}
              {commercialStatus}.
            </StatusNotice>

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
              <div className="sm:col-span-2">
                <dt className="font-medium text-muted">Descripción</dt>
                <dd className="mt-1 text-foreground">
                  {product.description ??
                    "Descripción vigente pendiente de confirmación."}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-medium text-muted">Ingredientes</dt>
                <dd className="mt-1 text-foreground">
                  {product.ingredients?.join(", ") ??
                    "Información pendiente de confirmación."}
                </dd>
              </div>
            </dl>

            {product.historicalReferences.length > 0 ? (
              <section
                aria-labelledby="historical-references-title"
                className="rounded-card border border-border p-5"
              >
                <h2
                  className="text-sm font-semibold text-foreground"
                  id="historical-references-title"
                >
                  Referencias históricas · no vigentes
                </h2>
                <ul className="mt-3 space-y-3">
                  {product.historicalReferences.map((reference) => (
                    <li
                      className="text-sm leading-6 text-muted"
                      key={`${reference.date}-${reference.sourceIds.join("-")}`}
                    >
                      {reference.date}: {reference.summary}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <ContestVideo
              assetId={media?.videoId ?? null}
              description={officialVideo && "videoDescription" in official ? official.videoDescription : media?.videoDescription ?? null}
              releaseProductId={officialVideo ? product.id : undefined}
              posterPhotoId={media?.videoPosterPhotoId ?? null}
              title={product.name}
            />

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
