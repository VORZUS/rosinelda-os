import { AutoplayFilm } from "@/components/public/autoplay-film";
import { SeasonHeadline } from "@/components/public/season-surface";
import { ProductPhoto } from "@/components/public/product-photo";
import { contestProductMedia } from "@/lib/media/contest-release";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ArrowRight, ArrowUpRight, Clock3, IceCreamBowl } from "lucide-react";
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
  const cover = catalog.products.find(product => product.id === "copa-tropical" && (localMedia || product.imageUrl));
  const demoCampaign = publicContent.promotions.some(promotion => promotion.title === "Promoción ficticia del concurso");
  const promotions = publicContent.promotions.filter(promotion => promotion.title !== "Promoción ficticia del concurso");
  const campaignProducts = [
    { id: "copa-amor", day: "Martes dulces", title: "Copa Amor", description: "Un antojo para disfrutar entre semana.", before: "$4,50", price: "$3,75", saving: "Ahorra $0,75 por copa" },
    { id: "copa-payaso", day: "Domingos · En familia", title: "Domingo de sonrisas.", description: "Copa Payaso", before: "$3,25", price: "$2,75", saving: "Ahorra $0,50" },
    { id: "crepes", day: "Tardes · Para compartir", title: "La hora más dulce.", description: "Frozen + crepe", before: "$8,00", price: "$6,90", saving: "Combo de 2 productos" },
  ];

  return (
    <PublicFrame>
      <section className="cinema-hero">
        <div className="cinema-layout">
          <div className="cinema-copy">
            <p className="cinema-kicker">Ibarra, Ecuador <span aria-hidden="true">·</span> Desde 1988</p>
            <div aria-label="Información rápida de La Rosinelda" className="mb-3 mt-2 flex flex-wrap items-center gap-2">
              <Link href="#contacto" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[#f5ddb2]/35 bg-[#291a13] px-4 text-sm font-semibold text-[#fff5e8] transition-colors hover:bg-[#422717] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fbd356]">
                <Clock3 aria-hidden="true" className="size-4 shrink-0" /> Consulta horarios
              </Link>
              {cover ? (
                <Link href={`/catalogo/${cover.slug}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#fbd356] px-4 text-sm font-semibold text-[#40250e] transition-colors hover:bg-[#ffe18b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fff5e8]">
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-current" />
                  <span>De la carta: <strong>{cover.name}</strong></span>
                  <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
                </Link>
              ) : null}
            </div>
            <SeasonHeadline />
            <p className="cinema-intro">Una tradición de Ibarra, servida copa a copa. Una vitrina cálida para descubrir nuestros sabores.</p>
            <div className="cinema-actions">
              <Link className="cinema-cta" href="#catalogo">Ver la carta <ArrowRight aria-hidden="true" size={19} /></Link>
              <Link className="cinema-cta cinema-cta-outline" href="#historia">Nuestra historia</Link>
            </div>
          </div>
          <AutoplayFilm title="PAILO" caption="El placer de saborear" source={contestProductMedia("brand", "pailo")}>
            {cover ? (
              <ProductPhoto alt={cover.name} priority fit="cover"
                className="size-full !rounded-none !bg-[var(--season-nav,#2b170e)]" sizes="(max-width: 960px) 100vw, 64vw"
                assetId={"product-photo-" + cover.id} localContestPreview={localMedia}
                imageUrl={cover.imageUrl} responsiveSource={cover.imageUrl === "/api/v1/media/vibe-" + cover.id ? contestProductMedia(cover.id, "photo-640") : undefined} />
            ) : <div className="grid size-full place-items-center bg-primary"><IceCreamBowl aria-hidden="true" size={84} /></div>}
          </AutoplayFilm>
        </div>
      </section>
      <div className="evo-strip"><span>Hecho en Ibarra</span><span>✦ El placer de saborear ✦</span><span>Desde 1988</span></div>
      {hero && <section id="destacado" className="evo-featured-section" aria-labelledby="featured-copa-title">
        <div className="evo-featured">
          <div>
            <p className="cinema-kicker">La copa de la casa</p>
            <h2 id="featured-copa-title">Un clásico que <em>se disfruta.</em></h2>
            {hero.description && <p className="mt-3 text-muted">{hero.description}</p>}
            <Link className="cinema-cta cinema-cta-outline" href={`/catalogo/${hero.slug}`}>Descubrir más <ArrowRight aria-hidden="true" size={18} /></Link>
          </div>
          <AutoplayFilm title={hero.name} source={contestProductMedia(hero.id, "video")}>
            <ProductPhoto alt={hero.name} assetId={"product-photo-" + hero.id} localContestPreview={localMedia}
              imageUrl={hero.imageUrl} responsiveSource={contestProductMedia(hero.id, "photo-640")}
              className="size-full !rounded-none" fit="cover" />
          </AutoplayFilm>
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
            {demoCampaign && <>
              <div className="evo-campaign-grid evo-campaign-demo">
                {campaignProducts.map((offer, index) => {
                  const product = catalog.products.find(item => item.id === offer.id);
                  if (!product) return null;
                  return <article className={index === 0 ? "evo-campaign-feature" : "evo-campaign-ticket"} key={offer.id}>
                    <div className="evo-campaign-copy">
                      <span className="evo-campaign-day">{offer.day}</span>
                      <h3>{offer.title}</h3>
                      <p>{offer.description}</p>
                      <Link className="mt-3 inline-block whitespace-nowrap font-semibold underline underline-offset-4" href={`/catalogo/${product.slug}`}>Descubrir ↗</Link>
                    </div>
                    <ProductPhoto alt={product.name} imageUrl={product.imageUrl} assetId={"product-photo-" + product.id}
                      localContestPreview={localMedia} className="evo-campaign-image !rounded-none" fit="cover" />
                    <div className="evo-campaign-price"><small>Antes <del>{offer.before}</del></small><strong>{offer.price}</strong><small>{offer.saving}</small></div>
                  </article>;
                })}
              </div>
              <p className="mx-auto mt-4 max-w-[1040px] text-xs text-muted">Precios y promociones ilustrativos para la demostración. No son ofertas vigentes del local.</p>
            </>}
            {promotions.length ? <div className="evo-campaign-grid">
              {promotions.map((promotion, index) => {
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
            </div> : !demoCampaign && <p className="mt-4 text-muted">Por ahora no hay promociones disponibles.</p>}
          </div>
      </section>

      <section
        aria-labelledby="catalogo-title"
        className="scroll-mt-24 border-y border-border bg-surface"
        id="catalogo"
      >
        <div className="evo-home-catalog space-y-6">
          <FadeIn>
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
              <div>
                <p className="cinema-kicker">
                  Nuestra vitrina
                </p>
                <h2
                  className="evo-section-title"
                  id="catalogo-title"
                >
                  La carta <em>en movimiento.</em>
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
                  {catalog.products.length} productos y{" "}
                  {catalog.categories.length} categorías para explorar.
                </p>
              </div>
              <Link
                className="cinema-cta mt-0! w-fit shrink-0"
                href="/catalogo"
              >
                Explorar catálogo completo
                <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </div>
          </FadeIn>
          <FadeIn delay={0.12}>
            <ProductGrid
              categories={catalog.categories}
              localContestPreview={localMedia}
              products={catalog.products}
            />
          </FadeIn>
          <div className="flex justify-center">
            <Link className="cinema-cta mt-0!" href="/catalogo">
              Explorar catálogo completo
              <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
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

      <PublicContactSection contact={catalog.contact} />
    </PublicFrame>
  );
}
