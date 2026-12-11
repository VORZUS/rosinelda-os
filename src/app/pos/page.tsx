import { AppShell } from "@/components/navigation/app-shell";
import { FadeIn } from "@/components/ui/fade-in";
import { PosCatalog } from "@/components/pos/pos-catalog";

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
              Pedido, cobro simulado y comprobantes desde el catálogo persistido.
              Los importes se recalculan y validan en el servidor.
            </p>
          </div>
        </FadeIn>

        <FadeIn delay={0.05}>
          <PosCatalog />
        </FadeIn>
      </div>
    </AppShell>
  );
}
