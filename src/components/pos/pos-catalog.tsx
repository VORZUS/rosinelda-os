"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  Check,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { fetchCsrfToken } from "@/lib/auth/csrf";
import { ProductPhoto } from "@/components/public/product-photo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { Input, Label } from "@/components/ui/form";
import { calculateSale, DEFAULT_TAX_RATE_BPS } from "@/lib/money";
import { parseCashCents } from "@/lib/money/cash";
import { parsePercentToBasisPoints } from "@/lib/money/discount-percent";
import { formatInvoiceNumber } from "@/lib/invoices/format-invoice-number";
import { historicalSaleAmounts, pendingOperationBelongsTo, rejectedSaleIsFrozen } from "@/lib/pos/operation-guard";
import type { CheckoutResult } from "@/server/transactions/engine";
import { ReceiptPrinter } from "./receipt-printer";
import { receiptPickupLabel, type InvoicePaper } from "@/lib/invoices/receipt-paper";
import { ExpressCounter } from "./express-counter";

type PosProduct = {
  id: string;
  sku: string;
  slug: string;
  name: string;
  priceCents: number;
  imageUrl?: string | null;
  categoryId: string;
  categoryName: string;
  commercialStatus: string;
  available: boolean;
};

type InvoiceDetail = {
  invoice: {
    invoiceId: string;
    series: string;
    fiscalYear: number;
    sequenceNumber: number;
    expressOrderNumber?: number | null;
    issuedAt: string;
    status: string;
    customer: { name: string; ref: string | null };
    currencyCode: string;
    amounts: {
      grossCents: number;
      discountCents: number;
      taxableCents: number;
      vatCents: number;
      totalCents: number;
    };
    payment: { method: string; cashChangeCents: number | null };
    lines: Array<{
      lineNo: number;
      sku: string;
      name: string;
      quantity: number;
      unitPriceCents: number;
      totalCents: number;
    }>;
  };
};

type ApiPayload<T> = { data: T } | { error: { code?: string; message: string } };
type PaymentMethod = "CASH" | "CARD" | "TRANSFER";
type CartLine = { product: PosProduct; quantity: number };
type PendingOperation = {
  ownerUserId: string;
  key: string;
  endpoint: string;
  body: unknown;
};

const pendingOperationStorageKey = "rosinelda.pos.pending-operation";
const openSaleStorageKey = "rosinelda.pos.open-sale";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStoredJson(key: string) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function storeJson(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    throw new Error("No se pudo conservar la operación de forma segura; no se enviará el cobro.");
  }
}

function removeStoredJson(key: string) {
  try {
    sessionStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function readPendingOperation(): PendingOperation | null {
  const value = readStoredJson(pendingOperationStorageKey);
  if (
    !isRecord(value) ||
    typeof value.ownerUserId !== "string" ||
    typeof value.key !== "string" ||
    !/^[a-zA-Z0-9-]{12,128}$/.test(value.key) ||
    typeof value.endpoint !== "string" ||
    !(
      value.endpoint === "/api/v1/checkout" ||
      /^\/api\/v1\/checkout\/[0-9a-f-]{36}\/payment-attempts$/i.test(value.endpoint)
    ) ||
    !isRecord(value.body)
  ) {
    return null;
  }
  return {
    ownerUserId: value.ownerUserId,
    key: value.key,
    endpoint: value.endpoint,
    body: value.body,
  };
}

function isCheckoutResult(value: unknown): value is CheckoutResult {
  if (
    !isRecord(value) ||
    typeof value.saleId !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(value.saleId) ||
    !isRecord(value.amounts) ||
    !isRecord(value.payment)
  ) {
    return false;
  }
  const amountValues = [
    value.amounts.grossCents,
    value.amounts.discountCents,
    value.amounts.taxableCents,
    value.amounts.vatCents,
    value.amounts.totalCents,
  ];
  return (
    amountValues.every((amount) => Number.isSafeInteger(amount)) &&
    typeof value.amounts.currencyCode === "string" &&
    (value.payment.status === "APPROVED" || value.payment.status === "REJECTED") &&
    typeof value.payment.paymentId === "string" &&
    Number.isSafeInteger(value.payment.attemptNo) &&
    ["CASH", "CARD", "TRANSFER"].includes(String(value.payment.method)) &&
    (value.payment.declineCode === null || typeof value.payment.declineCode === "string") &&
    (value.payment.cashChangeCents === null || Number.isSafeInteger(value.payment.cashChangeCents)) &&
    (value.invoice === null ||
      (isRecord(value.invoice) &&
        typeof value.invoice.invoiceId === "string" &&
        /^[0-9a-f-]{36}$/i.test(value.invoice.invoiceId) &&
        typeof value.invoice.series === "string" &&
        Number.isSafeInteger(value.invoice.fiscalYear) &&
        Number.isSafeInteger(value.invoice.sequenceNumber) &&
        typeof value.invoice.issuedAt === "string"))
  );
}

function readOpenSale(ownerUserId: string): CheckoutResult | null {
  const value = readStoredJson(openSaleStorageKey);
  return isRecord(value) && value.ownerUserId === ownerUserId && isCheckoutResult(value.result) && value.result.payment.status === "REJECTED" && value.result.invoice === null
    ? value.result
    : null;
}

function formatPrice(cents: number) {
  return new Intl.NumberFormat("es-EC", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}



function apiError(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "object" &&
    payload.error !== null &&
    "message" in payload.error &&
    typeof payload.error.message === "string"
  ) {
    return payload.error.message;
  }
  return fallback;
}

function apiErrorCode(payload: unknown) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "object" &&
    payload.error !== null &&
    "code" in payload.error &&
    typeof payload.error.code === "string"
  ) {
    return payload.error.code;
  }
  return null;
}

export function PosCatalog() {
  const [products, setProducts] = useState<PosProduct[]>([]);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [receiptPaper, setReceiptPaper] = useState<InvoicePaper>("58");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const receiptDialog = useRef<HTMLDialogElement>(null);
  const closeReceipt = useRef<HTMLButtonElement>(null);
  const [expressCode, setExpressCode] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [query, setQuery] = useState("");
  const [discountPercent, setDiscountPercent] = useState("0");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [cashReceived, setCashReceived] = useState("");
  const [cardToken, setCardToken] = useState<"sim_approved" | "sim_rejected">("sim_approved");
  const [transferRef, setTransferRef] = useState("SIM-OK0001");
  const [vatRateBps, setVatRateBps] = useState(DEFAULT_TAX_RATE_BPS);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [pageError, setPageError] = useState("");
  const [readAttempt, setReadAttempt] = useState(0);
  const [saleError, setSaleError] = useState("");
  const [priceChanged, setPriceChanged] = useState(false);
  const [activeSale, setActiveSale] = useState<CheckoutResult | null>(null);
  const [pendingOperation, setPendingOperation] = useState<PendingOperation | null>(null);
  const [pendingStorageBlocked, setPendingStorageBlocked] = useState(false);
  const [openSaleBlocked, setOpenSaleBlocked] = useState(false);
  const [invoiceDetail, setInvoiceDetail] = useState<InvoiceDetail | null>(null);
  const [receiptError, setReceiptError] = useState("");
  const checkoutKey = useRef<{ fingerprint: string; key: string } | null>(null);
  const retryKey = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPosIdentity() {
      try {
        const response = await fetch("/api/v1/auth/session", { cache: "no-store", credentials: "same-origin" });
        const payload = await response.json() as ApiPayload<{ user: { id: string } }>;
        if (!response.ok || !("data" in payload) || typeof payload.data.user?.id !== "string") throw new Error("Inicia sesión para recuperar operaciones de caja.");
        if (!active) return;
        const owner = payload.data.user.id;
        setSessionUserId(owner);
        const pending = readPendingOperation();
        setPendingOperation(pending);
        setPendingStorageBlocked(sessionStorage.getItem(pendingOperationStorageKey) !== null && pending === null);
        setActiveSale(readOpenSale(owner));
        const stored = readStoredJson(openSaleStorageKey);
        if (isRecord(stored) && stored.ownerUserId !== owner) {
          setOpenSaleBlocked(true);
          setSaleError("Existe un pedido rechazado asociado a otra identidad. Cierra sesión y vuelve a entrar con su propietario para reintentar.");
        }
      } catch (error) {
        if (active) setPageError(error instanceof Error ? error.message : "No se pudo verificar la sesión de caja.");
      }
    }
    void loadPosIdentity();
    async function loadProducts() {
      try {
        const response = await fetch("/api/v1/pos/catalog", {
          cache: "no-store",
          credentials: "same-origin",
        });
        const payload = (await response.json()) as ApiPayload<{
          products: PosProduct[];
          vatBps: number;
        }>;
        if (!response.ok || !("data" in payload)) {
          throw new Error(apiError(payload, "No se pudo cargar el catálogo de caja."));
        }
        if (active) {
          setProducts(payload.data.products);
          setVatRateBps(payload.data.vatBps);
        }
      } catch (error) {
        if (active) {
          setPageError(
            error instanceof Error ? error.message : "No se pudo cargar el catálogo de caja.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProducts();
    return () => {
      active = false;
    };
  }, [readAttempt]);

  useEffect(() => {
    if (receiptOpen && receiptDialog.current && !receiptDialog.current.open) {
      receiptDialog.current.showModal();
      closeReceipt.current?.focus();
    }
  }, [receiptOpen]);

  const fixtureSlug = "copa-ficticia-qa-jurado-2026";
  const productCategories = [...new Map(products.filter(p => p.slug !== fixtureSlug).map(p => [p.categoryId, p.categoryName]))];
  const filteredProducts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("es");
    return products.filter((product) =>
      (categoryFilter === "qa" ? product.slug === fixtureSlug : product.slug !== fixtureSlug && (!categoryFilter || product.categoryId === categoryFilter)) &&
      `${product.name} ${product.sku} ${product.categoryName}`
        .toLocaleLowerCase("es")
        .includes(normalized),
    );
  }, [products, query, categoryFilter]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([productId, quantity]) => ({
          product: products.find((candidate) => candidate.id === productId),
          quantity,
        }))
        .filter((line): line is CartLine => line.product !== undefined)
        .sort((left, right) => left.product.name.localeCompare(right.product.name, "es")),
    [cart, products],
  );
  const discountRateBps = parsePercentToBasisPoints(discountPercent);
  const paymentCashCents = parseCashCents(cashReceived);
  const preview = useMemo(() => {
    if (cartLines.length === 0) return { calculation: null, error: "" };
    try {
      if (discountRateBps === null) {
        throw new RangeError("El descuento debe tener hasta dos decimales.");
      }
      return {
        calculation: calculateSale({
          lines: cartLines.map(({ product, quantity }) => ({
            unitPriceCents: product.priceCents,
            quantity,
          })),
          discountRateBps,
          taxRateBps: vatRateBps,
        }),
        error: "",
      };
    } catch (error) {
      return {
        calculation: null,
        error: error instanceof Error ? error.message : "No se pudo calcular el pedido.",
      };
    }
  }, [cartLines, discountRateBps, vatRateBps]);

  function changeQuantity(productId: string, delta: number) {
    if (expressCode || rejectedSaleIsFrozen(activeSale?.payment.status) || pendingOperation) return;
    setCart((current) => {
      const next = { ...current };
      const quantity = (next[productId] ?? 0) + delta;
      if (quantity <= 0) delete next[productId];
      else next[productId] = quantity;
      return next;
    });
    checkoutKey.current = null;
    setSaleError("");
  }

  function currentPayment() {
    if (paymentMethod === "CASH") {
      if (paymentCashCents === null) {
        throw new Error("Ingresa el efectivo recibido con hasta dos decimales.");
      }
      return { method: "CASH" as const, cashReceivedCents: paymentCashCents };
    }
    if (paymentMethod === "CARD") {
      return { method: "CARD" as const, simulationToken: cardToken };
    }
    return { method: "TRANSFER" as const, transferRef };
  }

  async function fetchInvoice(invoiceId: string) {
    try {
      const response = await fetch(`/api/v1/invoices/${encodeURIComponent(invoiceId)}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const payload = (await response.json()) as ApiPayload<InvoiceDetail>;
      if (!response.ok || !("data" in payload)) {
        throw new Error(apiError(payload, "No se pudo cargar la factura."));
      }
      setInvoiceDetail(payload.data);
      setReceiptError("");
    } catch (error) {
      setReceiptError(error instanceof Error ? error.message : "No se pudo cargar la factura.");
    }
  }

  async function sendOperation(operation: PendingOperation) {
    if (!pendingOperationBelongsTo(operation.ownerUserId, sessionUserId)) {
      throw new Error("Esta operación pertenece a otra identidad. Inicia sesión con su propietario para recuperarla.");
    }
    const csrf = await fetchCsrfToken();
    const response = await fetch(operation.endpoint, {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
        "x-csrf-token": csrf,
        "idempotency-key": operation.key,
      },
      body: JSON.stringify(operation.body),
    });
    const payload = (await response.json()) as ApiPayload<CheckoutResult>;
    if (!response.ok || !("data" in payload)) {
      const code = apiErrorCode(payload);
      setPriceChanged(code === "PRICE_CHANGED" || code === "VAT_CHANGED");
      const resultMayBeUncertain = response.ok || response.status >= 500 || code === "OUTCOME_UNKNOWN";
      if (!resultMayBeUncertain) {
        const cleared = removeStoredJson(pendingOperationStorageKey);
        setPendingOperation(cleared ? null : operation);
      }
      throw new Error(apiError(payload, "No se pudo confirmar el resultado del cobro."));
    }

    const result = payload.data;
    setPriceChanged(false);
    setActiveSale(result);
    if (operation.endpoint === "/api/v1/checkout") checkoutKey.current = null;
    else retryKey.current = null;

    const cleared = removeStoredJson(pendingOperationStorageKey);
    setPendingOperation(cleared ? null : operation);
    if (!cleared) {
      setSaleError("El cobro respondió, pero no se pudo limpiar el estado temporal. Recupera el mismo resultado antes de iniciar otra venta.");
    }

    if (result.payment.status === "REJECTED") {
      try {
        storeJson(openSaleStorageKey, { ownerUserId: operation.ownerUserId, result });
      } catch {
        setSaleError("El pago fue rechazado y la venta quedó guardada. Mantén esta pestaña abierta para reintentar el pago.");
      }
    } else {
      removeStoredJson(openSaleStorageKey);
    }

    if (result.payment.status === "APPROVED" && result.invoice) {
      setCart({});
      setExpressCode(null);
      setCashReceived("");
      setReceiptOpen(true);
      await fetchInvoice(result.invoice.invoiceId);
    }
  }

  async function submitPayment(isRetry: boolean) {
    setSaleError("");
    setReceiptError("");
    setSubmitting(true);
    try {
      if (pendingOperation) {
        throw new Error("Recupera primero el resultado del cobro pendiente.");
      }
      if (pendingStorageBlocked || openSaleBlocked) throw new Error("La caja conserva una operación pendiente que requiere a su propietario autenticado.");
      const payment = currentPayment();
      let endpoint = "/api/v1/checkout";
      let body: unknown;
      let key: string;
      if (isRetry && activeSale) {
        endpoint = `/api/v1/checkout/${encodeURIComponent(activeSale.saleId)}/payment-attempts`;
        body = { payment };
        const fingerprint = JSON.stringify({ saleId: activeSale.saleId, payment });
        if (retryKey.current?.fingerprint !== fingerprint) {
          retryKey.current = { fingerprint, key: crypto.randomUUID() };
        }
        key = retryKey.current.key;
      } else {
        if (cartLines.length === 0) throw new Error("Agrega productos al pedido.");
        if (!preview.calculation) throw new Error(preview.error || "El pedido no es válido.");
        body = {
          items: cartLines.map(({ product, quantity }) => ({
            productId: product.id,
            quantity,
            expectedUnitPriceCents: product.priceCents,
          })),
          discountBps: discountRateBps!,
          expectedVatBps: vatRateBps,
          customer: { kind: "FINAL" },
          payment,
          ...(expressCode ? { expressCode } : {}),
        };
        const fingerprint = JSON.stringify(body);
        if (checkoutKey.current?.fingerprint !== fingerprint) {
          checkoutKey.current = { fingerprint, key: crypto.randomUUID() };
        }
        key = checkoutKey.current.key;
      }
      if (!sessionUserId) throw new Error("Verifica la sesión antes de iniciar un cobro.");
      const operation = { ownerUserId: sessionUserId, endpoint, body, key };
      storeJson(pendingOperationStorageKey, operation);
      setPendingOperation(operation);
      await sendOperation(operation);
    } catch (error) {
      setSaleError(error instanceof Error ? error.message : "No se pudo registrar el pago.");
    } finally {
      setSubmitting(false);
    }
  }

  async function recoverPendingOperation() {
    const operation = pendingOperation ?? readPendingOperation();
    if (!operation) {
      setPendingOperation(null);
      return;
    }
    if (!pendingOperationBelongsTo(operation.ownerUserId, sessionUserId)) {
      setSaleError("El cobro pendiente pertenece a otra identidad. Se conserva hasta que vuelva su propietario.");
      return;
    }
    setSaleError("");
    setSubmitting(true);
    try {
      setPendingOperation(operation);
      await sendOperation(operation);
    } catch (error) {
      setSaleError(error instanceof Error ? error.message : "No se pudo recuperar el resultado del cobro.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeCartCount = cartLines.reduce((sum, line) => sum + line.quantity, 0);
  const approvedInvoice = activeSale?.payment.status === "APPROVED" ? activeSale.invoice : null;
  const printableInvoice = invoiceDetail?.invoice.invoiceId === approvedInvoice?.invoiceId ? invoiceDetail?.invoice : undefined;
  const amounts = activeSale?.payment.status === "REJECTED" ? historicalSaleAmounts(activeSale.amounts) : preview.calculation;
  const cashChange = amounts && paymentMethod === "CASH" && paymentCashCents !== null && paymentCashCents >= amounts.totalCents
    ? paymentCashCents - amounts.totalCents : null;

  function reviewOrder() {
    const orderPanel = document.getElementById("pos-order-panel");
    orderPanel?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      block: "start",
    });
    orderPanel?.querySelector("h2")?.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0">
      <ExpressCounter invoiceId={activeSale?.invoice?.invoiceId} blocked={loading || submitting || Boolean(pendingOperation) || pendingStorageBlocked || openSaleBlocked ||
        activeSale?.payment.status === "REJECTED" || Object.keys(cart).length > 0}
        recover={(code, quote) => {
          const current = quote.lines.map(line => products.find(product => product.id === line.productId));
          if (current.some(product => !product?.available)) throw new Error("Un producto dejó de estar disponible.");
          if (current.some((product, index) => product?.priceCents !== quote.lines[index].unitPriceCents) || vatRateBps !== quote.vatBps) {
            setSaleError("El precio o IVA cambió desde el pedido anticipado. Confirma los nuevos importes antes de cobrar.");
          } else setSaleError("");
          setCart(Object.fromEntries(quote.lines.map(line => [line.productId, line.quantity])));
          setExpressCode(code);
          setDiscountPercent("0");
          checkoutKey.current = null;
        }} />
      {expressCode && <div className="flex flex-wrap items-center gap-3 rounded-control border border-border bg-surface p-3 text-sm">
        <span>Pedido Express <strong className="break-all">{expressCode}</strong></span>
        <button type="button" className="min-h-11 underline" disabled={submitting || Boolean(pendingOperation) || activeSale?.payment.status === "REJECTED"}
          onClick={() => { setExpressCode(null); setCart({}); checkoutKey.current = null; }}>Vaciar carrito Express</button>
      </div>}
      {pageError ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger">
          <p role="alert">{pageError}</p>
          <Button disabled={loading || submitting} onClick={() => {
            setLoading(true);
            setPageError("");
            setReadAttempt((attempt) => attempt + 1);
          }} variant="secondary">
            Reintentar lectura
          </Button>
        </div>
      ) : null}
      {pendingOperation ? (
        <div className="rounded-control border border-warning/40 bg-warning/5 p-4">
          <p className="text-sm font-semibold text-foreground">
            Hay un cobro cuyo resultado debe recuperarse antes de iniciar otra venta.
          </p>
          <p className="mt-1 text-sm text-muted">
            {pendingOperationBelongsTo(pendingOperation.ownerUserId, sessionUserId) ? "La recuperación repetirá exactamente la misma operación con su clave de idempotencia." : "Esta operación pertenece a otra identidad; se conserva bloqueada hasta que vuelva su propietario."}
          </p>
          <Button
            className="mt-3"
            disabled={submitting || !pendingOperationBelongsTo(pendingOperation.ownerUserId, sessionUserId)}
            onClick={() => void recoverPendingOperation()}
            variant="secondary"
          >
            {submitting ? "Consultando…" : "Recuperar resultado del cobro"}
          </Button>
        </div>
      ) : null}
      {pendingStorageBlocked ? (
        <p className="rounded-control border border-danger/30 bg-danger/5 p-4 text-sm text-danger" role="alert">
          Hay una operación previa sin una identidad verificable. Se conserva bloqueada; no inicies otro cobro ni borres el estado de esta pestaña.
        </p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(19rem,0.62fr)]">
        <Card className="overflow-hidden border-t-4 border-t-primary">
          <CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between lg:px-5 lg:py-3">
            <div>
              <CardTitle>Productos habilitados para venta</CardTitle>
              <p className="mt-1 text-sm text-muted">
                Precios y disponibilidad verificados nuevamente por el servidor al cobrar.
              </p>
            </div>
            <div className="w-full sm:max-w-xs">
              <label className="mb-2 block text-xs font-semibold text-muted" htmlFor="pos-category">Categoría</label>
              <select id="pos-category" className="mb-2 min-h-11 w-full rounded-control border border-border bg-surface px-3 text-sm" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
                <option value="">Todo el catálogo</option>
                {productCategories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                {products.some(p => p.slug === fixtureSlug) && <option value="qa">Producto interno de prueba</option>}
              </select>
              <Label className="sr-only" htmlFor="pos-product-search">Buscar productos</Label>
              <div className="relative">
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" size={17} />
                <Input
                  autoComplete="off"
                  className="pl-10"
                  id="pos-product-search"
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Buscar por nombre o categoría"
                  type="search"
                  value={query}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="lg:px-5 lg:pb-4">
            {loading ? (
              <div aria-live="polite" className="grid min-h-[70vh] content-start gap-3 pt-2 xl:min-h-64" role="status">
                <p className="text-sm text-muted">Cargando catálogo de caja…</p>
                <div aria-hidden="true" className="h-44 rounded-card border border-border bg-surface-muted/30" />
              </div>
            ) : pageError ? null : filteredProducts.length === 0 ? (
              <EmptyState
                className="min-h-64 rounded-control border border-dashed border-border bg-surface-muted/50"
                description={products.length === 0
                  ? "No hay productos con precio, receta y stock configurados para vender."
                  : "Prueba con otro término de búsqueda."}
                icon={<ShoppingBag aria-hidden="true" size={22} />}
                title={products.length === 0 ? "Sin productos vendibles" : "Sin coincidencias"}
              />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 min-[1320px]:grid-cols-3">
                {filteredProducts.map((product) => (
                  <li key={product.id}>
                    <article className="flex h-full flex-col rounded-card border border-border bg-surface p-4 transition-colors hover:bg-surface-muted/50 lg:p-3.5">
                      {product.imageUrl ? (
                        <ProductPhoto alt="" imageUrl={product.imageUrl} className="mb-2 aspect-[4/3] max-h-24" sizes="112px" />
                      ) : null}
                      <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-accent">{product.categoryName}</p>
                      <h3 className="mt-1.5 text-base font-bold text-primary">{product.name}</h3>
                      <p className="mt-1 text-xs text-muted">{product.sku}</p>
                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2.5">
                        <p className="text-lg font-extrabold tabular-nums text-primary">{formatPrice(product.priceCents)}</p>
                        {product.commercialStatus === "DEMONSTRATION" ? (
                          <span className="rounded-full bg-warning/10 px-2.5 py-1 text-xs font-medium text-warning">Demostración</span>
                        ) : null}
                      </div>
                      <p className={`mt-2 text-xs font-medium ${product.available ? "text-success" : "text-danger"}`}>
                        {product.available ? "Disponible según receta y stock" : "Sin existencias suficientes"}
                      </p>
                      <Button
                        className="mt-3 w-full" size="sm"
                        disabled={!product.available || submitting || pendingOperation !== null || expressCode !== null || activeSale?.payment.status === "REJECTED"}
                        onClick={() => changeQuantity(product.id, 1)}
                        variant="secondary"
                      >
                        <Plus aria-hidden="true" size={16} />
                        Añadir al pedido
                      </Button>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="scroll-mt-24 overflow-hidden border-t-4 border-t-accent lg:sticky lg:top-[4.75rem] lg:flex lg:max-h-[calc(100dvh-5.5rem)] lg:flex-col lg:self-start" id="pos-order-panel">
          <CardHeader className="shrink-0 bg-caution-soft/60 lg:p-4">
            <CardTitle className="text-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus" id="pos-order-title" tabIndex={-1}>Pedido <span className="text-muted">({activeCartCount})</span></CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 pt-3 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:px-4 lg:pb-3">
            {cartLines.length === 0 ? (
              <EmptyState
                className="min-h-36 rounded-control border border-dashed border-border bg-surface-muted/50"
                description="Añade productos para comenzar una venta."
                icon={<ShoppingBag aria-hidden="true" size={20} />}
                title="Pedido vacío"
              />
            ) : (
              <ul className="space-y-2">
                {cartLines.map(({ product, quantity }) => (
                  <li className="flex items-center gap-2 border-b border-border pb-2" key={product.id}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">{product.name}</p>
                      <p className="text-xs text-muted">{formatPrice(product.priceCents)} c/u</p>
                    </div>
                    <div aria-label={`Cantidad de ${product.name}`} className="flex items-center gap-1">
                      <Button aria-label={`Quitar una unidad de ${product.name}`} disabled={expressCode !== null || pendingOperation !== null || activeSale?.payment.status === "REJECTED"} onClick={() => changeQuantity(product.id, -1)} className="size-11 shrink-0 lg:size-9" size="icon" variant="ghost">
                        <Minus aria-hidden="true" size={15} />
                      </Button>
                      <span className="min-w-7 text-center text-sm tabular-nums">{quantity}</span>
                      <Button aria-label={`Añadir una unidad de ${product.name}`} disabled={expressCode !== null || pendingOperation !== null || activeSale?.payment.status === "REJECTED"} onClick={() => changeQuantity(product.id, 1)} className="size-11 shrink-0 lg:size-9" size="icon" variant="ghost">
                        <Plus aria-hidden="true" size={15} />
                      </Button>
                      <Button aria-label={`Quitar ${product.name} del pedido`} disabled={expressCode !== null || pendingOperation !== null || activeSale?.payment.status === "REJECTED"} onClick={() => setCart((current) => {
                        const next = { ...current };
                        delete next[product.id];
                        return next;
                      })} className="size-11 shrink-0 lg:size-9" size="icon" variant="ghost">
                        <Trash2 aria-hidden="true" size={15} />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-2">
              <div>
                <Label htmlFor="pos-discount">Descuento (%)</Label>
                <Input
                  disabled={activeSale?.payment.status === "REJECTED" || pendingOperation !== null}
                  className="lg:min-h-9"
                  id="pos-discount"
                  inputMode="decimal"
                  max="100"
                  min="0"
                  onChange={(event) => {
                    if (activeSale?.payment.status !== "REJECTED") setDiscountPercent(event.target.value);
                    checkoutKey.current = null;
                  }}
                  step="0.01"
                  type="number"
                  value={discountPercent}
                />
              </div>
              <div>
                <Label htmlFor="pos-payment-method">Medio de pago</Label>
                <select
                  className="mt-1 min-h-11 w-full rounded-control border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-focus lg:min-h-9"
                  id="pos-payment-method"
                  onChange={(event) => {
                    setPaymentMethod(event.target.value as PaymentMethod);
                    checkoutKey.current = null;
                    retryKey.current = null;
                  }}
                  value={paymentMethod}
                >
                  <option value="CASH">Efectivo</option>
                  <option value="CARD">Tarjeta simulada</option>
                  <option value="TRANSFER">Transferencia simulada</option>
                </select>
              </div>
              {paymentMethod === "CASH" ? (
                <div>
                  <Label htmlFor="pos-cash-received">Efectivo recibido (USD)</Label>
                  <Input
                    autoComplete="off"
                    className="lg:min-h-9"
                    id="pos-cash-received"
                    aria-describedby={cashReceived.trim() !== "" && paymentCashCents === null ? "pos-cash-format-error" : undefined}
                    aria-invalid={cashReceived.trim() !== "" && paymentCashCents === null}
                    inputMode="decimal"
                    onChange={(event) => {
                      setCashReceived(event.target.value);
                      checkoutKey.current = null;
                      retryKey.current = null;
                    }}
                    placeholder="0,00"
                    value={cashReceived}
                  />
                  {cashReceived.trim() !== "" && paymentCashCents === null ? (
                    <p className="mt-1 text-sm text-danger" id="pos-cash-format-error" role="status">
                      Ingresa el efectivo con hasta dos decimales, por ejemplo 5,75.
                    </p>
                  ) : null}
                </div>
              ) : null}
              {paymentMethod === "CARD" ? (
                <div>
                  <Label htmlFor="pos-card-simulation">Resultado de simulación</Label>
                  <select
                    className="mt-1 min-h-11 w-full rounded-control border border-border bg-background px-3 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-focus lg:min-h-9"
                    id="pos-card-simulation"
                    onChange={(event) => {
                      setCardToken(event.target.value as "sim_approved" | "sim_rejected");
                      checkoutKey.current = null;
                      retryKey.current = null;
                    }}
                    value={cardToken}
                  >
                    <option value="sim_approved">Aprobada (simulada)</option>
                    <option value="sim_rejected">Rechazada (simulada)</option>
                  </select>
                </div>
              ) : null}
              {paymentMethod === "TRANSFER" ? (
                <div>
                  <Label htmlFor="pos-transfer-ref">Referencia ficticia</Label>
                  <Input
                    autoComplete="off"
                    className="lg:min-h-9"
                    id="pos-transfer-ref"
                    maxLength={48}
                    onChange={(event) => {
                      setTransferRef(event.target.value);
                      checkoutKey.current = null;
                      retryKey.current = null;
                    }}
                    value={transferRef}
                  />
                  <p className="mt-1 text-xs text-muted">Usa una referencia SIM- ficticia; nunca ingreses datos bancarios reales.</p>
                </div>
              ) : null}
            </div>

            {preview.error ? (
              <p className="text-sm text-danger" role="alert">{preview.error}</p>
            ) : null}
            {amounts && (
              <details id="pos-amount-details" className="rounded-control border border-border px-3 text-sm">
                <summary className="cursor-pointer py-2 font-semibold text-primary">Ver desglose</summary>
                <dl className="space-y-1.5 border-t border-border py-2 tabular-nums">
                  <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{formatPrice(amounts.subtotalCents)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Descuento</dt><dd>−{formatPrice(amounts.discountCents)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>Base imponible</dt><dd>{formatPrice(amounts.taxableBaseCents)}</dd></div>
                  <div className="flex justify-between gap-3"><dt>IVA ({(vatRateBps / 100).toFixed(2)}%)</dt><dd>{formatPrice(amounts.taxCents)}</dd></div>
                </dl>
              </details>
            )}

            {saleError ? (
              <>
                <p aria-live="assertive" className="rounded-control border border-danger/30 bg-danger/5 p-3 text-sm text-danger" role="alert">
                  {saleError}
                </p>
              {priceChanged ? (
                  <Button
                    className="w-full"
                    onClick={() => window.location.reload()}
                    variant="secondary"
                  >
                    Actualizar precios e IVA y reconfirmar
                  </Button>
                ) : null}
              </>
            ) : null}
            {activeSale?.payment.status === "REJECTED" ? (
              <div className="rounded-control border border-warning/40 bg-warning/5 p-3">
                <p className="text-sm font-semibold text-foreground">Pago rechazado; pedido conservado</p>
                <p className="mt-1 text-xs text-muted">Intento {activeSale.payment.attemptNo} · {activeSale.payment.declineCode}</p>
                <p className="mt-1 text-xs text-muted">El pedido y sus importes históricos están congelados. Para cambiarlo, finaliza esta venta con otro pago y luego inicia una venta nueva.</p>
              </div>
            ) : null}
          </CardContent>
          <div className="shrink-0 space-y-2 border-t border-border bg-surface p-3 lg:px-4">
            {amounts && (
              <div data-testid="pos-payment-total" className="flex items-center justify-between gap-3 rounded-control bg-primary px-3 py-2 text-base font-bold text-primary-foreground">
                <span>Total</span><span className="tabular-nums">{formatPrice(amounts.totalCents)}</span>
              </div>
            )}
            {cashChange !== null && <p className="flex justify-between text-sm"><span>Vuelto</span><strong>{formatPrice(cashChange)}</strong></p>}
            {amounts && paymentMethod === "CASH" && paymentCashCents === null && (
              <p className="text-xs text-muted">Ingresa el efectivo recibido para cobrar.</p>
            )}
            {approvedInvoice && cartLines.length === 0 && (
              <Button variant="secondary" className="w-full" onClick={() => setReceiptOpen(true)}>Ver último comprobante</Button>
            )}
            <Button
              className="w-full"
              disabled={
                submitting ||
                pendingOperation !== null || pendingStorageBlocked || openSaleBlocked ||
                cartLines.length === 0 ||
                !preview.calculation ||
                activeSale?.payment.status === "REJECTED" ||
                (paymentMethod === "CASH" && paymentCashCents === null)
              }
              onClick={() => void submitPayment(false)}
            >
              {submitting ? "Procesando…" : "Cobrar pedido"}
            </Button>
            {activeSale?.payment.status === "REJECTED" ? (
              <Button
                className="w-full"
                disabled={submitting || pendingOperation !== null}
                onClick={() => void submitPayment(true)}
                variant="secondary"
              >
                {submitting ? "Procesando…" : "Reintentar pago en esta venta"}
              </Button>
            ) : null}
          </div>
        </Card>
      </div>

      {approvedInvoice && receiptOpen && (
        <dialog ref={receiptDialog} onClose={() => setReceiptOpen(false)} aria-labelledby="pos-receipt-title"
          className="pos-receipt-dialog fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%_-_2rem))] overflow-y-auto rounded-card border border-border bg-surface text-foreground shadow-card">
          <div className="space-y-4 p-5 sm:p-6">
            <header className="flex items-center gap-3">
              <span className="receipt-approved-icon grid size-11 shrink-0 place-items-center rounded-full bg-success text-white" aria-hidden="true"><Check size={25}/></span>
              <div>
                <h2 id="pos-receipt-title" className="text-xl font-extrabold text-success">Pago aprobado</h2>
                {printableInvoice && <p className="font-bold text-primary">{receiptPickupLabel(printableInvoice)}</p>}
                <p className="text-sm text-muted">{formatInvoiceNumber(approvedInvoice.series, approvedInvoice.fiscalYear, approvedInvoice.sequenceNumber)}</p>
              </div>
            </header>
            <dl className="space-y-1.5 rounded-control bg-surface-muted p-3">
              <div className="flex justify-between gap-3 font-bold"><dt>Importe cobrado</dt><dd>{formatPrice(activeSale!.amounts.totalCents)}</dd></div>
              {activeSale?.payment.cashChangeCents != null && (
                <div className="flex justify-between gap-3 text-sm"><dt>Vuelto</dt><dd>{formatPrice(activeSale.payment.cashChangeCents)}</dd></div>
              )}
            </dl>
            {printableInvoice ? <ReceiptPrinter invoice={printableInvoice} paper={receiptPaper} onPaper={setReceiptPaper}/>
              : receiptError ? <Button variant="secondary" onClick={() => {setReceiptError(""); void fetchInvoice(approvedInvoice.invoiceId);}}>Reintentar cargar comprobante</Button>
                : <p role="status" className="text-sm text-muted">Cargando comprobante…</p>}
            <Button ref={closeReceipt} variant="outline" className="w-full" onClick={() => receiptDialog.current?.close()}>Nueva venta</Button>
          </div>
        </dialog>
      )}

      {activeSale?.invoice ? (
        <Card>
          <CardHeader className="flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Comprobante emitido</CardTitle>
              <p className="mt-1 text-sm text-muted">
                {formatInvoiceNumber(activeSale.invoice.series, activeSale.invoice.fiscalYear, activeSale.invoice.sequenceNumber)}
              </p>
            </div>
          </CardHeader>
          <CardContent>
            {receiptError ? <p className="text-sm text-danger" role="alert">{receiptError}</p> : null}
            {invoiceDetail ? (
              <div className="space-y-4">
                <p className="text-sm text-muted">
                  {invoiceDetail.invoice.customer.name} · {new Date(invoiceDetail.invoice.issuedAt).toLocaleString("es-EC", { timeZone: "America/Guayaquil" })}
                </p>
                <ul className="divide-y divide-border border-y border-border">
                  {invoiceDetail.invoice.lines.map((line) => (
                    <li className="flex justify-between gap-4 py-2 text-sm" key={line.lineNo}>
                      <span>{line.quantity} × {line.name}</span>
                      <span className="tabular-nums">{formatPrice(line.totalCents)}</span>
                    </li>
                  ))}
                </ul>
                <dl className="ml-auto max-w-xs space-y-1 text-sm">
                  <div className="flex justify-between gap-4"><dt className="text-muted">Subtotal</dt><dd>{formatPrice(invoiceDetail.invoice.amounts.grossCents)}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">Descuento</dt><dd>−{formatPrice(invoiceDetail.invoice.amounts.discountCents)}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">IVA</dt><dd>{formatPrice(invoiceDetail.invoice.amounts.vatCents)}</dd></div>
                  <div className="flex justify-between gap-4 border-t border-border pt-2 font-bold"><dt>Total</dt><dd>{formatPrice(invoiceDetail.invoice.amounts.totalCents)}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-muted">Pago</dt><dd>{invoiceDetail.invoice.payment.method}</dd></div>
                  {invoiceDetail.invoice.payment.cashChangeCents !== null ? (
                    <div className="flex justify-between gap-4"><dt className="text-muted">Vuelto</dt><dd>{formatPrice(invoiceDetail.invoice.payment.cashChangeCents)}</dd></div>
                  ) : null}
                </dl>
              </div>
            ) : (
              <p aria-live="polite" className="text-sm text-muted" role="status">Cargando detalle del comprobante…</p>
            )}
          </CardContent>
        </Card>
      ) : null}
      <p className="text-xs leading-5 text-muted">
        La caja opera con precios persistidos y métodos simulados. No ingreses información bancaria ni datos personales reales.
      </p>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-primary bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-card lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div aria-live="polite" className="min-w-0">
            <p className="truncate text-xs font-semibold text-muted">
              Pedido · {activeCartCount} {activeCartCount === 1 ? "producto" : "productos"}
            </p>
            <p className="text-lg font-extrabold tabular-nums text-primary">
              {activeSale?.payment.status === "REJECTED" ? formatPrice(activeSale.amounts.totalCents) : preview.error ? "—" : formatPrice(preview.calculation?.totalCents ?? 0)}
            </p>
          </div>
          <Button className="shrink-0" onClick={reviewOrder}>
            <ArrowDown aria-hidden="true" size={16} />
            Revisar pedido
          </Button>
        </div>
      </div>
    </div>
  );
}
