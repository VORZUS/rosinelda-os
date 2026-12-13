"use client";

import { useEffect, useState } from "react";
import { expressLabels } from "@/lib/express";

export const expressEndpoint = "/api/v1/express";
const POLL_INTERVAL = 15_000;
export type OrderStatus = {code: string; status: keyof typeof expressLabels; turn: number | null; orderNumber?: number; expiresAt: number};

export function orderStatusText(status: OrderStatus["status"]) {
  return status === "READY" ? "Listo para retirar" : expressLabels[status];
}

class ExpressStatusError extends Error {
  constructor(message: string, readonly missing: boolean) { super(message); }
}

export async function readExpressStatus(code: string, signal: AbortSignal): Promise<OrderStatus> {
  const response = await fetch(expressEndpoint, {cache: "no-store", headers: {"x-express-code": code},
    signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)])});
  const result = await response.json();
  if (!response.ok || result.data?.code !== code || !Object.hasOwn(expressLabels, result.data?.status) ||
    !Number.isFinite(result.data.expiresAt) ||
    (result.data.orderNumber !== undefined && (!Number.isSafeInteger(result.data.orderNumber) || result.data.orderNumber < 1)) ||
    (result.data.turn !== null && (!Number.isSafeInteger(result.data.turn) || result.data.turn < 1))) {
    throw new ExpressStatusError(result.error?.message ?? "No se pudo verificar el estado.", response.status === 404);
  }
  return result.data as OrderStatus;
}

export function useExpressStatus(code?: string, attempt = 0) {
  const [order, setOrder] = useState<OrderStatus>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!code) return;
    const target = code;
    const lifecycle = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    let terminal = false;
    let loaded = false;
    function schedule() {
      clearTimeout(timer);
      if (document.visibilityState === "visible" && !terminal && !lifecycle.signal.aborted) {
        timer = setTimeout(() => void check(), POLL_INTERVAL);
      }
    }
    async function check() {
      if (active || terminal || lifecycle.signal.aborted || document.visibilityState !== "visible") return;
      active = true;
      if (!loaded) setLoading(true);
      try {
        const next = await readExpressStatus(target, lifecycle.signal);
        if (lifecycle.signal.aborted) return;
        loaded = true;
        terminal = next.status === "CANCELLED" || next.status === "EXPIRED" || next.status === "DELIVERED";
        setOrder(next);
        setError("");
      } catch (failure) {
        if (!lifecycle.signal.aborted) {
          if (failure instanceof ExpressStatusError && failure.missing) terminal = true;
          setError(failure instanceof ExpressStatusError ? failure.message : "No se pudo actualizar el estado. Comprueba la conexión.");
        }
      } finally {
        active = false;
        if (!lifecycle.signal.aborted) setLoading(false);
        schedule();
      }
    }
    function visibility() {
      if (document.visibilityState === "visible") void check();
      else clearTimeout(timer);
    }
    document.addEventListener("visibilitychange", visibility);
    void Promise.resolve().then(check);
    return () => {
      lifecycle.abort();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [code, attempt]);

  return {order: order?.code === code ? order : undefined, error, loading};
}
