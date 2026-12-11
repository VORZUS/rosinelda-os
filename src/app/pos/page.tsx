import { Search, ShoppingBag, ShoppingCart } from "lucide-react";

import { AppShell } from "@/components/navigation/app-shell";
import { FadeIn } from "@/components/ui/fade-in";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";

export default function PointOfSalePage() {
  return (
    <AppShell active="pos">
      <div className="mx-auto max-w-7xl space-y-7">
        <FadeIn>
          <div>
            <p className="text-sm font-medium text-primary">Operaciones</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Punto de venta
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
              Estructura visual solamente. El catálogo, los precios y el proceso
              de cobro aún no están conectados.
            </p>
          </div>
        </FadeIn>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(19rem,0.75fr)]">
          <FadeIn delay={0.05}>
            <Card>
              <CardHeader className="gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <CardTitle>Productos</CardTitle>
                  <CardDescription className="mt-1">
                    El catálogo se conectará en una fase posterior.
                  </CardDescription>
                </div>
                <div className="w-full sm:max-w-xs">
                  <Label className="sr-only" htmlFor="product-search">
                    Buscar productos
                  </Label>
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
                      size={17}
                    />
                    <Input
                      className="pl-10"
                      disabled
                      id="product-search"
                      placeholder="Búsqueda disponible al conectar catálogo"
                      type="search"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <EmptyState
                  className="min-h-[22rem] rounded-control border border-dashed border-border bg-surface-muted/50"
                  description="Los productos y sus precios se mostrarán aquí cuando se conecte el catálogo."
                  icon={<ShoppingBag aria-hidden="true" size={22} />}
                  title="Catálogo no conectado"
                />
              </CardContent>
            </Card>
          </FadeIn>

          <FadeIn delay={0.1}>
            <Card className="xl:sticky xl:top-24">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <ShoppingCart aria-hidden="true" size={19} />
                  </span>
                  <div>
                    <CardTitle>Pedido actual</CardTitle>
                    <CardDescription className="mt-1">
                      Sin artículos seleccionados
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <EmptyState
                  className="min-h-44 border-y border-dashed border-border"
                  description="Los artículos aparecerán aquí al conectar el flujo de caja."
                  title="Pedido vacío"
                />

                <dl className="space-y-3 py-5 text-sm">
                  <div className="flex justify-between gap-4 text-muted">
                    <dt>Subtotal</dt>
                    <dd aria-label="Sin calcular">—</dd>
                  </div>
                  <div className="flex justify-between gap-4 text-muted">
                    <dt>Impuestos</dt>
                    <dd aria-label="Sin calcular">—</dd>
                  </div>
                  <div className="flex justify-between gap-4 border-t border-border pt-4 text-base font-semibold text-foreground">
                    <dt>Total</dt>
                    <dd aria-label="Sin calcular">—</dd>
                  </div>
                </dl>

                <Button className="w-full" disabled size="lg">
                  Continuar al pago
                </Button>
                <p className="mt-3 text-center text-xs leading-5 text-muted">
                  El checkout estará disponible al integrar los servicios.
                </p>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </div>
    </AppShell>
  );
}
