import { Suspense } from "react";

import { AppShell } from "@/components/navigation/app-shell";
import { InvoiceDetail } from "@/components/pos/invoice-detail";
import { requirePageRole } from "@/server/auth/next";

export const metadata = { title: "Comprobante · ROSINELDA OS" };

export default function InvoicePage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted"
        >
          Verificando acceso y cargando comprobante…
        </main>
      }
    >
      <InvoicePageContent params={params} />
    </Suspense>
  );
}

async function InvoicePageContent({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const actor = await requirePageRole(["ADMIN", "CASHIER"]);
  const { invoiceId } = await params;
  return (
    <AppShell active="invoices" role={actor.role}>
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <p className="text-sm font-medium text-primary">Comprobante</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Detalle de factura
          </h1>
        </div>
        <InvoiceDetail canVoid={actor.role === "ADMIN"} invoiceId={invoiceId} />
      </div>
    </AppShell>
  );
}
