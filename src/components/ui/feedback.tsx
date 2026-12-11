import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, Info, LoaderCircle, X } from "lucide-react";

import { Button } from "./button";
import { cn } from "./cn";

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center px-5 py-10 text-center",
        className,
      )}
    >
      {icon ? (
        <div
          aria-hidden="true"
          className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent"
        >
          {icon}
        </div>
      ) : null}
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-muted">
        {description}
      </p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

interface LoadingStateProps {
  label?: string;
  className?: string;
}

export function LoadingState({
  label = "Cargando contenido",
  className,
}: LoadingStateProps) {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className={cn(
        "flex items-center justify-center gap-3 p-8 text-sm text-muted",
        className,
      )}
      role="status"
    >
      <LoaderCircle
        aria-hidden="true"
        className="animate-spin motion-reduce:animate-none"
        size={18}
      />
      <span>{label}</span>
    </div>
  );
}

interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({
  title = "No se pudo cargar el contenido",
  description,
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-3 rounded-control border border-danger/20 bg-danger-soft p-5",
        className,
      )}
      role="alert"
    >
      <div className="flex items-start gap-3">
        <CircleAlert
          aria-hidden="true"
          className="mt-0.5 shrink-0 text-danger"
          size={19}
        />
        <div>
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{description}</p>
        </div>
      </div>
      {onRetry ? (
        <Button onClick={onRetry} size="sm" variant="outline">
          Reintentar
        </Button>
      ) : null}
    </div>
  );
}

interface ToastProps {
  title: string;
  description?: string;
  tone?: "success" | "error" | "info";
  onDismiss?: () => void;
  className?: string;
}

const toastTones = {
  success: {
    Icon: CircleCheck,
    styles: "border-success/20 bg-success-soft",
    iconStyles: "text-success",
    role: "status",
    live: "polite",
  },
  error: {
    Icon: CircleAlert,
    styles: "border-danger/20 bg-danger-soft",
    iconStyles: "text-danger",
    role: "alert",
    live: "assertive",
  },
  info: {
    Icon: Info,
    styles: "border-border bg-surface",
    iconStyles: "text-primary",
    role: "status",
    live: "polite",
  },
} as const;

export function Toast({
  title,
  description,
  tone = "info",
  onDismiss,
  className,
}: ToastProps) {
  const { Icon, styles, iconStyles, role, live } = toastTones[tone];

  return (
    <div
      aria-live={live}
      className={cn(
        "flex w-full max-w-sm items-start gap-3 rounded-card border p-4 shadow-card",
        styles,
        className,
      )}
      role={role}
    >
      <Icon aria-hidden="true" className={cn("mt-0.5 shrink-0", iconStyles)} size={19} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        {description ? (
          <p className="mt-1 text-sm leading-5 text-muted">{description}</p>
        ) : null}
      </div>
      {onDismiss ? (
        <Button
          aria-label="Descartar notificación"
          className="-mr-2 -mt-2"
          onClick={onDismiss}
          size="icon"
          variant="ghost"
        >
          <X aria-hidden="true" size={16} />
        </Button>
      ) : null}
    </div>
  );
}

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-control bg-surface-muted motion-reduce:animate-none",
        className,
      )}
    />
  );
}
