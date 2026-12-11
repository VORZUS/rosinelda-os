import Link from "next/link";

import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata = {
  title: "Iniciar sesión · ROSINELDA OS",
};

export default function SignInPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-10 sm:px-6 sm:py-16">
      <div className="mx-auto grid min-h-[min(760px,calc(100vh-5rem))] max-w-6xl items-center gap-8 lg:grid-cols-[1fr_0.9fr]">
        <section className="mx-auto w-full max-w-xl">
          <p className="text-sm font-semibold tracking-wide text-primary">
            ROSINELDA OS
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Iniciar sesión
          </h1>
          <p className="mt-2 max-w-md text-sm leading-6 text-muted">
            Ingresa con tu usuario autorizado para continuar.
          </p>
          <div className="mt-8 rounded-card border border-border bg-surface p-5 shadow-card sm:p-8">
            <SignInForm />
          </div>
          <Link
            className="mt-6 inline-flex min-h-11 items-center rounded-control px-2 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-focus"
            href="/"
          >
            Volver al sitio público
          </Link>
        </section>

        <aside
          aria-label="Información de acceso"
          className="hidden rounded-card border border-border bg-surface-muted p-8 lg:block"
        >
          <p className="text-sm font-medium text-primary">Acceso protegido</p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
            Tu sesión se valida en el servidor.
          </h2>
          <p className="mt-3 text-sm leading-6 text-muted">
            Los permisos dependen del rol activo de tu cuenta y se vuelven a
            comprobar al acceder a cada área protegida.
          </p>
        </aside>
      </div>
    </main>
  );
}
