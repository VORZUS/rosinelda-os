import type { ReactNode } from "react";

import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        className="fixed left-4 top-4 z-50 -translate-y-20 rounded-control bg-surface px-4 py-3 text-sm font-semibold text-foreground shadow-card focus:translate-y-0 focus-visible:outline-2 focus-visible:outline-focus"
        href="#main-content"
      >
        Saltar al contenido
      </a>
      <PublicHeader />
      <main id="main-content">{children}</main>
      <PublicFooter />
    </>
  );
}
