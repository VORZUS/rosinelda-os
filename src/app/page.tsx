import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { PublicContactSection } from "@/components/public/contact-section";
import { StatusNotice } from "@/components/public/status-notice";
import { ProductGrid } from "@/components/public/product-grid";
import { ProductPhoto } from "@/components/public/product-photo";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { databaseCatalogRepository } from "@/server/catalog/repository";
import { createServerDatabaseClient } from "@/server/db/client";
import { getPublicContent } from "@/server/dashboard/public-content";
import { contestAssetsByProductId } from "@/lib/media/contest-assets.generated";
import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";

export const metadata: Metadata = {
  title: "Heladería artesanal en Ibarra",
  description: "Conoce la historia documentada de La Rosinelda, explora el catálogo e infórmate sobre promociones vigentes.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "La Rosinelda · De la paila a la copa",
    description: "Historia, catálogo y promociones vigentes de La Rosinelda en Ibarra.",
    url: "/",
  },
};

const coverMedia = contestAssetsByProductId["copa-rosinelda"];

const localBusinessJsonLd = {
  "@context": "https://schema.org",
  "@type": "IceCreamShop",
  name: "La Rosinelda",
  description: "Heladería, cafetería y frutería en Ibarra, con historia documentada desde 1988.",
  foundingDate: "1988",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Ibarra",
    addressRegion: "Imbabura",
    addressCountry: "EC",
  },
  areaServed: "Ibarra, Imbabura, Ecuador",
};

export default function PublicHomePage() {
  return (
    <Suspense
      fallback={
        <PublicFrame>
          <p aria-live="polite" className="mx-auto max-w-7xl px-4 py-16 text-sm text-muted" role="status">
            Cargando contenido público…
          </p>
        </PublicFrame>
      }
    >
      <PublicHomeContent />
    </Suspense>
  );
}

async function PublicHomeContent() {
  await connection();
  const [catalog, publicContent] = await Promise.all([
    databaseCatalogRepository.getCatalogSnapshot(),
    (async () => {
      try {
        const client = await createServerDatabaseClient();
        return await getPublicContent(client);
      } catch {
        return { announcement: null, promotions: [] };
      }
    })(),
  ]);

  return (
    <PublicFrame>
      <script
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessJsonLd).replace(/</g, "\\u003c") }}
        type="application/ld+json"
      />
      <section className="relative isolate overflow-hidden bg-surface text-foreground">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-12 top-2 hidden size-[30rem] rounded-full border-[3px] border-primary/20 lg:block"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-0 top-14 hidden size-[23rem] rounded-full border-2 border-info/50 lg:block"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8 lg:py-20">
          <FadeIn className="relative z-10">
            <p className="inline-flex items-center gap-2 rounded-full bg-caution-soft px-4 py-2 text-xs font-extrabold uppercase tracking-[0.16em] text-primary">
              <Sparkles aria-hidden="true" className="text-accent" size={15} />
              Hecho en Ibarra · desde 1988
            </p>
            <h1 className="mt-6 max-w-2xl font-editorial text-5xl font-extrabold leading-[1.02] tracking-[-0.055em] text-primary sm:text-6xl lg:text-7xl">
              De la paila a la copa
            </h1>
            <span aria-hidden="true" className="mt-6 block h-2 w-28 rounded-full bg-accent" />
            <p className="mt-5 max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">
              La historia de La Rosinelda en {catalog.history.city} está documentada desde{" "}
              {catalog.history.openingYear}. Explora los nombres identificados
              mientras la información comercial se confirma.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control bg-accent px-6 text-sm font-extrabold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transform-none motion-reduce:transition-none"
                href="/catalogo"
              >
                Ver catálogo
                <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <Link
                className="inline-flex min-h-12 items-center justify-center rounded-control border-2 border-primary px-5 text-sm font-bold text-primary transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                href="#historia"
              >
                Conocer la historia
              </Link>
            </div>
            <p className="mt-5 text-xs leading-5 text-muted">
              Categorías propuestas. El Vibe Pack puede mostrarse en la vista
              local del concurso; la publicación comercial de medios sigue
              pendiente de aprobación del propietario.
            </p>
          </FadeIn>

          <FadeIn className="relative mx-auto w-full max-w-xl" delay={0.08}>
            <div className="relative rounded-[2rem] bg-info-soft p-4 sm:p-7">
              <div aria-hidden="true" className="absolute -right-3 -top-3 size-16 rounded-full border-[5px] border-caution-soft sm:-right-5 sm:-top-5 sm:size-24" />
              <ProductPhoto
              alt={coverMedia.photoAlt ?? "Fotografía de Copa Rosinelda"}
              assetId={coverMedia.photoId}
                className="aspect-[5/4] rounded-[1.5rem] border-2 border-primary bg-surface shadow-card"
                imageUrl={null}
              intrinsicHeight={coverMedia.photoHeight}
              intrinsicWidth={coverMedia.photoWidth}
              localContestPreview={isLocalContestMediaEnabled()}
              priority
                sizes="(max-width: 1024px) 90vw, 42vw"
              />
              <div className="absolute bottom-8 left-8 rounded-control border-2 border-primary bg-caution-soft px-4 py-3 text-xs font-bold leading-5 text-primary shadow-card sm:bottom-11 sm:left-11">
                El placer de saborear · Ibarra
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {publicContent.announcement ? (
        <section aria-labelledby="announcement-title" className="border-b border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Anuncio</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight" id="announcement-title">{publicContent.announcement.title}</h2>
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-muted">{publicContent.announcement.body}</p>
          </div>
        </section>
      ) : null}

      {publicContent.promotions.length ? (
        <section aria-labelledby="promotions-title" className="border-b border-border bg-background">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Vigentes</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight" id="promotions-title">Promociones</h2>
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {publicContent.promotions.map((promotion) => (
                <article className="rounded-card border border-border bg-surface p-5" key={promotion.id}>
                  <h3 className="font-semibold">{promotion.title}</h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted">{promotion.description}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section
        aria-labelledby="historia-title"
        className="scroll-mt-24 bg-background"
        id="historia"
      >
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20 lg:px-8 lg:py-24">
          <FadeIn>
            <p className="text-sm font-medium text-primary">
              Una historia artesanal
            </p>
            <p
              aria-label="Desde 1988"
              className="mt-4 text-6xl font-semibold tracking-tight text-primary sm:text-7xl"
            >
              {catalog.history.openingYear}
            </p>
          </FadeIn>
          <FadeIn delay={0.05}>
            <h2
              className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl"
              id="historia-title"
            >
              Una historia que se cuenta con cuidado.
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted">
              La operación en {catalog.history.city} está documentada desde{" "}
              {catalog.history.openingYear}. Las referencias históricas se
              muestran como tales y no se presentan como información vigente.
            </p>
            <ol className="mt-8 grid gap-3 sm:grid-cols-2">
              {catalog.history.milestones.map((milestone) => (
                <li
                  className="rounded-card border border-border bg-surface p-4"
                  key={milestone.id}
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                    {milestone.status === "historica"
                      ? "Referencia histórica"
                      : "Información documentada"}
                    {milestone.year
                      ? ` · ${milestone.year}`
                      : milestone.date
                        ? ` · ${milestone.date}`
                        : ""}
                  </p>
                  <h3 className="mt-2 text-sm font-semibold text-foreground">
                    {milestone.title}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-muted">
                    {milestone.summary}
                  </p>
                </li>
              ))}
            </ol>
          </FadeIn>
        </div>
      </section>

      <section
        aria-labelledby="catalogo-title"
        className="scroll-mt-24 border-y border-border bg-surface"
        id="catalogo"
      >
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <FadeIn>
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <p className="text-sm font-medium text-primary">
                  Selección visual
                </p>
                <h2
                  className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
                  id="catalogo-title"
                >
                  Catálogo conectado
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
                  {catalog.products.length} productos y{" "}
                  {catalog.categories.length} categorías visibles en el catálogo
                  persistido. La información pendiente se identifica en cada ficha.
                </p>
              </div>
              <Link
                className="inline-flex min-h-11 w-fit items-center gap-2 rounded-control px-3 text-sm font-semibold text-primary transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-focus"
                href="/catalogo"
              >
                Ver catálogo
                <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </div>
          </FadeIn>
          <FadeIn delay={0.08}>
            <StatusNotice>
              Los nombres documentados se distinguen de los datos ingresados
              manualmente. Las fotografías oficiales del Vibe Pack se limitan
              a la vista local del concurso; la publicación comercial espera
              aprobación del propietario.
            </StatusNotice>
          </FadeIn>
          <FadeIn delay={0.12}>
            <ProductGrid
              categories={catalog.categories}
              localContestPreview={isLocalContestMediaEnabled()}
              products={catalog.products.slice(0, 3)}
            />
          </FadeIn>
        </div>
      </section>

      <PublicContactSection contact={catalog.contact} />
    </PublicFrame>
  );
}
