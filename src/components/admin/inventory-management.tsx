"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/form";
import { fetchCsrfToken } from "@/lib/auth/csrf";

type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  active: boolean;
  onHandQuantity: number;
  lowStockQuantity: number;
  lowStock: boolean;
};

type Movement = {
  id: number;
  kind: string;
  deltaQuantity: number;
  adjustmentKey: string | null;
  reason: string;
  createdAt: number;
};

type ApiResult = {
  data?: {
    items?: InventoryItem[];
    item?: InventoryItem;
    movements?: Movement[];
    movement?: Movement;
  };
  error?: { message?: string };
};

async function readJson(response: Response): Promise<ApiResult> {
  const result: unknown = await response.json();
  if (typeof result !== "object" || result === null) {
    throw new Error("Respuesta inválida del servidor.");
  }
  return result as ApiResult;
}

async function requestJson(
  path: string,
  method: string,
  body?: unknown,
  onUnauthorized?: () => void,
): Promise<ApiResult> {
  const headers = new Headers();
  if (body !== undefined) {
    headers.set("content-type", "application/json");
    headers.set("x-csrf-token", await fetchCsrfToken());
  }
  const response = await fetch(path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) {
    onUnauthorized?.();
    throw new Error("La sesión expiró.");
  }
  const result = await readJson(response);
  if (!response.ok) {
    throw new Error(result.error?.message ?? "No se pudo completar la operación.");
  }
  return result;
}

export function InventoryManagement() {
  const router = useRouter();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stockSearch, setStockSearch] = useState("");
  const [stockFilter, setStockFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const loadItems = useCallback(async () => {
    try {
      const result = await requestJson(
        "/api/v1/admin/inventory/items",
        "GET",
        undefined,
        () => router.replace("/auth/login"),
      );
      if (!result.data?.items) throw new Error("No se recibió la lista de insumos.");
      setItems(result.data.items);
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo cargar inventario.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(loadItems);
  }, [loadItems]);

  async function submitItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson("/api/v1/admin/inventory/items", "POST", {
        sku: values.get("sku"),
        name: values.get("name"),
        unit: values.get("unit"),
        initialQuantity: Number(values.get("initialQuantity") || 0),
        initialReason: values.get("initialReason") || undefined,
        lowStockQuantity: Number(values.get("lowStockQuantity") || 0),
      }, () => router.replace("/auth/login"));
      form.reset();
      setNotice("Insumo agregado y apertura registrada.");
      await loadItems();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo crear el insumo.");
    } finally {
      setSaving(false);
    }
  }

  async function adjust(item: InventoryItem, deltaQuantity: number, reason: string) {
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson(
        `/api/v1/admin/inventory/items/${encodeURIComponent(item.id)}/movements`,
        "POST",
        {
          idempotencyKey: `inv-${crypto.randomUUID()}`,
          deltaQuantity,
          reason,
        },
        () => router.replace("/auth/login"),
      );
      setNotice(`Movimiento registrado para ${item.name}.`);
      await loadItems();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo registrar el movimiento.");
    } finally {
      setSaving(false);
    }
  }

  async function updateItem(
    item: InventoryItem,
    changes: { name?: string; active?: boolean; lowStockQuantity?: number; reason: string },
  ) {
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson(
        `/api/v1/admin/inventory/items/${encodeURIComponent(item.id)}`,
        "PATCH",
        changes,
        () => router.replace("/auth/login"),
      );
      setNotice(`Insumo ${item.name}: cambios guardados.`);
      await loadItems();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo actualizar el insumo.");
    } finally {
      setSaving(false);
    }
  }

  const visibleItems = items.filter(item =>
    (item.name + " " + item.sku).toLocaleLowerCase("es").includes(stockSearch.trim().toLocaleLowerCase("es")) &&
    (stockFilter === "all" || (item.active && (stockFilter === "empty" ? item.onHandQuantity === 0 : item.lowStock))));

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Gestión de inventario</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Insumos y existencias
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Las cantidades se ingresan en unidades base enteras (g, ml o unidad).
            Cada cambio genera un movimiento inmutable con motivo.
          </p>
        </div>
        <Button onClick={() => { setLoading(true); setPageError(""); void loadItems(); }} variant="outline">
          <RefreshCw aria-hidden="true" size={16} />
          Actualizar
        </Button>
      </header>

      {pageError ? (
        <p aria-live="assertive" className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger" role="alert">
          {pageError}
        </p>
      ) : null}
      {notice ? (
        <p aria-live="polite" className="rounded-control border border-success/30 bg-success/5 p-3 text-sm text-success" role="status">
          {notice}
        </p>
      ) : null}

      <Card><details>
        <summary className="cursor-pointer p-4 font-semibold text-primary focus-visible:outline-2">Agregar insumo</summary>
        <CardContent>
          <form className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" onSubmit={(event) => void submitItem(event)}>
            <div>
              <Label className="mb-1.5 block" htmlFor="inventory-name">Nombre</Label>
              <Input id="inventory-name" maxLength={160} name="name" required />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="inventory-sku">Código interno</Label>
              <Input id="inventory-sku" maxLength={80} name="sku" pattern="[A-Z0-9][A-Z0-9._-]*" required />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="inventory-unit">Unidad base</Label>
              <Select defaultValue="g" id="inventory-unit" name="unit">
                <option value="g">Gramos (g)</option>
                <option value="ml">Mililitros (ml)</option>
                <option value="unidad">Unidades</option>
              </Select>
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="initial-quantity">Existencia inicial</Label>
              <Input defaultValue={0} id="initial-quantity" min={0} name="initialQuantity" required type="number" />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="initial-reason">Motivo de apertura si hay stock</Label>
              <Input id="initial-reason" maxLength={500} name="initialReason" />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor="low-stock-quantity">Alerta bajo mínimo</Label>
              <Input defaultValue={0} id="low-stock-quantity" min={0} name="lowStockQuantity" required type="number" />
            </div>
            <div className="sm:col-span-2 xl:col-span-3">
              <Button disabled={saving} type="submit">Crear insumo</Button>
            </div>
          </form>
        </CardContent>
      </details></Card>

      <section aria-labelledby="inventory-list-heading" className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-foreground" id="inventory-list-heading">Insumos registrados</h2>
            <p className="mt-1 text-sm text-muted">{items.length} registros · {items.filter((item) => item.lowStock && item.active).length} con existencias bajo el mínimo</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="stock-search">Buscar insumo</Label><Input id="stock-search" type="search" value={stockSearch} onChange={event => setStockSearch(event.target.value)} /></div>
          <div><Label htmlFor="stock-filter">Existencias</Label><Select id="stock-filter" value={stockFilter} onChange={event => setStockFilter(event.target.value)}><option value="all">Todas</option><option value="low">En el mínimo o por debajo</option><option value="empty">Agotadas</option></Select></div>
        </div>
        {loading ? (
          <p aria-live="polite" className="py-8 text-sm text-muted" role="status">Cargando inventario…</p>
        ) : visibleItems.length === 0 ? (
          <Card><CardContent className="py-10 text-sm text-muted">No hay insumos registrados.</CardContent></Card>
        ) : (
          <div className="grid gap-4">
            {visibleItems.map((item) => (
              <InventoryItemRow
                item={item}
                key={item.id}
                onAdjust={adjust}
                onUpdate={updateItem}
                saving={saving}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function InventoryItemRow({
  item,
  saving,
  onAdjust,
  onUpdate,
}: {
  item: InventoryItem;
  saving: boolean;
  onAdjust: (item: InventoryItem, deltaQuantity: number, reason: string) => void;
  onUpdate: (
    item: InventoryItem,
    changes: { name?: string; active?: boolean; lowStockQuantity?: number; reason: string },
  ) => void;
}) {
  const router = useRouter();
  const [movements, setMovements] = useState<Movement[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");

  async function toggleHistory() {
    const next = !historyOpen;
    setHistoryOpen(next);
    if (!next || movements.length > 0) return;
    setHistoryLoading(true);
    setHistoryError("");
    try {
      const result = await requestJson(
        `/api/v1/admin/inventory/items/${encodeURIComponent(item.id)}/movements`,
        "GET",
        undefined,
        () => router.replace("/auth/login"),
      );
      setMovements(result.data?.movements ?? []);
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "No se pudo cargar el historial.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const quantity = Number(data.get("quantity"));
    const reason = String(data.get("reason") ?? "").trim();
    if (!Number.isSafeInteger(quantity) || quantity === 0 || !reason) return;
    void onAdjust(item, quantity, reason);
    form.reset();
  }

  function submitSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onUpdate(item, {
      lowStockQuantity: Number(data.get("lowStockQuantity")),
      reason: String(data.get("reason") ?? ""),
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <CardTitle>{item.name}</CardTitle>
          <p className="mt-1 text-xs text-muted">{item.sku} · {item.unit} · {item.active ? "Activo" : "Inactivo"}</p>
        </div>
        <div className="flex items-center gap-2">
          {item.lowStock && item.active ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">
              <AlertTriangle aria-hidden="true" size={14} /> {item.onHandQuantity === 0 ? "Agotado" : "Stock bajo"}
            </span>
          ) : item.active ? <span className="text-xs font-semibold text-muted">Stock normal</span> : null}
          <span className="text-xl font-semibold tabular-nums text-foreground">{item.onHandQuantity} {item.unit}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]">
          <form className="grid gap-3 sm:grid-cols-[10rem_minmax(12rem,1fr)_auto] sm:items-end" onSubmit={submitAdjustment}>
            <div>
              <Label className="mb-1.5 block" htmlFor={`quantity-${item.id}`}>Cambio en {item.unit}</Label>
              <Input aria-describedby={`quantity-help-${item.id}`} id={`quantity-${item.id}`} name="quantity" required step={1} type="number" />
              <span className="sr-only" id={`quantity-help-${item.id}`}>Usa positivo para ingreso o negativo para salida.</span>
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor={`reason-${item.id}`}>Motivo obligatorio</Label>
              <Input id={`reason-${item.id}`} maxLength={500} name="reason" required />
            </div>
            <Button disabled={saving || !item.active} size="sm" type="submit">
              <ArrowDownToLine aria-hidden="true" size={15} />
              Registrar
            </Button>
          </form>

          <form className="grid gap-3 sm:grid-cols-[8rem_minmax(12rem,1fr)_auto]" onSubmit={submitSettings}>
            <div>
              <Label className="mb-1.5 block" htmlFor={`minimum-${item.id}`}>Mínimo ({item.unit})</Label>
              <Input defaultValue={item.lowStockQuantity} id={`minimum-${item.id}`} min={0} name="lowStockQuantity" required type="number" />
            </div>
            <div>
              <Label className="mb-1.5 block" htmlFor={`settings-reason-${item.id}`}>Motivo de ajuste</Label>
              <Input id={`settings-reason-${item.id}`} maxLength={500} name="reason" required />
            </div>
            <Button disabled={saving} size="sm" type="submit" variant="outline">Guardar mínimo</Button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            disabled={saving}
            onClick={() =>
              onUpdate(item, {
                active: !item.active,
                reason: item.active ? "Desactivación solicitada desde inventario" : "Reactivación solicitada desde inventario",
              })
            }
            size="sm"
            variant="outline"
          >
            {item.active ? "Desactivar insumo" : "Reactivar insumo"}
          </Button>
          <Button onClick={() => void toggleHistory()} size="sm" variant="ghost">
            <ArrowUpFromLine aria-hidden="true" size={15} />
            {historyOpen ? "Ocultar historial" : "Ver historial"}
          </Button>
        </div>
        {historyOpen ? (
          <div className="rounded-control border border-border p-3">
            <h3 className="text-sm font-semibold text-foreground">Movimientos recientes</h3>
            {historyError ? (
              <p aria-live="assertive" className="mt-2 text-sm text-danger" role="alert">{historyError}</p>
            ) : null}
            {historyLoading ? (
              <p aria-live="polite" className="py-3 text-sm text-muted" role="status">Cargando historial…</p>
            ) : movements.length === 0 ? (
              <p className="py-3 text-sm text-muted">No hay movimientos registrados.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {movements.map((movement) => (
                  <li className="flex flex-col gap-1 py-2 text-sm sm:flex-row sm:justify-between" key={movement.id}>
                    <span>{movement.kind} · {movement.deltaQuantity > 0 ? "+" : ""}{movement.deltaQuantity} {item.unit} · {movement.reason}</span>
                    <time className="text-xs text-muted" dateTime={new Date(movement.createdAt).toISOString()}>
                      {new Date(movement.createdAt).toLocaleString("es-EC")}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
