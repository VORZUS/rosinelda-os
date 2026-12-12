import { AppShell } from "@/components/navigation/app-shell";
import { InvoiceHistory } from "@/components/pos/invoice-history";
import { requirePageRole } from "@/server/auth/next";
import { createServerDatabaseClient } from "@/server/db/client";
import { listInvoices } from "@/server/transactions/engine";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata = { title: "Facturas · ROSINELDA OS" };

export default function InvoicesPage() {
  return <Suspense fallback={<div className="p-6">Cargando facturas…</div>}><InvoicesContent /></Suspense>;
}

async function InvoicesContent() {
  await connection();
  const actor = await requirePageRole(["ADMIN", "CASHIER"]);
  const initial = await listInvoices(
    await createServerDatabaseClient(),
    actor,
    { limit: 25 },
  );
  return (
    <AppShell active="invoices" role={actor.role}>
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <p className="text-sm font-medium text-primary">Operaciones</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Historial de facturas</h1>
          <p className="mt-2 text-sm leading-6 text-muted">Consulta comprobantes persistidos y su estado de anulación.</p>
        </div>
        <InvoiceHistory initial={initial} />
      </div>
    </AppShell>
  );
}
