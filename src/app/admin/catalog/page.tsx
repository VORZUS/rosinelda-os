import { AppShell } from "@/components/navigation/app-shell";
import { CatalogManagement } from "@/components/admin/catalog-management";

export const metadata = {
  title: "Catálogo · ROSINELDA OS",
};

export default function AdminCatalogPage() {
  return (
    <AppShell active="catalog">
      <CatalogManagement />
    </AppShell>
  );
}
