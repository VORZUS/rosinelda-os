"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";

import { cn } from "@/components/ui/cn";
import { Button } from "@/components/ui/button";
import { publicSiteConfig } from "@/config/public-site";
import { RosineldaLogo } from "@/components/brand/rosinelda-logo";

const navigation = [
  { label: "Inicio", href: "/" },
  { label: "Nuestra historia", href: "/#historia" },
  { label: "Catálogo", href: "/catalogo" },
  { label: "Contacto", href: "/#contacto" },
];

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    navigationRef.current?.querySelector<HTMLAnchorElement>("a[href]")?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b-2 border-primary bg-surface">
      <div className="relative mx-auto flex min-h-[4.75rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          aria-label={`${publicSiteConfig.businessName}, inicio`}
          className="group flex items-center gap-3 rounded-control focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
          href="/"
          onClick={() => setMenuOpen(false)}
        >
          <RosineldaLogo alt="" className="h-12 w-12 shrink-0 object-contain" priority />
          <span className="flex flex-col leading-tight">
            <span className="text-xl font-extrabold tracking-[-0.04em] text-primary sm:text-2xl">
              La Rosinelda
            </span>
            <span className="mt-1 text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-muted">
              Ibarra · desde 1988
            </span>
          </span>
        </Link>

        <nav
          aria-label="Navegación principal"
          className={cn(
            "absolute left-0 right-0 top-full flex-col gap-1 border-b-2 border-primary bg-surface px-4 py-4 md:static md:flex md:flex-row md:items-center md:gap-1 md:border-0 md:bg-transparent md:p-0",
            menuOpen ? "flex" : "hidden",
          )}
          id="public-navigation"
          ref={navigationRef}
        >
          {navigation.map(({ href, label }) => (
            <Link
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-semibold text-primary transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              href={href}
              key={label}
              onClick={() => setMenuOpen(false)}
            >
              {label}
            </Link>
          ))}
          <Link
            className="mt-2 inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:ml-2 md:mt-0"
            href="/catalogo"
            onClick={() => setMenuOpen(false)}
          >
            Explorar catálogo
          </Link>
        </nav>

        <Button
          aria-controls="public-navigation"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          className="md:hidden"
          onClick={() => setMenuOpen((open) => !open)}
          ref={menuButtonRef}
          size="icon"
          variant="outline"
        >
          {menuOpen ? (
            <X aria-hidden="true" size={19} />
          ) : (
            <Menu aria-hidden="true" size={19} />
          )}
        </Button>
      </div>
    </header>
  );
}
