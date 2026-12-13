import { AppShell } from "@/components/navigation/app-shell";
import { FadeIn } from "@/components/ui/fade-in";
import { PosCatalog } from "@/components/pos/pos-catalog";
import { requirePageRole } from "@/server/auth/next";

export default function PointOfSalePage() {
  return <Suspense fallback={<main role="status" className="min-h-screen p-6">Cargando punto de venta…</main>}><PointOfSaleContent /></Suspense>;
}

async function PointOfSaleContent() {
  const actor = await requirePageRole(["ADMIN", "CASHIER"]);
  return (
    <AppShell active="pos" role={actor.role}>
      <div className="mx-auto max-w-7xl space-y-4">
        <FadeIn>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-accent">Operaciones · caja</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
              Punto de venta
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-5 text-muted">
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
import { Suspense } from "react";
