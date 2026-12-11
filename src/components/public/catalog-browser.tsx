"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";
import type { PublicCatalogItem } from "@/lib/contracts/public";

import { DemoNotice } from "./demo-notice";
import { ProductGrid } from "./product-grid";

interface CatalogBrowserProps {
  products: readonly PublicCatalogItem[];
}

export function CatalogBrowser({ products }: CatalogBrowserProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const categories = useMemo(
    () => [...new Set(products.map((product) => product.category))],
    [products],
  );
  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("es");

    return products.filter((product) => {
      const matchesCategory =
        category === "all" || product.category === category;
      const matchesQuery =
        normalizedQuery.length === 0 ||
        product.name.toLocaleLowerCase("es").includes(normalizedQuery);

      return matchesCategory && matchesQuery;
    });
  }, [category, products, query]);

  return (
    <div className="space-y-7">
      <DemoNotice>
        Nombres y categorías de demostración; no son una carta oficial ni
        exhaustiva. Precios, descripciones e ingredientes no están publicados.
      </DemoNotice>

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
            Categorías de demostración
          </p>
          <div
            aria-label="Filtrar por categoría"
            className="flex flex-wrap gap-2"
            role="group"
          >
            <Button
              aria-pressed={category === "all"}
              onClick={() => setCategory("all")}
              size="sm"
              variant={category === "all" ? "primary" : "outline"}
            >
              Todas
            </Button>
            {categories.map((item) => (
              <Button
                aria-pressed={category === item}
                key={item}
                onClick={() => setCategory(item)}
                size="sm"
                variant={category === item ? "primary" : "outline"}
              >
                {item}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <p aria-live="polite" className="text-sm text-muted">
        {filteredProducts.length}{" "}
        {filteredProducts.length === 1
          ? "producto de demostración"
          : "productos de demostración"}
      </p>

      {filteredProducts.length > 0 ? (
        <ProductGrid products={filteredProducts} />
      ) : (
        <EmptyState
          className="min-h-64 rounded-card border border-dashed border-border bg-surface"
          description="Prueba con otro término o cambia la categoría."
          icon={<Search aria-hidden="true" size={22} />}
          title="No hay resultados"
        />
      )}
    </div>
  );
}
