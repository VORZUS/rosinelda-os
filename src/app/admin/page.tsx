import { AppShell } from "@/components/navigation/app-shell";
import { Dashboard } from "@/components/admin/dashboard";
import { requirePageRole } from "@/server/auth/next";
import { guayaquilToday } from "@/server/dashboard/dates";

export const metadata = { title: "Resumen · ROSINELDA OS" };

export default async function AdminDashboardPage() {
  await requirePageRole(["ADMIN"]);
  const today = guayaquilToday();
  return (
    <AppShell active="dashboard">
      <Dashboard initialFrom={today} initialTo={today} />
    </AppShell>
  );
}
