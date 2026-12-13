import { AppShell } from "@/components/navigation/app-shell";
import { InventoryManagement } from "@/components/admin/inventory-management";

export const metadata = {
  title: "Inventario · ROSINELDA OS",
};

export default function AdminInventoryPage() {
  return (
    <AppShell active="inventory">
      <InventoryManagement />
    </AppShell>
  );
}
