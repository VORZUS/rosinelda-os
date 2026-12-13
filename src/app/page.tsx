import { PailoHero } from "@/components/public/pailo-hero";
import { SeasonHeadline } from "@/components/public/season-surface";
import { ProductPhoto } from "@/components/public/product-photo";
import { contestProductMedia } from "@/lib/media/contest-release";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, IceCreamBowl } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";

import { PublicContactSection } from "@/components/public/contact-section";
import { ProductGrid } from "@/components/public/product-grid";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { databaseCatalogRepository } from "@/server/catalog/repository";
import { createServerDatabaseClient } from "@/server/db/client";
import { getPublicContent } from "@/server/dashboard/public-content";
import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";

export const metadata: Metadata = {
  title: "Heladería artesanal en Ibarra",
  description: "Explora el catálogo y las promociones de La Rosinelda.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "La Rosinelda · De la paila a la copa",
    description: "Catálogo y promociones de La Rosinelda en Ibarra.",
    url: "/",
  },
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

  const localMedia = isLocalContestMediaEnabled();
  const hero = catalog.products.find(product => product.id === "copa-rosinelda" &&
    (localMedia || product.imageUrl === "/api/v1/media/vibe-copa-rosinelda"));

  return (
    <PublicFrame>
      <section className="cinema-hero">
        <div className="cinema-layout">
          <div className="cinema-copy">
            <p className="cinema-kicker">Ibarra, Ecuador <span aria-hidden="true">·</span> Desde 1988</p>
            <SeasonHeadline />
            <p className="cinema-intro">Una tradición de Ibarra, servida copa a copa. Una vitrina cálida para descubrir nuestros sabores.</p>
            <div className="cinema-actions">
              <Link className="cinema-cta" href="/catalogo">Ver la carta <ArrowRight aria-hidden="true" size={19} /></Link>
              <Link className="cinema-cta cinema-cta-outline" href="#historia">Nuestra historia</Link>
            </div>
          </div>
          <PailoHero source={contestProductMedia("brand", "pailo")}>
            {hero ? (
              <ProductPhoto alt="Copa Rosinelda con helado y una fresa" priority fit="contain"
                className="size-full !rounded-none !bg-[#2b170e]" sizes="(max-width: 960px) 100vw, 64vw"
                assetId={"product-photo-" + hero.id} localContestPreview={localMedia}
                imageUrl={hero.imageUrl} responsiveSource={contestProductMedia(hero.id, "photo-640")} />
            ) : <div className="grid size-full place-items-center bg-primary"><IceCreamBowl aria-hidden="true" size={84} /></div>}
          </PailoHero>
        </div>
      </section>
      <div className="evo-strip"><span>Hecho en Ibarra</span><span>✦ El placer de saborear ✦</span><span>Desde 1988</span></div>
      {hero && <section className="mx-auto max-w-[1240px] px-6 py-12" aria-labelledby="featured-copa-title">
        <div className="evo-featured">
          <div>
            <p className="cinema-kicker">La copa de la casa</p>
            <h2 id="featured-copa-title">Un clásico que <em>se disfruta.</em></h2>
            {hero.description && <p className="mt-3 text-muted">{hero.description}</p>}
            <Link className="cinema-cta cinema-cta-outline" href={`/catalogo/${hero.slug}`}>Descubrir más <ArrowRight aria-hidden="true" size={18} /></Link>
          </div>
          <ProductPhoto alt={hero.name} assetId={"product-photo-" + hero.id} localContestPreview={localMedia}
            imageUrl={hero.imageUrl} responsiveSource={contestProductMedia(hero.id, "photo-640")}
            className="aspect-[16/10] !rounded-none !bg-[#2b170e]" fit="contain" />
        </div>
      </section>}

      {publicContent.announcement && publicContent.announcement.title !== "Demostración del concurso" ? (
        <section aria-labelledby="announcement-title" className="border-b border-border bg-surface">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-primary">Anuncio</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight" id="announcement-title">{publicContent.announcement.title}</h2>
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-7 text-muted">{publicContent.announcement.body}</p>
          </div>
        </section>
      ) : null}

      <section id="promociones" aria-labelledby="promotions-title" className="evo-promotions scroll-mt-28 border-b border-border">
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="evo-campaign-header">
            <div>
            <p className="cinema-kicker">Un gusto a precio especial</p>
            <h2 className="evo-section-title" id="promotions-title">Promociones <em>irresistibles.</em></h2>
            </div>
            <p className="max-w-xs text-sm text-muted">Descubre nuestras propuestas para compartir.</p>
            </div>
            {publicContent.promotions.length ? <div className="evo-campaign-grid">
              {publicContent.promotions.map((promotion, index) => {
                const product = catalog.products.find(item => item.id === promotion.productId);
                const imageUrl = promotion.assetId ? `/api/v1/media/${encodeURIComponent(promotion.assetId)}` : product?.imageUrl;
                return <article className={index === 0 ? "evo-campaign-feature" : "evo-campaign-ticket"} key={promotion.id}>
                  <div className="evo-campaign-copy">
                    <h3>{promotion.title}</h3>
                    <p className="whitespace-pre-line">{promotion.description}</p>
                    {product && <Link className="mt-3 inline-block font-semibold underline underline-offset-4" href={`/catalogo/${product.slug}`}>Descubrir {product.name} ↗</Link>}
                  </div>
                  {imageUrl || (localMedia && product) ? <ProductPhoto alt={product?.name ?? promotion.title} imageUrl={imageUrl ?? null}
                    assetId={!promotion.assetId && product ? "product-photo-" + product.id : undefined}
                    localContestPreview={localMedia} className="evo-campaign-image !rounded-none" fit={index === 0 ? "cover" : "contain"} />
                    : index === 0 && <div className="evo-campaign-image evo-campaign-placeholder" aria-hidden="true"><IceCreamBowl size={76} strokeWidth={1} /></div>}
                </article>;
              })}
            </div> : <p className="mt-4 text-muted">Por ahora no hay promociones disponibles.</p>}
          </div>
      </section>

      <section
        aria-labelledby="historia-title"
        className="scroll-mt-24 bg-[#eee0cb]"
        id="historia"
      >
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[0.7fr_1.3fr] lg:gap-20 lg:px-8 lg:py-24">
          <FadeIn>
            <p className="text-sm font-medium text-primary">
              Una historia artesanal
            </p>
          </FadeIn>
          <FadeIn delay={0.05}>
            <h2
              className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl"
              id="historia-title"
            >
              El oficio de hacer una copa
            </h2>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted">
              La Rosinelda funciona en Ibarra desde 1988, según el portal turístico municipal. «De la paila a la copa» conecta la preparación artesanal con el momento de compartir un helado.
            </p>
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
                  La carta en movimiento.
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
                  {catalog.products.length} productos y{" "}
                  {catalog.categories.length} categorías para explorar.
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
          <FadeIn delay={0.12}>
            <ProductGrid
              categories={catalog.categories}
              localContestPreview={localMedia}
              products={catalog.products.slice(0, 3)}
            />
          </FadeIn>
        </div>
      </section>

      <PublicContactSection contact={catalog.contact} />
    </PublicFrame>
  );
}
