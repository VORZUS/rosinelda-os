import { CatalogBrowser } from "@/components/public/catalog-browser";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { demoProducts } from "@/data/demo-products";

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
              Productos de demostración
            </h1>
            <p className="mt-3 text-sm leading-6 text-muted sm:text-base">
              Busca por nombre y filtra por categorías ilustrativas. El catálogo
              oficial se conectará cuando sus datos estén confirmados.
            </p>
          </div>
        </FadeIn>
        <FadeIn delay={0.06}>
          <CatalogBrowser products={demoProducts} />
        </FadeIn>
      </div>
    </PublicFrame>
  );
}
