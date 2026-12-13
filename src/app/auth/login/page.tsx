import Link from "next/link";

import { SignInForm } from "@/components/auth/sign-in-form";
import { RosineldaLogo } from "@/components/brand/rosinelda-logo";

export const metadata = {
  title: "Iniciar sesión · La Rosinelda",
};

export default function SignInPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto grid min-h-[min(760px,calc(100vh-4rem))] max-w-6xl items-center gap-6 lg:grid-cols-[1fr_0.9fr]">
        <section className="mx-auto w-full max-w-xl">
          <div className="mb-5 flex items-center gap-3">
            <RosineldaLogo alt="La Rosinelda" className="h-14 w-14 object-contain" priority />
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">Ibarra · desde 1988</p>
          </div>

          <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-primary sm:text-4xl">
            Iniciar sesión
          </h1>
          <p className="mt-2 max-w-md text-base leading-7 text-muted">
            Accede a caja o administración con tu cuenta.
          </p>
          <div className="mt-7 rounded-card border border-border bg-surface p-5 shadow-card sm:p-8">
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
          className="hidden min-h-80 rounded-card border-2 border-primary bg-[#2b170e] p-8 text-primary-foreground lg:flex lg:flex-col lg:justify-end"
        >
          <RosineldaLogo alt="" className="mb-auto h-20 w-20 object-contain" priority />
          <p className="w-fit rounded-full bg-caution-soft px-3 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-primary">La Rosinelda</p>
          <h2 className="mt-4 font-serif text-5xl font-normal tracking-tight text-primary-foreground">
            De la paila a la copa
          </h2>
          <p className="mt-3 text-sm leading-6 text-primary-foreground/85">
            Caja, inventario y administración en un mismo lugar.
          </p>
        </aside>
      </div>
    </main>
  );
}
