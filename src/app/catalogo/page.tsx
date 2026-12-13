import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";

import { CatalogBrowser } from "@/components/public/catalog-browser";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { publicCatalogPageRepository } from "@/server/catalog/repository";
import { isLocalContestMediaEnabled } from "@/lib/media/local-contest-media";

export const metadata: Metadata = {
  title: "Catálogo",
  description: "Explora las categorías y productos identificados en el catálogo público de La Rosinelda, Ibarra.",
  alternates: { canonical: "/catalogo" },
  openGraph: { title: "Catálogo · La Rosinelda", url: "/catalogo" },
};

export default function CatalogPage() {
  return (
    <PublicFrame>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
        <FadeIn>
          <div className="max-w-3xl">
            <p className="text-sm font-medium text-primary">
              La Rosinelda · catálogo
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Catálogo
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted sm:text-base">
              Busca productos y filtra por categoría. Cada ficha distingue los
              datos documentados, los datos manuales y la información pendiente
              de confirmación.
            </p>
          </div>
        </FadeIn>
        <Suspense
          fallback={
            <div className="min-h-screen space-y-7" role="status">
              <p className="text-sm text-muted">Cargando catálogo…</p>
              <div aria-hidden="true" className="h-32 rounded-card border border-border bg-surface-muted/30" />
            </div>
          }
        >
          <CatalogContent />
        </Suspense>
      </div>
    </PublicFrame>
  );
}

async function CatalogContent() {
  await connection();
  const catalog = await publicCatalogPageRepository.getCatalogSnapshot();
  return (
    <FadeIn delay={0.06}>
      <CatalogBrowser
        categories={catalog.categories}
        localContestPreview={isLocalContestMediaEnabled()}
        products={catalog.products}
      />
    </FadeIn>
  );
}
