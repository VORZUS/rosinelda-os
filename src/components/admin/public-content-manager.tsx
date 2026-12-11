"use client";

import { useEffect, useState } from "react";
import { Megaphone, Plus, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/form";

interface Promotion { id: string; title: string; description: string; startsAt: string; endsAt: string; status: "DRAFT" | "PUBLISHED"; }
interface Content { title: string; body: string; published: boolean; }

function csrfCookie() {
  return document.cookie.split(";").map((entry) => entry.trim()).find((entry) => entry.startsWith("rosinelda_csrf="))?.slice("rosinelda_csrf=".length) ?? "";
}

async function csrfToken() {
  const existing = csrfCookie();
  if (existing) return existing;
  const response = await fetch("/api/v1/auth/csrf", { cache: "no-store" });
  const result = (await response.json()) as { token?: string };
  if (!response.ok || !result.token) throw new Error("No se pudo preparar la solicitud segura.");
  return result.token;
}

function guayaquilInputToUtc(value: string) {
  return new Date(`${value}:00-05:00`).toISOString();
}

export function PublicContentManager() {
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [announcement, setAnnouncement] = useState<Content>({ title: "", body: "", published: false });
  const [promo, setPromo] = useState({ title: "", description: "", startsAt: "", endsAt: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [promosResponse, contentResponse] = await Promise.all([
          fetch("/api/v1/admin/promotions", { cache: "no-store" }),
          fetch("/api/v1/admin/public-content", { cache: "no-store" }),
        ]);
        const [promos, content] = await Promise.all([promosResponse.json(), contentResponse.json()]) as [
          { data?: { promotions: Promotion[] }; error?: { message?: string } },
          { data?: { content: (Content & { updatedAt?: string }) | null }; error?: { message?: string } },
        ];
        if (!promosResponse.ok || !contentResponse.ok || !promos.data || !content.data) {
          throw new Error(promos.error?.message ?? content.error?.message ?? "No se pudo cargar el contenido.");
        }
        if (!active) return;
        setPromotions(promos.data.promotions);
        if (content.data.content) setAnnouncement(content.data.content);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el contenido.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function request(url: string, method: string, body: unknown) {
    const token = await csrfToken();
    const response = await fetch(url, { method, cache: "no-store", credentials: "same-origin", headers: { "content-type": "application/json", "x-csrf-token": token }, body: JSON.stringify(body) });
    const result = (await response.json()) as { data?: unknown; error?: { message?: string } };
    if (!response.ok) throw new Error(result.error?.message ?? "No se pudo guardar el contenido.");
    return result;
  }

  async function saveAnnouncement() {
    setSaving(true); setError(""); setNotice("");
    try {
      await request("/api/v1/admin/public-content", "PUT", announcement);
      setNotice("Contenido guardado.");
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "No se pudo guardar."); }
    finally { setSaving(false); }
  }

  async function createPromotion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      await request("/api/v1/admin/promotions", "POST", { ...promo, startsAt: guayaquilInputToUtc(promo.startsAt), endsAt: guayaquilInputToUtc(promo.endsAt) });
      setPromo({ title: "", description: "", startsAt: "", endsAt: "" });
      const response = await fetch("/api/v1/admin/promotions", { cache: "no-store" });
      const result = (await response.json()) as { data?: { promotions: Promotion[] } };
      if (result.data) setPromotions(result.data.promotions);
      setNotice("Promoción guardada como borrador. Publícala cuando el contenido esté confirmado.");
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "No se pudo guardar."); }
    finally { setSaving(false); }
  }

  async function setStatus(item: Promotion, status: Promotion["status"]) {
    setSaving(true); setError(""); setNotice("");
    try {
      await request(`/api/v1/admin/promotions/${item.id}`, "PUT", { status });
      setPromotions((current) => current.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
      setNotice(status === "PUBLISHED" ? "Promoción publicada." : "Promoción retirada y guardada como borrador.");
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "No se pudo actualizar."); }
    finally { setSaving(false); }
  }

  return <div className="mx-auto max-w-5xl space-y-6">
    <div><p className="text-sm font-medium text-primary">ROSINELDA EXPERIENCE</p><h1 className="mt-1 text-3xl font-semibold tracking-tight">Contenido público</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Gestiona anuncios y promociones persistidos. Solo lo publicado y vigente aparece en la portada.</p></div>
    {error ? <p className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger" role="alert">{error}</p> : null}
    {notice ? <p className="rounded-control border border-success/30 bg-success/5 p-3 text-sm text-success" role="status">{notice}</p> : null}
    {loading ? <p aria-busy="true" className="rounded-card border border-border bg-surface p-6 text-sm text-muted">Cargando contenido…</p> : <>
      <Card><CardHeader><CardTitle>Anuncio de portada</CardTitle><CardDescription>El texto se publica exactamente como fue ingresado. Usa únicamente información verificada y autorizada.</CardDescription></CardHeader><CardContent className="grid gap-4 sm:grid-cols-2">
        <div><Label htmlFor="announcement-title">Título</Label><Input id="announcement-title" maxLength={100} onChange={(event) => setAnnouncement({ ...announcement, title: event.target.value })} value={announcement.title} /></div>
        <div className="flex items-end"><label className="flex min-h-11 items-center gap-2 text-sm"><input checked={announcement.published} onChange={(event) => setAnnouncement({ ...announcement, published: event.target.checked })} type="checkbox" />Publicar anuncio</label></div>
        <div className="sm:col-span-2"><Label htmlFor="announcement-body">Texto</Label><Textarea id="announcement-body" maxLength={1000} onChange={(event) => setAnnouncement({ ...announcement, body: event.target.value })} rows={3} value={announcement.body} /></div>
        <div className="sm:col-span-2"><Button disabled={saving || loading} onClick={() => void saveAnnouncement()}><Save aria-hidden="true" size={16} />Guardar anuncio</Button></div>
      </CardContent></Card>

      <Card><CardHeader><CardTitle>Nueva promoción</CardTitle><CardDescription>Sin medios ni precios. Las fechas se ingresan en America/Guayaquil y se guardan en UTC.</CardDescription></CardHeader><CardContent><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void createPromotion(event)}>
        <div><Label htmlFor="promo-title">Título</Label><Input id="promo-title" maxLength={100} onChange={(event) => setPromo({ ...promo, title: event.target.value })} required value={promo.title} /></div>
        <div className="sm:col-span-2"><Label htmlFor="promo-description">Descripción</Label><Textarea id="promo-description" maxLength={800} onChange={(event) => setPromo({ ...promo, description: event.target.value })} required rows={3} value={promo.description} /></div>
        <div><Label htmlFor="promo-start">Inicio</Label><Input id="promo-start" onChange={(event) => setPromo({ ...promo, startsAt: event.target.value })} required type="datetime-local" value={promo.startsAt} /></div>
        <div><Label htmlFor="promo-end">Fin</Label><Input id="promo-end" onChange={(event) => setPromo({ ...promo, endsAt: event.target.value })} required type="datetime-local" value={promo.endsAt} /></div>
        <div className="sm:col-span-2"><Button disabled={saving}><Plus aria-hidden="true" size={16} />Crear borrador</Button></div>
      </form></CardContent></Card>

      <Card><CardHeader><CardTitle>Promociones guardadas</CardTitle><CardDescription>Los borradores no son visibles en la web.</CardDescription></CardHeader><CardContent className="space-y-3">
        {promotions.length ? promotions.map((item) => <article className="flex flex-col gap-3 rounded-control border border-border p-4 sm:flex-row sm:items-center" key={item.id}>
          <div className="min-w-0 flex-1"><p className="font-semibold">{item.title}</p><p className="mt-1 text-sm text-muted">{item.description}</p><p className="mt-2 text-xs text-muted">{new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" }).format(new Date(item.startsAt))} — {new Intl.DateTimeFormat("es-EC", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Guayaquil" }).format(new Date(item.endsAt))}</p></div>
          <span className="w-fit rounded-full bg-surface-muted px-2.5 py-1 text-xs font-semibold">{item.status === "PUBLISHED" ? "Publicada" : "Borrador"}</span>
          <div className="flex flex-wrap gap-2">{item.status !== "PUBLISHED" ? <Button disabled={saving} onClick={() => void setStatus(item, "PUBLISHED")} variant="secondary">Publicar</Button> : <Button disabled={saving} onClick={() => void setStatus(item, "DRAFT")} variant="ghost">Retirar</Button>}</div>
        </article>) : <p className="rounded-control border border-dashed border-border p-6 text-center text-sm text-muted">No hay promociones guardadas.</p>}
      </CardContent></Card>
    </>}
    <p className="flex items-center gap-2 text-xs leading-5 text-muted"><Megaphone aria-hidden="true" size={15} />No se generan automáticamente precios, productos, contactos ni condiciones comerciales.</p>
  </div>;
}
