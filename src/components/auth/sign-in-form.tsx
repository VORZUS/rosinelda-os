"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { fetchCsrfToken } from "@/lib/auth/csrf";

interface ApiFailure {
  error?: {
    message?: string;
  };
}

interface LoginResponse {
  data?: {
    redirectTo?: string;
  };
}

const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function SignInForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [errorMessage, setErrorMessage] = useState("");
  const errorRef = useRef<HTMLParagraphElement>(null);
  const hydrated = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);

  useEffect(() => {
    if (errorMessage) errorRef.current?.focus();
  }, [errorMessage]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    setErrorMessage("");
    const formData = new FormData(event.currentTarget);
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const csrfToken = await fetchCsrfToken();
      const response = await fetch("/api/v1/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": csrfToken,
        },
        body: JSON.stringify({
          loginIdentifier: formData.get("loginIdentifier"),
          password: formData.get("password"),
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const failure = result as ApiFailure;
        setErrorMessage(
          failure.error?.message ??
            "No se pudo iniciar sesión. Inténtalo nuevamente.",
        );
        return;
      }

      const success = result as LoginResponse;
      const destination = success.data?.redirectTo;
      if (destination !== "/admin" && destination !== "/pos") {
        setErrorMessage("No se pudo completar el acceso. Inténtalo nuevamente.");
        return;
      }
      router.replace(destination);
    } catch {
      setErrorMessage("No se pudo conectar. Inténtalo nuevamente.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form className="space-y-5" method="post" onSubmit={submit}>
      {errorMessage ? (
        <p
          aria-live="assertive"
          className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm font-medium text-danger"
          ref={errorRef}
          role="alert"
          tabIndex={-1}
        >
          {errorMessage}
        </p>
      ) : null}

      <div>
        <label
          className="mb-1.5 block text-sm font-medium text-foreground"
          htmlFor="loginIdentifier"
        >
          Usuario o correo
        </label>
        <input
          autoComplete="username"
          className="min-h-12 w-full rounded-control border border-border bg-background px-3 text-base text-foreground outline-none transition focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
          id="loginIdentifier"
          maxLength={254}
          name="loginIdentifier"
          required
        />
      </div>

      <div>
        <label
          className="mb-1.5 block text-sm font-medium text-foreground"
          htmlFor="password"
        >
          Contraseña
        </label>
        <div className="relative">
        <input
          autoComplete="current-password"
          className="min-h-12 w-full rounded-control border border-border bg-background px-3 text-base text-foreground outline-none transition focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus/30"
          id="password"
          maxLength={128}
          name="password"
          required
          type={showPassword ? "text" : "password"}
          style={{ paddingInlineEnd: "5.5rem" }}
        />
        <button className="absolute inset-y-0 right-0 rounded-control px-3 text-sm font-semibold text-primary focus-visible:outline-2 focus-visible:outline-focus"
          type="button" aria-controls="password"
          onClick={() => setShowPassword(value => !value)}>{showPassword ? "Ocultar" : "Mostrar"}</button>
        </div>
      </div>

      <button
        className="inline-flex min-h-12 w-full items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-60"
        disabled={!hydrated || submitting}
        type="submit"
      >
        {submitting ? "Verificando…" : "Entrar"}
      </button>
      <p aria-live="polite" className="min-h-5 text-xs text-muted">
        {submitting ? "Iniciando sesión…" : ""}
      </p>
    </form>
  );
}
