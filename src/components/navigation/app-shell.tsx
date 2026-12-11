"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Boxes,
  LayoutDashboard,
  FileText,
  Megaphone,
  Menu,
  Package,
  PanelLeft,
  ShoppingCart,
  SlidersHorizontal,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/components/ui/cn";

type ActivePage = "dashboard" | "pos" | "catalog" | "inventory" | "users" | "settings" | "invoices" | "publicContent";

const navigation = [
  {
    label: "Resumen",
    href: "/admin",
    page: "dashboard",
    Icon: LayoutDashboard,
  },
  {
    label: "Punto de venta",
    href: "/pos",
    page: "pos",
    Icon: ShoppingCart,
  },
  {
    label: "Catálogo",
    href: "/admin/catalog",
    page: "catalog",
    Icon: Package,
  },
  {
    label: "Inventario",
    href: "/admin/inventory",
    page: "inventory",
    Icon: Warehouse,
  },
  {
    label: "Usuarios",
    href: "/admin/users",
    page: "users",
    Icon: Users,
  },
  {
    label: "Configuración",
    href: "/admin/settings",
    page: "settings",
    Icon: SlidersHorizontal,
  },
  {
    label: "Facturas",
    href: "/invoices",
    page: "invoices",
    Icon: FileText,
  },
  {
    label: "Contenido web",
    href: "/admin/public-content",
    page: "publicContent",
    Icon: Megaphone,
  },
] as const;

interface AppShellProps {
  active: ActivePage;
  children: ReactNode;
}

export function AppShell({ active, children }: AppShellProps) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const navigationRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!mobileNavOpen) return;

    navigationRef.current?.querySelector<HTMLAnchorElement>("a[href]")?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
        menuButtonRef.current?.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileNavOpen]);

  function closeMobileNavigation() {
    setMobileNavOpen(false);
    menuButtonRef.current?.focus();
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {mobileNavOpen ? (
        <button
          aria-label="Cerrar navegación"
          className="fixed inset-0 z-40 cursor-default bg-foreground/30 backdrop-blur-[2px] lg:hidden"
          onClick={closeMobileNavigation}
          tabIndex={-1}
          type="button"
        />
      ) : null}

      <div className="mx-auto flex min-h-screen max-w-[1680px]">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-50 h-screen w-[min(18rem,88vw)] shrink-0 flex-col border-r border-border bg-surface px-4 py-5 lg:sticky lg:top-0 lg:flex lg:w-64 lg:px-5",
            mobileNavOpen ? "flex" : "hidden",
          )}
          id="primary-navigation"
        >
          <div className="mb-9 flex items-center justify-between gap-3">
            <Link
              aria-label="ROSINELDA OS, ir al resumen"
              className="flex min-w-0 items-center gap-3 rounded-control focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
              href="/admin"
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <PanelLeft aria-hidden="true" size={20} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold tracking-wide text-foreground">
                  ROSINELDA OS
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  Interfaz provisional
                </span>
              </span>
            </Link>
            <button
              aria-label="Cerrar navegación"
              className="flex size-10 shrink-0 items-center justify-center rounded-control text-muted hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-focus lg:hidden"
              onClick={closeMobileNavigation}
              type="button"
            >
              <X aria-hidden="true" size={19} />
            </button>
          </div>

          <nav
            aria-label="Navegación principal"
            className="flex-1 space-y-7"
            ref={navigationRef}
          >
            <div>
              <p className="mb-2 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.13em] text-muted">
                Panel
              </p>
              <ul className="space-y-1">
                {navigation.map(({ href, label, page, Icon }) => {
                  const isActive = active === page;

                  return (
                    <li key={page}>
                      <Link
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex min-h-11 items-center gap-3 rounded-control px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "text-muted hover:bg-surface-muted hover:text-foreground",
                        )}
                        href={href}
                        onClick={() => setMobileNavOpen(false)}
                      >
                        <Icon aria-hidden="true" size={18} />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <p className="mb-2 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.13em] text-muted">
                Gestión
              </p>
              <ul className="space-y-1">
                <li>
                  <span
                    aria-disabled="true"
                    className="flex min-h-11 cursor-not-allowed items-center gap-3 rounded-control px-3 text-sm font-medium text-muted/65"
                  >
                    <Boxes aria-hidden="true" size={18} />
                    Panel de control
                  </span>
                </li>
              </ul>
            </div>
          </nav>

          <p className="border-t border-border pt-4 text-xs leading-5 text-muted">
            Datos persistentes locales
            <br />
            Sin datos comerciales conectados
          </p>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-controls="primary-navigation"
                aria-expanded={mobileNavOpen}
                aria-label={
                  mobileNavOpen ? "Cerrar navegación" : "Abrir navegación"
                }
                className="flex size-10 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-foreground hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus lg:hidden"
                onClick={() => setMobileNavOpen((open) => !open)}
                ref={menuButtonRef}
                type="button"
              >
                {mobileNavOpen ? (
                  <X aria-hidden="true" size={19} />
                ) : (
                  <Menu aria-hidden="true" size={19} />
                )}
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {{
                    dashboard: "Resumen",
                    pos: "Punto de venta",
                    catalog: "Catálogo",
                    inventory: "Inventario",
                    users: "Usuarios",
                    settings: "Configuración",
                    invoices: "Facturas",
                    publicContent: "Contenido web",
                  }[active]}
                </p>
                <p className="hidden text-xs text-muted sm:block">
                  Gestión local · sin conexión a producción
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-accent/20 bg-accent-soft px-3 py-1.5 text-xs font-medium text-foreground">
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-accent"
              />
              Local
            </span>
          </header>

          <main className="w-full flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
