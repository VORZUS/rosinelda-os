import { AppShell } from "@/components/navigation/app-shell";
import { FadeIn } from "@/components/ui/fade-in";
import { PosCatalog } from "@/components/pos/pos-catalog";

export default function PointOfSalePage() {
  return (
    <AppShell active="pos">
      <div className="mx-auto max-w-7xl space-y-7">
        <FadeIn>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-accent">Operaciones · caja</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
              Punto de venta
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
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
