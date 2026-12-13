"use client";

import { useEffect, useState, type FormEvent } from "react";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { isSeasonId, seasonNames } from "@/lib/seasons";
import type { SeasonSettings } from "@/server/catalog/season-settings";
import { SeasonSurface } from "@/components/public/season-surface";

const endpoint = "/api/v1/admin/settings/seasons";
const toggles = {
  enabled: "Habilitar temporadas",
  automatic: "Aplicar programación automática",
  visitors: "Permitir que los visitantes elijan un tema personal",
  decorations: "Mostrar decoraciones",
  animations: "Mostrar animaciones estacionales",
} as const;

export function SeasonSettingsForm() {
  const [settings, setSettings] = useState<SeasonSettings>();
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setSettings((await response.json()).data);
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("No se pudo cargar la configuración.");
    });
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!settings || saving) return;
    setSaving(true);
    setMessage("");
    try {
      const token = await fetchCsrfToken();
      const response = await fetch(endpoint, {
        method: "PUT", headers: { "content-type": "application/json", "x-csrf-token": token },
        body: JSON.stringify(settings),
      });
      if (!response.ok) throw new Error();
      setMessage("Configuración guardada.");
    } catch {
      setMessage("No se pudo guardar. Revisa las fechas y vuelve a intentarlo.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="space-y-4 rounded-card border border-border bg-surface p-5" aria-labelledby="season-settings-title">
    <h2 id="season-settings-title" className="text-xl font-semibold">Apariencia y temporadas</h2>
    <p className="text-sm text-muted">Las fechas usan la hora de Guayaquil. Si hay fechas superpuestas, se aplica la prioridad más alta.</p>
    {settings ? <form className="space-y-4" onSubmit={save}>
      <fieldset className="space-y-4" disabled={saving}>
        <legend className="sr-only">Ajustes de temporada</legend>
        <label className="grid gap-1">Tema manual
          <select className="max-w-xs rounded-control border border-border p-2" value={settings.manual} onChange={event => {
            const manual = event.target.value;
            if (isSeasonId(manual)) setSettings({ ...settings, manual });
          }}>
            {Object.entries(seasonNames).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(toggles).map(([key, label]) => {
            const setting = key as keyof typeof toggles;
            return <label className="flex min-h-11 items-center gap-2" key={key}>
              <input type="checkbox" checked={settings[setting]} onChange={event => setSettings({ ...settings, [setting]: event.target.checked })} />
              {label}
            </label>;
          })}
        </div>
        <details>
          <summary className="cursor-pointer font-semibold">Vista previa</summary>
          <SeasonSurface season={settings.manual} visitors={false} decorations={settings.decorations} animations={settings.animations}>
            <div className="cinema-hero p-6"><p className="cinema-kicker">{seasonNames[settings.manual]}</p><p className="text-xl">Sabores que dejan huella.</p></div>
          </SeasonSurface>
        </details>
        {settings.schedules.map((entry, index) => {
          const update = (change: Partial<typeof entry>) => setSettings({
            ...settings, schedules: settings.schedules.map(row => row.id === entry.id ? { ...row, ...change } : row),
          });
          return <fieldset key={entry.id} className="grid gap-2 rounded-control border border-border p-3 sm:grid-cols-2">
            <legend className="px-1 font-medium">Campaña {index + 1}</legend>
            <label className="grid gap-1">Tema
              <select className="rounded-control border border-border p-2" value={entry.season} onChange={event => {
                const value = event.target.value;
                if (isSeasonId(value)) update({ season: value });
              }}>
                {Object.entries(seasonNames).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
              </select>
            </label>
            <label className="grid gap-1">Inicio<input className="rounded-control border border-border p-2" required type="date" value={entry.start} onChange={event => update({ start: event.target.value })} /></label>
            <label className="grid gap-1">Fin<input className="rounded-control border border-border p-2" required type="date" min={entry.start} value={entry.end} onChange={event => update({ end: event.target.value })} /></label>
            <label className="grid gap-1">Prioridad<input className="rounded-control border border-border p-2" required type="number" min="0" max="100" value={entry.priority} onChange={event => update({ priority: event.target.valueAsNumber })} /></label>
            <button className="min-h-11 justify-self-start underline" type="button" onClick={() => setSettings({ ...settings, schedules: settings.schedules.filter(row => row.id !== entry.id) })}>Quitar campaña</button>
          </fieldset>;
        })}
        <div className="flex flex-wrap gap-3">
          <button className="min-h-11 rounded-control border border-border px-3" type="button" disabled={settings.schedules.length >= 60}
            onClick={() => setSettings({ ...settings, schedules: [...settings.schedules, { id: crypto.randomUUID(), season: settings.manual, start: "", end: "", priority: 0 }] })}>Añadir campaña</button>
          <button className="min-h-11 rounded-control border border-border px-3" type="button" onClick={() => setSettings({ ...settings, manual: "classic", enabled: false })}>Restaurar Cobre & Rosa</button>
          <button className="min-h-11 rounded-control bg-primary px-4 font-semibold text-primary-foreground" type="submit">Guardar temporadas</button>
        </div>
      </fieldset>
    </form> : !message && <p role="status">Cargando temporadas…</p>}
    <p role="status">{message}</p>
  </section>;
}
