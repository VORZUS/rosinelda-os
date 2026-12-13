"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";
import { filterCatalogProducts } from "@/lib/catalog/search";
import type { CatalogCategory, CatalogProduct } from "@/lib/catalog/schema";

import { StatusNotice } from "./status-notice";
import { ProductGrid } from "./product-grid";

interface CatalogBrowserProps {
  products: readonly CatalogProduct[];
  categories: readonly CatalogCategory[];
  localContestPreview: boolean;
}

export function CatalogBrowser({
  products,
  categories,
  localContestPreview,
}: CatalogBrowserProps) {
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const filteredProducts = useMemo(() => {
    return filterCatalogProducts(products, { query, categoryId });
  }, [categoryId, products, query]);
  const hasPendingCommercialData = products.some(
    (product) => product.commercialStatus === "pendiente_confirmacion",
  );
  const hasProposedCategories = categories.some(
    (category) => category.status === "propuesta",
  );

  return (
    <div className="space-y-7">
      <StatusNotice>
        {hasProposedCategories
          ? "Algunas categorías siguen como propuestas. "
          : ""}
        {hasPendingCommercialData
          ? "Los datos comerciales marcados como pendientes aún requieren confirmación. "
          : ""}
        {localContestPreview
          ? "Fotografías del Vibe Pack visibles en esta vista local del concurso. "
          : "Las fotografías disponibles se utilizan con permiso para el concurso. "}
        Los precios y existencias marcados como demostración son ficticios.
      </StatusNotice>

      <div className="grid gap-5 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5 md:grid-cols-[minmax(16rem,1fr)_auto] md:items-end">
        <div>
          <Label className="mb-2 block" htmlFor="catalog-search">
            Buscar productos
          </Label>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              size={17}
            />
            <Input
              autoComplete="off"
              className="pl-10"
              id="catalog-search"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Escribe un nombre"
              type="search"
              value={query}
            />
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-medium text-foreground">
            {hasProposedCategories ? "Categorías propuestas" : "Categorías"}
          </p>
          <div
            aria-label="Filtrar por categoría"
            className="flex flex-wrap gap-2"
            role="group"
          >
            <Button
              aria-pressed={categoryId === null}
              onClick={() => setCategoryId(null)}
              size="sm"
              variant={categoryId === null ? "primary" : "outline"}
            >
              Todas
            </Button>
            {categories.map((category) => (
              <Button
                aria-pressed={categoryId === category.id}
                key={category.id}
                onClick={() => setCategoryId(category.id)}
                size="sm"
                variant={categoryId === category.id ? "primary" : "outline"}
              >
                {category.name}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-muted">
        {filteredProducts.length}{" "}
        {filteredProducts.length === 1
          ? "producto en catálogo"
          : "productos en catálogo"}
      </p>

      {filteredProducts.length > 0 ? (
        <ProductGrid
          categories={categories}
          localContestPreview={localContestPreview}
          products={filteredProducts}
        />
      ) : (
        <EmptyState
          className="min-h-64 rounded-card border border-dashed border-border bg-surface"
          description="Prueba con otro término o cambia la categoría."
          icon={<Search aria-hidden="true" size={22} />}
          title="No hay coincidencias"
        />
      )}
    </div>
  );
}
