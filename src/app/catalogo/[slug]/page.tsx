import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DemoNotice } from "@/components/public/demo-notice";
import { ProductPhoto } from "@/components/public/product-photo";
import { PublicFrame } from "@/components/public/public-frame";
import { FadeIn } from "@/components/ui/fade-in";
import { demoProducts } from "@/data/demo-products";

export function generateStaticParams() {
  return demoProducts.map(({ slug }) => ({ slug }));
}

export default async function DemoProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = demoProducts.find((item) => item.slug === slug);

  if (!product) notFound();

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
              alt={`Fotografía oficial pendiente para ${product.name}`}
              className="aspect-[4/3] border border-border shadow-card"
              imageUrl={product.imageUrl}
              sizes="(max-width: 1024px) 100vw, 50vw"
            />
          </FadeIn>
          <FadeIn className="space-y-6" delay={0.06}>
            <div>
              <p className="text-sm font-medium text-primary">
                {product.category} · categoría de demostración
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {product.name}
              </h1>
            </div>

            <DemoNotice>
              Ficha de demostración. La descripción, ingredientes y precio no
              están confirmados y por eso no se muestran.
            </DemoNotice>

            <p className="text-sm leading-6 text-muted">
              Esta página está preparada para recibir la ficha y los medios
              oficiales desde el catálogo real.
            </p>

            <Link
              className="inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              href="/catalogo"
            >
              Explorar otros productos
            </Link>
          </FadeIn>
        </div>
      </div>
    </PublicFrame>
  );
}
