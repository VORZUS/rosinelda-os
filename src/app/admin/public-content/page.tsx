import { AppShell } from "@/components/navigation/app-shell";
import { PublicContentManager } from "@/components/admin/public-content-manager";
import { requirePageRole } from "@/server/auth/next";

export const metadata = { title: "Contenido web · ROSINELDA OS" };

export default async function AdminPublicContentPage() {
  await requirePageRole(["ADMIN"]);
  return <AppShell active="publicContent"><PublicContentManager /></AppShell>;
}
