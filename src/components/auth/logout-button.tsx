"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { fetchCsrfToken } from "@/lib/auth/csrf";

export function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const token = await fetchCsrfToken();
      const response = await fetch("/api/v1/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": token,
        },
      });
      if (response.ok) router.replace("/auth/login");
      else setError("No se pudo cerrar la sesión. Inténtalo nuevamente.");
    } catch {
      setError("No se pudo cerrar la sesión. Inténtalo nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        className="inline-flex min-h-11 items-center justify-center rounded-control border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-60"
        disabled={busy}
        onClick={logout}
        type="button"
      >
        {busy ? "Cerrando…" : "Cerrar sesión"}
      </button>
      {error ? (
        <p aria-live="assertive" className="mt-1 text-xs text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
