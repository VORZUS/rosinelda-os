"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Menu, X } from "lucide-react";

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
  const reducedMotion = useReducedMotion();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    const menuButton = menuButtonRef.current;
    document.body.style.overflow = "hidden";
    menuPanelRef.current
      ?.querySelector<HTMLElement>("[data-menu-initial-focus]")
      ?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = menuPanelRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable?.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      menuButton?.focus();
    };
  }, [menuOpen]);

  const panelMotion = reducedMotion
    ? { initial: false as const, animate: { x: 0, opacity: 1 }, exit: { x: 0, opacity: 1 } }
    : { initial: { x: "-100%", opacity: 0.9 }, animate: { x: 0, opacity: 1 }, exit: { x: "-100%", opacity: 0.9 } };
  const backdropMotion = reducedMotion
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 1 } }
    : { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } };

  return (
    <header className="sticky top-0 z-40 border-b-2 border-primary bg-surface">
      <div className="mx-auto flex min-h-[4.75rem] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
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
          className="hidden items-center gap-1 md:flex"
        >
          {navigation.map(({ href, label }) => (
            <Link
              className="flex min-h-11 items-center rounded-control px-3 text-sm font-semibold text-primary transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
              href={href}
              key={label}
            >
              {label}
            </Link>
          ))}
          <Link
            className="ml-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
            href="/catalogo"
          >
            Explorar catálogo
            <ArrowUpRight aria-hidden="true" size={16} />
          </Link>
        </nav>

        <Button
          aria-controls="public-navigation-dialog"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Cerrar menú" : "Abrir menú"}
          className="md:hidden"
          onClick={() => setMenuOpen((open) => !open)}
          ref={menuButtonRef}
          size="icon"
          variant="outline"
        >
          {menuOpen ? <X aria-hidden="true" size={19} /> : <Menu aria-hidden="true" size={19} />}
        </Button>
      </div>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            key="public-menu-backdrop"
          className="fixed inset-0 z-50 md:hidden"
            transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
            {...backdropMotion}
          >
            <button
              aria-hidden="true"
              aria-label="Cerrar menú"
              className="absolute inset-0 size-full cursor-default bg-primary/45"
              onClick={() => setMenuOpen(false)}
              tabIndex={-1}
              type="button"
            />
            <motion.div
              id="public-navigation-dialog"
              ref={menuPanelRef}
              aria-labelledby="public-navigation-title"
              aria-modal="true"
              className="absolute inset-y-0 left-0 z-10 flex w-[min(22rem,calc(100vw-2.5rem))] flex-col border-r-2 border-primary bg-surface px-5 pb-6 pt-[max(1.25rem,env(safe-area-inset-top))] shadow-card"
              role="dialog"
              transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
              {...panelMotion}
            >
              <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <RosineldaLogo alt="" className="size-11 object-contain" />
                  <div>
                    <p className="font-bold text-primary">La Rosinelda</p>
                    <p className="text-xs text-muted">De la paila a la copa</p>
                  </div>
                </div>
                <Button
                  aria-label="Cerrar menú"
                  data-menu-initial-focus
                  onClick={() => setMenuOpen(false)}
                  size="icon"
                  variant="outline"
                >
                  <X aria-hidden="true" size={19} />
                </Button>
              </div>
              <h2 className="sr-only" id="public-navigation-title">
                Navegación principal
              </h2>
              <nav aria-label="Navegación principal" className="mt-5 flex flex-col gap-2">
                {navigation.map(({ href, label }) => (
                  <Link
                    className="flex min-h-12 items-center rounded-control px-3 text-base font-semibold text-primary transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
                    href={href}
                    key={label}
                    onClick={() => setMenuOpen(false)}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              <div className="mt-auto border-t border-border pt-5">
                <Link
                  className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-control bg-primary px-4 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus motion-reduce:transition-none"
                  href="/catalogo"
                  onClick={() => setMenuOpen(false)}
                >
                  Explorar catálogo
                  <ArrowUpRight aria-hidden="true" size={16} />
                </Link>
                <p className="mt-4 text-xs leading-5 text-muted">
                  Identidad visual y menú lateral: propuesta candidata para la vista del concurso.
                </p>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
