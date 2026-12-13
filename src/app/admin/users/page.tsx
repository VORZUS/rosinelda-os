import { UserManagement } from "@/components/auth/user-management";
import { AppShell } from "@/components/navigation/app-shell";

export const metadata = {
  title: "Usuarios · ROSINELDA OS",
};

export default function AdminUsersPage() {
  return <AppShell active="users"><UserManagement /></AppShell>;
}
