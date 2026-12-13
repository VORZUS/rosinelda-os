import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";

import { requirePageRole } from "@/server/auth/next";

async function AdminAccess({
  children,
}: {
  children: ReactNode;
}) {
  await connection();
  await requirePageRole(["ADMIN"]);
  return children;
}

export default function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted"
        >
          Verificando acceso…
        </main>
      }
    >
      <AdminAccess>{children}</AdminAccess>
    </Suspense>
  );
}
