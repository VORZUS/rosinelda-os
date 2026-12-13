"use client";

import { useEffect, useState, type FormEvent } from "react";
import { fetchCsrfToken } from "@/lib/auth/csrf";

export function ExpressControl() {
  const [settings, setSettings] = useState<{ enabled: boolean; ttlMinutes: number }>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/v1/express?mode=admin", { signal: abort.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setSettings((await response.json()).data);
    }).catch(() => { if (!abort.signal.aborted) setNotice("Configuración Express no disponible."); });
    return () => abort.abort();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    setBusy(true);
    try {
      const response = await fetch("/api/v1/express", {
        method: "PUT", headers: { "content-type": "application/json", "x-csrf-token": await fetchCsrfToken() },
        body: JSON.stringify(settings),
      });
      if (!response.ok) throw new Error();
      setNotice("Configuración Express guardada.");
    } catch { setNotice("No se pudo guardar la configuración."); }
    finally { setBusy(false); }
  }

  return <section className="space-y-3 rounded-card border border-border bg-surface p-5" aria-labelledby="express-config">
    <h2 id="express-config" className="text-xl font-semibold">Laboratorio experimental · Rosinelda Express</h2>
    {settings && <form onSubmit={save} className="space-y-3">
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={settings.enabled}
        onChange={event => setSettings({ ...settings, enabled: event.target.checked })} /> Habilitar pedidos, QR y turnos</label>
      <label className="grid w-fit gap-1">Vencimiento en minutos
        <input type="number" min="5" max="120" required className="rounded-control border border-border p-2" value={settings.ttlMinutes}
          onChange={event => setSettings({ ...settings, ttlMinutes: Number(event.target.value) })} />
      </label>
      <button type="submit" disabled={busy} className="min-h-11 rounded-control bg-primary px-4 text-primary-foreground">Guardar Express</button>
    </form>}
    <p role="status">{notice}</p>
  </section>;
}
