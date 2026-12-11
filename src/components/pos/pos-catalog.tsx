"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ShoppingBag } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";

type PosProduct = {
  id: string;
  sku: string;
  slug: string;
  name: string;
  priceCents: number;
  categoryId: string;
  categoryName: string;
  commercialStatus: string;
  available: boolean;
};

type ApiResult = {
  data?: { products?: PosProduct[]; demonstration?: boolean };
  error?: { message?: string };
};

function formatPrice(cents: number) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function PosCatalog() {
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    let active = true;
    async function loadProducts() {
      try {
        const response = await fetch("/api/v1/pos/catalog", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null) {
          throw new Error("Respuesta inválida del servidor.");
        }
        const data = (result as ApiResult).data;
        if (!response.ok || !data?.products) {
          const error = (result as ApiResult).error?.message;
          throw new Error(error ?? "No se pudo cargar el catálogo de caja.");
        }
        if (active) setProducts(data.products);
      } catch (error) {
        if (active) {
          setPageError(
            error instanceof Error ? error.message : "No se pudo cargar el catálogo de caja.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProducts();
    return () => {
      active = false;
    };
  }, []);

  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es");
    if (!normalized) return products;
    return products.filter((product) =>
      `${product.name} ${product.sku} ${product.categoryName}`
        .toLocaleLowerCase("es")
        .includes(normalized),
    );
  }, [products, query]);

  return (
    <div className="space-y-5">
      {pageError ? (
        <p aria-live="assertive" className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger" role="alert">
          {pageError}
        </p>
      ) : null}
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <CardTitle>Productos habilitados para venta</CardTitle>
            <p className="mt-1 text-sm text-muted">
              Se muestran precios de productos configurados. Las fichas de demostración están identificadas.
            </p>
          </div>
          <div className="w-full sm:max-w-xs">
            <Label className="sr-only" htmlFor="pos-product-search">Buscar productos</Label>
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" size={17} />
              <Input
                autoComplete="off"
                className="pl-10"
                id="pos-product-search"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nombre o categoría"
                type="search"
                value={query}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p aria-live="polite" className="py-10 text-sm text-muted" role="status">Cargando catálogo de caja…</p>
          ) : pageError ? null : filteredProducts.length === 0 ? (
            <EmptyState
              className="min-h-64 rounded-control border border-dashed border-border bg-surface-muted/50"
              description={products.length === 0
                ? "No hay productos con precio, receta y stock configurados para vender."
                : "Prueba con otro término de búsqueda."}
              icon={<ShoppingBag aria-hidden="true" size={22} />}
              title={products.length === 0 ? "Sin productos vendibles" : "Sin coincidencias"}
            />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <li key={product.id}>
                  <article className="h-full rounded-card border border-border bg-background p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted">{product.categoryName}</p>
                    <h3 className="mt-2 text-base font-semibold text-foreground">{product.name}</h3>
                    <p className="mt-1 text-xs text-muted">{product.sku}</p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-lg font-semibold tabular-nums text-foreground">{formatPrice(product.priceCents)}</p>
                      {product.commercialStatus === "DEMONSTRATION" ? (
                        <span className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">Demostración</span>
                      ) : null}
                    </div>
                    <p className={`mt-2 text-xs font-medium ${product.available ? "text-success" : "text-danger"}`}>
                      {product.available ? "Disponible según receta y stock" : "Sin existencias suficientes"}
                    </p>
                  </article>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <p className="text-xs leading-5 text-muted">
        Esta fase conecta el catálogo y su disponibilidad. El carrito, los pagos y
        la emisión de facturas se implementan en la fase de transacciones.
      </p>
    </div>
  );
}
