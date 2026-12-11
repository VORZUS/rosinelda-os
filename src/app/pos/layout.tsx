import { Suspense, type ReactNode } from "react";

import { requirePageRole } from "@/server/auth/next";

async function PosAccess({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageRole(["ADMIN", "CASHIER"]);
  return children;
}

export default function PosLayout({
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
      <PosAccess>{children}</PosAccess>
    </Suspense>
  );
}
