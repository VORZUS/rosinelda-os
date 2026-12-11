import {
  Activity,
  ArrowUpRight,
  Boxes,
  CircleDollarSign,
  PackageSearch,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { AppShell } from "@/components/navigation/app-shell";
import { FadeIn } from "@/components/ui/fade-in";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import {
  Table,
  TableBody,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const indicators = [
  { label: "Ventas del día", Icon: CircleDollarSign },
  { label: "Productos vendidos", Icon: ShoppingBag },
  { label: "Stock bajo", Icon: PackageSearch },
  { label: "Actividad", Icon: Activity },
];

export default function AdminDashboardPage() {
  return (
    <AppShell active="dashboard">
      <div className="mx-auto max-w-7xl space-y-7">
        <FadeIn>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-sm font-medium text-primary">
                Panel administrativo
              </p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Resumen
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                Estructura visual provisional. Los indicadores y registros
                aparecerán al conectar datos persistentes.
              </p>
            </div>
            <Link
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              href="/pos"
            >
              <ShoppingBag aria-hidden="true" size={17} />
              Abrir punto de venta
              <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </FadeIn>

        <FadeIn delay={0.04}>
          <section
            aria-label="Indicadores del panel, sin datos conectados"
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            {indicators.map(({ label, Icon }) => (
              <Card className="min-w-0" key={label}>
                <CardContent className="flex min-h-32 items-start justify-between gap-4 pt-5 sm:pt-6">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-muted">{label}</p>
                    <p
                      aria-label="Sin datos"
                      className="mt-3 text-3xl font-semibold tracking-tight text-foreground"
                    >
                      —
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Datos no conectados
                    </p>
                  </div>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <Icon aria-hidden="true" size={19} />
                  </span>
                </CardContent>
              </Card>
            ))}
          </section>
        </FadeIn>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <FadeIn delay={0.08}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Actividad</CardTitle>
                <CardDescription>
                  Resumen visual preparado para datos conectados.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <EmptyState
                  className="min-h-64 rounded-control border border-dashed border-border bg-surface-muted/60"
                  description="Las visualizaciones aparecerán cuando existan datos persistidos. No se muestran valores de demostración."
                  icon={<Activity aria-hidden="true" size={21} />}
                  title="Sin datos disponibles"
                />
              </CardContent>
            </Card>
          </FadeIn>

          <FadeIn delay={0.12}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Espacios de trabajo</CardTitle>
                <CardDescription>
                  Accesos visuales; los módulos aún no están conectados.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <WorkspaceLink
                  description="Estructura de caja sin catálogo ni cobros."
                  href="/pos"
                  icon={<ShoppingBag aria-hidden="true" size={18} />}
                  title="Punto de venta"
                />
                <WorkspacePlaceholder
                  icon={<Boxes aria-hidden="true" size={18} />}
                  title="Catálogo e inventario"
                />
              </CardContent>
            </Card>
          </FadeIn>
        </div>

        <FadeIn delay={0.16}>
          <Card>
            <CardHeader>
              <CardTitle>Registros recientes</CardTitle>
              <CardDescription>
                La tabla está lista para datos autorizados del backend.
              </CardDescription>
            </CardHeader>
            <Table caption="Registros recientes">
              <TableHeader>
                <TableRow>
                  <TableHead>Referencia</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Importe</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableEmpty colSpan={4}>
                  Sin registros. No hay datos conectados.
                </TableEmpty>
              </TableBody>
            </Table>
          </Card>
        </FadeIn>
      </div>
    </AppShell>
  );
}

interface WorkspaceLinkProps {
  description: string;
  href: string;
  icon: ReactNode;
  title: string;
}

function WorkspaceLink({
  description,
  href,
  icon,
  title,
}: WorkspaceLinkProps) {
  return (
    <Link
      className="group flex items-center gap-3 rounded-control border border-border p-3 transition-colors hover:border-primary/30 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      href={href}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/8 text-primary">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">
          {title}
        </span>
        <span className="mt-0.5 block text-xs leading-5 text-muted">
          {description}
        </span>
      </span>
      <ArrowUpRight
        aria-hidden="true"
        className="shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none"
        size={16}
      />
    </Link>
  );
}

interface WorkspacePlaceholderProps {
  icon: ReactNode;
  title: string;
}

function WorkspacePlaceholder({ icon, title }: WorkspacePlaceholderProps) {
  return (
    <div
      aria-disabled="true"
      className="flex items-center gap-3 rounded-control border border-dashed border-border p-3 text-muted"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted">
        {icon}
      </span>
      <span className="text-sm font-medium">{title} · próximamente</span>
    </div>
  );
}
