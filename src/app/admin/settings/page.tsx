import { AppShell } from "@/components/navigation/app-shell";
import { VatSettings } from "@/components/admin/vat-settings";
import { SeasonSettingsForm } from "@/components/admin/season-settings-form";
import { ExpressControl } from "@/components/admin/express-control";
import { requirePageRole } from "@/server/auth/next";

export const metadata = { title: "Configuración · ROSINELDA OS" };

export default async function AdminSettingsPage() {
  await requirePageRole(["ADMIN"]);
  return (
    <AppShell active="settings">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <p className="text-sm font-medium text-primary">Gestión</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Configuración comercial
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Las nuevas ventas toman la configuración vigente dentro de su transacción.
          </p>
        </div>
        <VatSettings />
        <SeasonSettingsForm />
        <ExpressControl />
      </div>
    </AppShell>
  );
}
