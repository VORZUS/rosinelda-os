"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form";

type SettingsPayload = { data: { vatBps: number; currencyCode?: string } };
type UpdatePayload = { data?: { vatBps: number }; error?: { message?: string } };

function csrfCookie() {
  const pair = document.cookie
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("rosinelda_csrf="));
  return pair?.slice("rosinelda_csrf=".length) ?? "";
}

async function csrfToken() {
  const current = csrfCookie();
  if (current) return current;
  const response = await fetch("/api/v1/auth/csrf", { cache: "no-store" });
  const result = (await response.json()) as { token?: string };
  if (!response.ok || !result.token) {
    throw new Error("No se pudo preparar la solicitud segura.");
  }
  return result.token;
}

export function VatSettings() {
  const [vatPercent, setVatPercent] = useState("15");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/v1/admin/settings/vat", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const result = (await response.json()) as SettingsPayload | { error?: { message?: string } };
        if (!response.ok || !("data" in result)) {
          throw new Error(
            ("error" in result ? result.error?.message : undefined) ??
              "No se pudo cargar la configuración.",
          );
        }
        if (active) setVatPercent((result.data.vatBps / 100).toString());
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : "No se pudo cargar la configuración.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function save() {
    const percent = Number(vatPercent);
    const vatBps = percent * 100;
    if (
      vatPercent.trim() === "" ||
      !Number.isSafeInteger(vatBps) ||
      vatBps < 0 ||
      vatBps > 10_000
    ) {
      setError("Ingresa una tasa entre 0% y 100%, con hasta dos decimales.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const token = await csrfToken();
      const response = await fetch("/api/v1/admin/settings/vat", {
        method: "PUT",
        cache: "no-store",
        credentials: "same-origin",
        headers: {
          "content-type": "application/json",
          "x-csrf-token": token,
        },
        body: JSON.stringify({ vatBps }),
      });
      const result = (await response.json()) as UpdatePayload;
      if (!response.ok || !result.data) {
        throw new Error(result.error?.message ?? "No se pudo actualizar el IVA.");
      }
      setVatPercent((result.data.vatBps / 100).toString());
      setMessage("Tasa guardada. Los nuevos pedidos la usarán al calcular el IVA.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "No se pudo actualizar el IVA.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Impuesto al valor agregado</CardTitle>
        <p className="text-sm text-muted">
          Configuración en puntos base. El valor inicial es 15% (1500 puntos base).
        </p>
      </CardHeader>
      <CardContent className="max-w-md space-y-4">
        <div>
          <Label htmlFor="vat-percent">Tasa IVA (%)</Label>
          <Input
            disabled={loading || saving}
            id="vat-percent"
            inputMode="decimal"
            max="100"
            min="0"
            onChange={(event) => {
              setVatPercent(event.target.value);
              setMessage("");
            }}
            step="0.01"
            type="number"
            value={vatPercent}
          />
        </div>
        {error ? <p className="text-sm text-danger" role="alert">{error}</p> : null}
        {message ? <p aria-live="polite" className="text-sm text-success" role="status">{message}</p> : null}
        <Button disabled={loading || saving} onClick={() => void save()}>
          {loading ? "Cargando…" : saving ? "Guardando…" : "Guardar configuración"}
        </Button>
      </CardContent>
    </Card>
  );
}
