import Link from "next/link";

import { publicSiteConfig } from "@/config/public-site";

export function PublicFooter() {
  return (
    <footer className="border-t-4 border-primary bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-9 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div>
          <p className="font-semibold text-foreground">
            {publicSiteConfig.businessName}
          </p>
          <p className="mt-1 text-sm text-primary-foreground/85">{publicSiteConfig.slogan}</p>
        </div>
        <div className="flex flex-col gap-2 text-sm text-primary-foreground/85 md:items-end">
          <p>Experiencia pública · Información en revisión</p>
          <Link
            className="w-fit rounded-sm font-semibold underline decoration-primary-foreground/65 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            href="/catalogo"
          >
            Ver catálogo
          </Link>
        </div>
        <p className="text-xs leading-5 text-primary-foreground/75 md:max-w-52 md:text-right">
          Elaboración artesanal en Ibarra.
        </p>
      </div>
    </footer>
  );
}
