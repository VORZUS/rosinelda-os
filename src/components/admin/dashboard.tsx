"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CreditCard,
  FileText,
  Landmark,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow } from "@/components/ui/table";

interface DashboardData {
  salesCount: number;
  invoiceCount: number;
  revenueCents: number;
  voidCount: number;
  paymentMethods: { method: string; saleCount: number; revenueCents: number }[];
  topProducts: { productId: string; name: string; quantity: number }[];
  inventoryAlerts: { id: string; name: string; unit: string; onHandMilli: number; lowStockMilli: number }[];
  invoices: { invoiceId: string; number: string; issuedAt: string; customerName: string; totalCents: number; method: string; status: "ISSUED" | "VOID" }[];
  fromDate: string;
  toDate: string;
  timeZone: string;
}

const currency = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });
const methodLabels: Record<string, string> = { CASH: "Efectivo", CARD: "Tarjeta simulada", TRANSFER: "Transferencia" };
const methodIcons = { CASH: Banknote, CARD: CreditCard, TRANSFER: Landmark };

function money(cents: number) {
  return currency.format(cents / 100);
}

function quantity(milli: number, unit: string) {
  return `${new Intl.NumberFormat("es-EC", { maximumFractionDigits: 3 }).format(milli / 1000)} ${unit}`;
}

function shortDate(iso: string) {
  return new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function Dashboard({ initialFrom, initialTo }: { initialFrom: string; initialTo: string }) {
  const [fromDate, setFromDate] = useState(initialFrom);
  const [toDate, setToDate] = useState(initialTo);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (from = fromDate, to = toDate) => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams({ from, to });
      const response = await fetch(`/api/v1/dashboard?${query}`, { cache: "no-store", credentials: "same-origin" });
      const result = (await response.json()) as { data?: DashboardData; error?: { message?: string } };
      if (!response.ok || !result.data) throw new Error(result.error?.message ?? "No se pudo cargar el dashboard.");
      setData(result.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el dashboard.");
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    let active = true;
    async function initialLoad() {
      try {
        const query = new URLSearchParams({ from: initialFrom, to: initialTo });
        const response = await fetch(`/api/v1/dashboard?${query}`, { cache: "no-store", credentials: "same-origin" });
        const result = (await response.json()) as { data?: DashboardData; error?: { message?: string } };
        if (!response.ok || !result.data) throw new Error(result.error?.message ?? "No se pudo cargar el dashboard.");
        if (active) setData(result.data);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el dashboard.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void initialLoad();
    return () => { active = false; };
  }, [initialFrom, initialTo]);

  function applyDays(days: number) {
    const end = new Date(`${initialTo}T12:00:00Z`);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - days + 1);
    const from = start.toISOString().slice(0, 10);
    setFromDate(from);
    setToDate(initialTo);
    void load(from, initialTo);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-accent">Administración</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-primary">Resumen comercial</h1>
          <p className="mt-2 text-sm text-muted">Ventas facturadas e inventario · zona horaria America/Guayaquil</p>
        </div>
        <form className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface p-3" onSubmit={(event) => { event.preventDefault(); void load(); }}>
          <div className="flex flex-wrap gap-2" aria-label="Periodos rápidos">
            <Button disabled={loading} onClick={() => applyDays(1)} type="button" variant="outline">Hoy</Button>
            <Button disabled={loading} onClick={() => applyDays(7)} type="button" variant="outline">Últimos 7 días</Button>
          </div>
          <div className="w-36"><Label htmlFor="dashboard-from">Desde</Label><Input id="dashboard-from" max={toDate} onChange={(event) => setFromDate(event.target.value)} type="date" value={fromDate} /></div>
          <div className="w-36"><Label htmlFor="dashboard-to">Hasta</Label><Input id="dashboard-to" min={fromDate} onChange={(event) => setToDate(event.target.value)} type="date" value={toDate} /></div>
          <Button disabled={loading || !fromDate || !toDate} type="submit"><RefreshCw aria-hidden="true" size={16} />Actualizar</Button>
        </form>
      </div>

      {error ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger/30 bg-danger/5 p-4 text-sm text-danger" role="alert"><span>{error}</span><Button onClick={() => void load()} variant="secondary"><RefreshCw aria-hidden="true" size={15} />Reintentar</Button></div> : null}
      {loading && !data ? <div aria-busy="true" className="rounded-card border border-border bg-surface p-8 text-sm text-muted">Cargando datos persistidos…</div> : null}

      {data ? <>
        {data.topProducts[0] && (
          <section aria-label="Producto más vendido del periodo" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-caution-soft px-5 py-4">
            <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Producto más vendido del periodo</p>
              <p className="mt-1 text-lg font-bold text-primary">{data.topProducts[0].name}</p></div>
            <p className="font-semibold tabular-nums text-primary">{data.topProducts[0].quantity} u.</p>
          </section>
        )}
        <section aria-label="Indicadores del periodo" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric tone="yellow" icon={<ShoppingBag aria-hidden="true" size={19} />} label="Ventas del periodo" value={String(data.salesCount)} detail={`${data.voidCount} factura${data.voidCount === 1 ? "" : "s"} anulada${data.voidCount === 1 ? "" : "s"}`} />
          <Metric tone="sky" icon={<Banknote aria-hidden="true" size={19} />} label="Ingresos netos" value={money(data.revenueCents)} detail="Excluye facturas anuladas y pagos rechazados" />
          <Metric tone="beige" icon={<FileText aria-hidden="true" size={19} />} label="Facturas emitidas" value={String(data.invoiceCount)} detail="Conteo persistido en el periodo" />
          <Metric tone="red" icon={<AlertTriangle aria-hidden="true" size={19} />} label="Alertas de inventario" value={String(data.inventoryAlerts.length)} detail="Existencia igual o inferior al mínimo configurado" />
        </section>

        <div className="grid gap-5 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Ventas por método de pago</CardTitle><CardDescription>Solo cobros aprobados de facturas vigentes.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {data.paymentMethods.length ? data.paymentMethods.map((item) => {
                const Icon = methodIcons[item.method as keyof typeof methodIcons] ?? Banknote;
                return <div className="flex items-center gap-3 rounded-control border border-border p-3" key={item.method}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary"><Icon aria-hidden="true" size={18} /></span>
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{methodLabels[item.method] ?? item.method}</p><p className="text-xs text-muted">{item.saleCount} venta{item.saleCount === 1 ? "" : "s"}</p></div>
                  <div className="w-24 text-right sm:w-32"><p className="font-semibold tabular-nums">{money(item.revenueCents)}</p>
                    {data.revenueCents > 0 && <meter className="h-2 w-full accent-primary" aria-label={`Proporción de ingresos por ${methodLabels[item.method] ?? item.method}`} min={0} max={data.revenueCents} value={item.revenueCents} />}
                  </div>
                </div>;
              }) : <QuietEmpty>Sin pagos aprobados en este periodo.</QuietEmpty>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Productos más vendidos</CardTitle><CardDescription>Unidades de líneas facturadas y no anuladas.</CardDescription></CardHeader>
            <CardContent className="space-y-3">
              {data.topProducts.length ? data.topProducts.map((product, index) => <div className="flex items-center gap-3" key={product.productId}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-muted text-xs font-semibold text-muted">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{product.name}</span>
                <span className="text-sm font-semibold tabular-nums">{product.quantity} u.</span>
              </div>) : <QuietEmpty>Sin productos vendidos en este periodo.</QuietEmpty>}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-5 xl:grid-cols-[0.8fr_1.2fr]">
          <Card>
            <CardHeader><CardTitle>Inventario prioritario</CardTitle><CardDescription>Existencia actual frente al mínimo registrado.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {data.inventoryAlerts.length ? data.inventoryAlerts.map((item) => {
                const shortfall = item.lowStockMilli - item.onHandMilli;
                return <div className="flex items-center justify-between gap-3 rounded-control border border-caution/25 bg-caution/5 p-3" key={item.id}>
                <div className="min-w-0"><p className="truncate text-sm font-medium">{item.name}</p><p className="text-xs text-muted">Mínimo {quantity(item.lowStockMilli, item.unit)}</p>
                  <p className="mt-1 text-xs font-semibold text-primary">{shortfall > 0 ? `Reponer al menos ${quantity(shortfall, item.unit)} para alcanzar el mínimo` : "En el mínimo configurado"}</p></div>
                <span className="whitespace-nowrap text-sm font-semibold text-caution">{quantity(item.onHandMilli, item.unit)}</span>
              </div>;
              }) : <QuietEmpty>Sin alertas de inventario registradas.</QuietEmpty>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-end justify-between"><div><CardTitle>Historial de facturas</CardTitle><CardDescription>Incluye el estado de cada anulación.</CardDescription></div><Link className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline" href="/invoices">Ver todas<ArrowUpRight aria-hidden="true" size={15} /></Link></CardHeader>
            <Table caption="Facturas del periodo"><TableHeader><TableRow><TableHead>Comprobante</TableHead><TableHead>Cliente</TableHead><TableHead>Método</TableHead><TableHead>Total</TableHead><TableHead>Estado</TableHead></TableRow></TableHeader><TableBody>
              {data.invoices.length ? data.invoices.map((invoice) => <TableRow key={invoice.invoiceId}><TableCell><Link className="font-semibold text-primary hover:underline" href={`/invoices/${invoice.invoiceId}`}>{invoice.number}</Link><span className="mt-1 block text-xs text-muted">{shortDate(invoice.issuedAt)}</span></TableCell><TableCell>{invoice.customerName}</TableCell><TableCell>{methodLabels[invoice.method] ?? invoice.method}</TableCell><TableCell className="font-semibold tabular-nums">{money(invoice.totalCents)}</TableCell><TableCell><span className={invoice.status === "VOID" ? "rounded-full bg-danger/10 px-2.5 py-1 text-xs font-semibold text-danger" : "rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success"}>{invoice.status === "VOID" ? "Anulada" : "Emitida"}</span></TableCell></TableRow>) : <TableEmpty colSpan={5}>No hay facturas en este periodo.</TableEmpty>}
            </TableBody></Table>
          </Card>
        </div>
      </> : null}
    </div>
  );
}

function Metric({ icon, label, value, detail, tone }: { icon: React.ReactNode; label: string; value: string; detail: string; tone: "yellow" | "sky" | "beige" | "red" }) {
  const tones = {
    yellow: "border-t-caution bg-caution-soft text-primary",
    sky: "border-t-info bg-info-soft text-primary",
    beige: "border-t-primary bg-surface-muted text-primary",
    red: "border-t-accent bg-accent text-white",
  };
  return <Card className={`overflow-hidden border-t-4 ${tones[tone].split(" ")[0]}`}><CardContent className="flex min-h-36 items-start justify-between gap-4 pt-5"><div className="min-w-0"><p className="text-sm font-bold text-muted">{label}</p><p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums text-foreground">{value}</p><p className="mt-1 text-xs leading-5 text-muted">{detail}</p></div><span className={`flex size-11 shrink-0 items-center justify-center rounded-control ${tones[tone].split(" ").slice(1).join(" ")}`}>{icon}</span></CardContent></Card>;
}

function QuietEmpty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-control border border-dashed border-border px-4 py-6 text-center text-sm text-muted">{children}</p>;
}
