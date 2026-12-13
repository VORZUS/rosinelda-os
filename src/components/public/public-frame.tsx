import copy from "@/data/public-copy.json";
import type { ReactNode } from "react";

import { PublicFooter } from "./public-footer";
import { PublicHeader } from "./public-header";

export function PublicFrame({ children }: { children: ReactNode }) {
  return (
    <div className="public-editorial">
      <a
        className="fixed left-4 top-4 z-50 -translate-y-20 rounded-control bg-surface px-4 py-3 text-sm font-semibold text-foreground shadow-card focus:translate-y-0 focus-visible:outline-2 focus-visible:outline-focus"
        href="#main-content"
      >
        Saltar al contenido
      </a>
      <PublicHeader />
      <main id="main-content">
        <p className="public-demo-note px-4 py-2 text-center text-xs">{copy.notice}</p>
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
