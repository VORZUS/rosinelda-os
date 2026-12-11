import Link from "next/link";

import { publicSiteConfig } from "@/config/public-site";

export function PublicFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="font-semibold text-foreground">
            {publicSiteConfig.businessName}
          </p>
          <p className="mt-1 text-sm text-muted">{publicSiteConfig.slogan}</p>
        </div>
        <div className="flex flex-col gap-2 text-sm text-muted md:items-end">
          <p>Experiencia pública · Contenido de demostración</p>
          <Link
            className="w-fit rounded-sm underline decoration-border underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-focus"
            href="/catalogo"
          >
            Ver catálogo
          </Link>
        </div>
        <p className="text-xs leading-5 text-muted md:max-w-52 md:text-right">
          Identidad visual provisional; pendiente de validar con el Vibe Pack.
        </p>
      </div>
    </footer>
  );
}
