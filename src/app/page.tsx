import { ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";
import Link from "next/link";

import { publicSiteConfig } from "@/config/public-site";
import { PublicContactSection } from "@/components/public/contact-section";
import { DemoNotice } from "@/components/public/demo-notice";
import { ProductGrid } from "@/components/public/product-grid";
import { ProductPhoto } from "@/components/public/product-photo";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { demoProducts } from "@/data/demo-products";

export default function PublicHomePage() {
  return (
    <PublicFrame>
      <section className="relative isolate overflow-hidden bg-primary text-primary-foreground">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-32 -top-40 size-[34rem] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-20 size-[26rem] rounded-full border border-white/10"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8 lg:py-24">
          <FadeIn className="relative z-10">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium tracking-wide text-white/90">
              <Sparkles aria-hidden="true" size={14} />
              Historia artesanal desde 1988
            </p>
            <h1 className="mt-6 max-w-2xl text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              {publicSiteConfig.slogan}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-white/80 sm:text-lg sm:leading-8">
              La Rosinelda tiene una historia artesanal que comienza en 1988.
              Explora esta presentación visual y un catálogo identificado como
              demostración.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-control bg-surface px-5 text-sm font-semibold text-primary transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                href="/catalogo"
              >
                Explorar productos de demostración
                <ArrowRight aria-hidden="true" size={17} />
              </Link>
              <Link
                className="inline-flex min-h-12 items-center justify-center rounded-control border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                href="#historia"
              >
                Conocer la historia
              </Link>
            </div>
            <p className="mt-5 text-xs leading-5 text-white/70">
              Diseño, categorías e imágenes provisionales; no representan una
              publicación comercial definitiva.
            </p>
          </FadeIn>

          <FadeIn className="relative mx-auto w-full max-w-xl" delay={0.08}>
            <div className="absolute -left-5 top-8 h-24 w-24 rounded-full bg-accent/25 blur-2xl" />
            <ProductPhoto
              alt="Espacio reservado para fotografía oficial de La Rosinelda"
              className="aspect-[5/4] border border-white/15 bg-white/5 shadow-2xl"
              imageUrl={null}
              sizes="(max-width: 1024px) 90vw, 42vw"
            />
            <div className="absolute -bottom-4 left-4 right-4 rounded-control border border-white/15 bg-primary/90 px-4 py-3 text-xs leading-5 text-white/80 shadow-card backdrop-blur sm:left-8 sm:right-8">
              Área visual preparada para medios oficiales autorizados.
            </div>
          </FadeIn>
        </div>
      </section>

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
              1988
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
              Desde 1988, La Rosinelda construye una historia artesanal. Esta
              sección presenta ese punto de partida sin añadir detalles no
              confirmados; el relato completo se incorporará cuando sea validado
              por el negocio.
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
                  Descubre el catálogo
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
                  Nombres de referencia para demostrar la experiencia de
                  catálogo; carta, categorías y detalles oficiales pendientes.
                </p>
              </div>
              <Link
                className="inline-flex min-h-11 w-fit items-center gap-2 rounded-control px-3 text-sm font-semibold text-primary transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-focus"
                href="/catalogo"
              >
                Ver catálogo de demostración
                <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </div>
          </FadeIn>
          <FadeIn delay={0.08}>
            <DemoNotice>
              Elementos demostrativos basados en nombres de referencia. No se
              muestran precios, ingredientes, promociones ni fotografías sin
              validar.
            </DemoNotice>
          </FadeIn>
          <FadeIn delay={0.12}>
            <ProductGrid products={demoProducts.slice(0, 3)} />
          </FadeIn>
        </div>
      </section>

      <PublicContactSection contact={publicSiteConfig.contact} />
    </PublicFrame>
  );
}
