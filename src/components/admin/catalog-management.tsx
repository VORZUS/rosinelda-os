"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/form";
import { parseCashCents } from "@/lib/money/cash";
import manifest from "@/lib/media/contest-release.json";
import { ProductPhoto } from "@/components/public/product-photo";
import { contestProductMedia } from "@/lib/media/contest-release";
import { fetchCsrfToken } from "@/lib/auth/csrf";

type Category = {
  id: string;
  slug: string;
  name: string;
  sortOrder: number;
  status: string;
  sourceKind: string;
  sourceIds: string[];
};

type RecipeComponent = {
  inventoryItemId: string;
  sku: string;
  name: string;
  unit: string;
  quantity: number;
};

type Product = {
  id: string;
  categoryId: string;
  sku: string;
  slug: string;
  name: string;
  description: string | null;
  priceCents: number | null;
  sellable: boolean;
  catalogState: string;
  sourceKind: string;
  commercialStatus: string;
  sourceIds: string[];
  recipe: RecipeComponent[];
  recipeComponentCount: number;
};

type InventoryItem = {
  id: string;
  sku: string;
  name: string;
  unit: string;
  active: boolean;
};

type ApiResult = {
  data?: {
    categories?: Category[];
    products?: Product[];
    items?: InventoryItem[];
    category?: Category;
    product?: Product;
    recipe?: { componentCount: number };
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

const officialImages = Object.entries(manifest).filter(([, entry]) => "photo-640" in entry.assets);
const usd = new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" });

function readPrice(value: string) {
  if (!value.trim()) return null;
  const cents = parseCashCents(value);
  if (cents === null || cents > 100000000) throw new Error("Ingresa un precio entre 0 y 1.000.000 USD, con hasta dos decimales.");
  return cents;
}

function sourceLabel(sourceKind: string) {
  switch (sourceKind) {
    case "DOCUMENTED":
      return "Documentado";
    case "HISTORICAL":
      return "Histórico";
    case "SYNTHETIC":
      return "Demostración";
    default:
      return "Manual";
  }
}

export function CatalogManagement() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [newImage, setNewImage] = useState("");
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [catalogVersion, setCatalogVersion] = useState(0);

  const loadCatalog = useCallback(async () => {
    try {
      const [categoryResult, productResult, inventoryResult] = await Promise.all([
        requestJson("/api/v1/admin/catalog/categories", "GET", undefined, () => router.replace("/auth/login")),
        requestJson("/api/v1/admin/catalog/products", "GET", undefined, () => router.replace("/auth/login")),
        requestJson("/api/v1/admin/inventory/items", "GET", undefined, () => router.replace("/auth/login")),
      ]);
      if (
        !categoryResult.data?.categories ||
        !productResult.data?.products ||
        !inventoryResult.data?.items
      ) {
        throw new Error("La respuesta no contiene el catálogo completo.");
      }
      setCategories(categoryResult.data.categories);
      setProducts(productResult.data.products);
      setInventory(inventoryResult.data.items);
      setCatalogVersion((version) => version + 1);
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "No se pudo cargar el catálogo.",
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void Promise.resolve().then(loadCatalog);
  }, [loadCatalog]);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    endpoint: string,
    method: string,
    buildBody: (data: FormData) => unknown,
    successMessage: string,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson(endpoint, method, buildBody(new FormData(form)), () => router.replace("/auth/login"));
      setNotice(successMessage);
      form.reset();
      setNewImage("");
      await loadCatalog();
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "No se pudo guardar.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function patchCategory(category: Category, changes: Record<string, unknown>) {
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson(
        `/api/v1/admin/catalog/categories/${encodeURIComponent(category.id)}`,
        "PATCH",
        changes,
        () => router.replace("/auth/login"),
      );
      setNotice(`Categoría ${category.name}: cambios guardados.`);
      await loadCatalog();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo actualizar.");
    } finally {
      setSaving(false);
    }
  }

  async function patchProduct(product: Product, changes: Record<string, unknown>) {
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson(
        `/api/v1/admin/catalog/products/${encodeURIComponent(product.id)}`,
        "PATCH",
        changes,
        () => router.replace("/auth/login"),
      );
      setNotice(`Producto ${product.name}: cambios guardados.`);
      await loadCatalog();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo actualizar.");
    } finally {
      setSaving(false);
    }
  }

  async function patchRecipe(product: Product, components: RecipeComponent[]) {
    setSaving(true);
    setPageError("");
    setNotice("");
    try {
      await requestJson(
        `/api/v1/admin/catalog/products/${encodeURIComponent(product.id)}/recipe`,
        "PUT",
        {
          components: components.map(({ inventoryItemId, quantity }) => ({
            inventoryItemId,
            quantity,
          })),
        },
        () => router.replace("/auth/login"),
      );
      setNotice(`Receta de ${product.name}: cambios guardados.`);
      await loadCatalog();
    } catch (error) {
      setPageError(error instanceof Error ? error.message : "No se pudo guardar la receta.");
    } finally {
      setSaving(false);
    }
  }

  const visibleProducts = products.filter(product =>
    (!categoryFilter || product.categoryId === categoryFilter) &&
    (product.name + " " + product.sku).toLocaleLowerCase("es").includes(search.trim().toLocaleLowerCase("es")));

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">Gestión de catálogo</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Productos y categorías
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Los datos documentados, históricos y de demostración se mantienen
            identificados. Los precios pendientes no habilitan ventas.
          </p>
        </div>
        <Button onClick={() => { setLoading(true); setPageError(""); void loadCatalog(); }} variant="outline">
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

      <div className="grid gap-5 xl:grid-cols-2">
        <Card><details>
          <summary className="cursor-pointer p-4 font-semibold text-primary focus-visible:outline-2">Nueva categoría</summary>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(event) =>
                void submit(
                  event,
                  "/api/v1/admin/catalog/categories",
                  "POST",
                  (data) => ({
                    slug: data.get("slug"),
                    name: data.get("name"),
                    sortOrder: Number(data.get("sortOrder")),
                  }),
                  "Categoría agregada como propuesta.",
                )
              }
            >
              <div>
                <Label className="mb-1.5 block" htmlFor="category-name">Nombre</Label>
                <Input autoComplete="off" id="category-name" maxLength={160} name="name" required />
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="category-slug">Identificador URL</Label>
                <Input autoComplete="off" id="category-slug" maxLength={120} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="category-order">Orden</Label>
                <Input defaultValue={20} id="category-order" max={10000} min={1} name="sortOrder" required type="number" />
              </div>
              <div className="flex items-end">
                <Button className="w-full" disabled={saving} type="submit">
                  <Plus aria-hidden="true" size={16} />
                  Crear propuesta
                </Button>
              </div>
            </form>
          </CardContent>
        </details></Card>

        <Card><details>
          <summary className="cursor-pointer p-4 font-semibold text-primary focus-visible:outline-2">Nuevo producto</summary>
          <CardContent>
            <form
              className="grid gap-4 sm:grid-cols-2"
              onSubmit={(event) =>
                void submit(
                  event,
                  "/api/v1/admin/catalog/products",
                  "POST",
                  (data) => ({
                    sku: data.get("sku"),
                    slug: data.get("slug"),
                    name: data.get("name"),
                    categoryId: data.get("categoryId"),
                    imageAssetId: String(data.get("customImageAssetId") ?? "").trim() || String(data.get("imageAssetId") ?? "") || null,
                    priceCents: readPrice(String(data.get("priceUsd") ?? "")),
                  }),
                  "Producto creado como borrador.",
                )
              }
            >
              <div>
                <Label className="mb-1.5 block" htmlFor="product-name">Nombre</Label>
                <Input id="product-name" maxLength={160} name="name" required />
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="product-sku">Código interno</Label>
                <Input autoComplete="off" id="product-sku" maxLength={80} name="sku" pattern="[A-Z0-9][A-Z0-9._-]*" required />
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="product-slug">Identificador URL</Label>
                <Input id="product-slug" maxLength={120} name="slug" pattern="[a-z0-9]+(-[a-z0-9]+)*" required />
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="product-category">Categoría</Label>
                <Select defaultValue="" id="product-category" name="categoryId" required>
                  <option disabled value="">Selecciona una categoría</option>
                  {categories.filter((category) => category.status !== "INACTIVE").map((category) => (
                    <option key={category.id} value={category.id}>{category.name} · {category.status}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="product-price">Precio (USD)</Label>
                <Input id="product-price" inputMode="decimal" name="priceUsd" placeholder="3,50" />
              </div>
              <div>
                <Label className="mb-1.5 block" htmlFor="product-image">Imagen del catálogo (opcional)</Label>
                <Select id="product-image" name="imageAssetId" onChange={event => setNewImage(event.target.value)}>
                  <option value="">Sin imagen</option>
                  {officialImages.map(([id]) => <option key={id} value={"vibe-" + id}>{products.find(product => product.id === id)?.name ?? id}</option>)}
                </Select>
                {newImage && <ProductPhoto alt="Vista de la imagen seleccionada" imageUrl={null}
                  responsiveSource={contestProductMedia(newImage.slice(5), "photo-640")} responsiveWidths={[640]}
                  fit="contain" className="mt-2 aspect-video w-32" />}
                <details><summary className="mt-2 cursor-pointer text-xs text-muted">Otro medio aprobado</summary>
                  <Input aria-label="Identificador de otro medio aprobado" maxLength={128} name="customImageAssetId" autoComplete="off" />
                </details>
              </div>
              <div className="flex items-end">
                <Button className="w-full" disabled={saving || categories.length === 0} type="submit">
                  <Plus aria-hidden="true" size={16} />
                  Crear borrador
                </Button>
              </div>
            </form>
          </CardContent>
        </details></Card>
      </div>

      <section aria-labelledby="products-heading" className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold text-foreground" id="products-heading">Productos</h2>
          <p className="mt-1 text-sm text-muted">
            {products.length} registros. Una venta solo se habilita con precio,
            categoría activa, receta y stock suficiente.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label htmlFor="admin-product-search">Buscar por nombre o código</Label><Input id="admin-product-search" type="search" value={search} onChange={event => setSearch(event.target.value)} /></div>
          <div><Label htmlFor="admin-product-category">Categoría</Label><Select id="admin-product-category" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
            <option value="">Todas</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Select></div>
        </div>
        {loading ? (
          <p aria-live="polite" className="py-8 text-sm text-muted" role="status">Cargando productos…</p>
        ) : visibleProducts.length === 0 ? (
          <Card><CardContent className="py-10 text-sm text-muted">Ningún producto coincide con la búsqueda.</CardContent></Card>
        ) : (
          <div className="grid gap-4">
            {visibleProducts.map((product) => (
              <ProductEditor
                categories={categories}
                inventory={inventory}
                key={`${product.id}-${catalogVersion}`}
                onPatch={(changes) => patchProduct(product, changes)}
                onSaveRecipe={(components) => patchRecipe(product, components)}
                product={product}
                saving={saving}
              />
            ))}
          </div>
        )}
      </section>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Categorías</CardTitle>
            <p className="mt-1 text-sm text-muted">{categories.length} registros persistidos</p>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p aria-live="polite" className="py-8 text-sm text-muted" role="status">Cargando categorías…</p>
          ) : categories.length === 0 ? (
            <p className="py-8 text-sm text-muted">No hay categorías registradas.</p>
          ) : (
            <ul className="divide-y divide-border">
              {categories.map((category) => (
                <li className="py-4" key={category.id}>
                  <CategoryEditor
                    category={category}
                    onPatch={(changes) => patchCategory(category, changes)}
                    saving={saving}
                  />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

    </div>
  );
}

function ProductEditor({
  product,
  categories,
  inventory,
  saving,
  onPatch,
  onSaveRecipe,
}: {
  product: Product;
  categories: Category[];
  inventory: InventoryItem[];
  saving: boolean;
  onPatch: (changes: Record<string, unknown>) => void;
  onSaveRecipe: (components: RecipeComponent[]) => void;
}) {
  const [price, setPrice] = useState(
    product.priceCents === null ? "" : (product.priceCents / 100).toFixed(2),
  );
  const [description, setDescription] = useState(product.description ?? "");
  const [recipe, setRecipe] = useState(product.recipe);
  const [newInventoryItem, setNewInventoryItem] = useState("");
  const [newQuantity, setNewQuantity] = useState("1");
  const [name, setName] = useState(product.name);
  const [sku, setSku] = useState(product.sku);
  const [slug, setSlug] = useState(product.slug);
  const [categoryId, setCategoryId] = useState(product.categoryId);
  const [formError, setFormError] = useState("");
  const category = categories.find((item) => item.id === product.categoryId);

  function saveProductIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onPatch({ name, sku, slug, categoryId });
  }

  function saveCommercialData(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let parsedPrice: number | null;
    try { parsedPrice = readPrice(price); }
    catch (error) { setFormError((error as Error).message); return; }
    setFormError("");
    onPatch({
      priceCents: parsedPrice,
      description,
    });
  }

  function addRecipeComponent() {
    const selected = inventory.find((item) => item.id === newInventoryItem);
    const quantity = Number(newQuantity);
    if (!selected || !Number.isSafeInteger(quantity) || quantity <= 0) return;
    setRecipe((current) => [
      ...current.filter((component) => component.inventoryItemId !== selected.id),
      {
        inventoryItemId: selected.id,
        sku: selected.sku,
        name: selected.name,
        unit: selected.unit,
        quantity,
      },
    ]);
    setNewInventoryItem("");
    setNewQuantity("1");
  }

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <CardTitle>{product.name}</CardTitle>
          {product.priceCents !== null && <p className="mt-1 text-sm font-bold text-primary">{usd.format(product.priceCents / 100)}</p>}
          <p className="mt-1 text-xs leading-5 text-muted">
            {product.sku} · {product.slug} · {sourceLabel(product.sourceKind)}
            {product.sourceIds.length ? ` · Fuentes ${product.sourceIds.join(", ")}` : ""}
          </p>
          <p className="mt-1 text-xs text-muted">
            Categoría: {category?.name ?? "No disponible"} · {category?.status ?? "—"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">{product.catalogState}</span>
          <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">
            {product.sellable ? "Venta habilitada" : "No vendible"}
          </span>
        </div>
      </CardHeader>
      <details>
      <summary className="cursor-pointer px-5 pb-4 text-sm font-semibold text-primary focus-visible:outline-2">Editar producto y receta</summary>
      <CardContent className="space-y-5">
        <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" onSubmit={saveProductIdentity}>
          <div>
            <Label className="mb-1.5 block" htmlFor={`name-${product.id}`}>Nombre</Label>
            <Input id={`name-${product.id}`} maxLength={160} onChange={(event) => setName(event.target.value)} required value={name} />
          </div>
          <div>
            <Label className="mb-1.5 block" htmlFor={`sku-${product.id}`}>Código interno</Label>
            <Input id={`sku-${product.id}`} maxLength={80} onChange={(event) => setSku(event.target.value)} pattern="[A-Z0-9][A-Z0-9._-]*" required value={sku} />
          </div>
          <div>
            <Label className="mb-1.5 block" htmlFor={`slug-${product.id}`}>Identificador URL</Label>
            <Input id={`slug-${product.id}`} maxLength={120} onChange={(event) => setSlug(event.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" required value={slug} />
          </div>
          <div>
            <Label className="mb-1.5 block" htmlFor={`category-${product.id}`}>Categoría</Label>
            <Select id={`category-${product.id}`} onChange={(event) => setCategoryId(event.target.value)} value={categoryId}>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.status}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-end">
            <Button className="w-full" disabled={saving} size="sm" type="submit" variant="outline">
              <Save aria-hidden="true" size={15} />
              Guardar ficha
            </Button>
          </div>
        </form>

        <form className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(12rem,1fr)_auto]" onSubmit={saveCommercialData}>
          <div>
            <Label className="mb-1.5 block" htmlFor={`price-${product.id}`}>Precio (USD)</Label>
            <Input
              id={`price-${product.id}`}
              inputMode="decimal"
              onChange={(event) => setPrice(event.target.value)}
              value={price}
            />
          </div>
          <div>
            <Label className="mb-1.5 block" htmlFor={`description-${product.id}`}>Descripción vigente</Label>
            <Textarea
              id={`description-${product.id}`}
              maxLength={4000}
              onChange={(event) => setDescription(event.target.value)}
              value={description}
            />
          </div>
          <div className="flex items-end">
            <Button disabled={saving} size="sm" type="submit" variant="secondary">
              <Save aria-hidden="true" size={15} />
              Guardar datos
            </Button>
          </div>
        </form>
        {formError ? <p aria-live="assertive" className="text-sm text-danger" role="alert">{formError}</p> : null}

        <div className="grid gap-3 sm:grid-cols-[minmax(12rem,1fr)_auto_auto] sm:items-end">
          <div>
            <Label className="mb-1.5 block" htmlFor={`state-${product.id}`}>Estado de catálogo</Label>
            <Select
              disabled={saving}
              id={`state-${product.id}`}
              onChange={(event) => onPatch({ catalogState: event.target.value })}
              value={product.catalogState}
            >
              <option value="DRAFT">Borrador</option>
              <option value="ACTIVE">Activo</option>
              <option value="INACTIVE">Inactivo</option>
            </Select>
          </div>
          <Button
            disabled={saving}
            onClick={() => onPatch({ sellable: !product.sellable })}
            size="sm"
            variant={product.sellable ? "danger" : "primary"}
          >
            {product.sellable ? "Deshabilitar venta" : "Habilitar venta"}
          </Button>
        </div>

        <section aria-label={`Receta de ${product.name}`} className="rounded-control border border-border p-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Receta operativa</h3>
              <p className="text-xs text-muted">Cantidades enteras en la unidad base indicada.</p>
            </div>
            <Button
              disabled={saving || product.sellable}
              onClick={() => onSaveRecipe(recipe)}
              size="sm"
              variant="outline"
            >
              Guardar receta
            </Button>
          </div>
          {recipe.length > 0 ? (
            <ul className="mt-3 divide-y divide-border">
              {recipe.map((component) => (
                <li className="flex items-center justify-between gap-3 py-2 text-sm" key={component.inventoryItemId}>
                  <span>{component.name} · {component.quantity} {component.unit}</span>
                  <Button
                    disabled={saving || product.sellable}
                    onClick={() => setRecipe((current) => current.filter((entry) => entry.inventoryItemId !== component.inventoryItemId))}
                    size="sm"
                    variant="ghost"
                  >
                    Quitar
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted">No hay receta; el producto no puede venderse.</p>
          )}
          <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(12rem,1fr)_8rem_auto]">
            <Select
              disabled={saving || product.sellable || inventory.filter((item) => item.active).length === 0}
              onChange={(event) => setNewInventoryItem(event.target.value)}
              value={newInventoryItem}
            >
              <option value="">Seleccionar insumo</option>
              {inventory.filter((item) => item.active).map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {item.unit}</option>
              ))}
            </Select>
            <Input
              aria-label="Cantidad en unidad base"
              disabled={saving || product.sellable}
              min={1}
              onChange={(event) => setNewQuantity(event.target.value)}
              type="number"
              value={newQuantity}
            />
            <Button disabled={saving || product.sellable} onClick={addRecipeComponent} size="sm" variant="outline">
              <Plus aria-hidden="true" size={15} />
              Añadir
            </Button>
          </div>
        </section>
      </CardContent>
      </details>
    </Card>
  );
}

function CategoryEditor({
  category,
  saving,
  onPatch,
}: {
  category: Category;
  saving: boolean;
  onPatch: (changes: Record<string, unknown>) => void;
}) {
  const [name, setName] = useState(category.name);
  const [slug, setSlug] = useState(category.slug);
  const [sortOrder, setSortOrder] = useState(String(category.sortOrder));

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onPatch({ name, slug, sortOrder: Number(sortOrder) });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-foreground">{category.name}</span>
        <span className="rounded-full bg-surface-muted px-2.5 py-1 text-xs text-muted">{category.status}</span>
        <span className="text-xs text-muted">{sourceLabel(category.sourceKind)} · {category.sourceIds.length} referencias</span>
        <Button
          disabled={saving}
          onClick={() => onPatch({
            status: category.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
          })}
          size="sm"
          variant={category.status === "ACTIVE" ? "outline" : "secondary"}
        >
          {category.status === "ACTIVE" ? "Desactivar" : "Aprobar / activar"}
        </Button>
      </div>
      <form className="grid gap-2 sm:grid-cols-[minmax(10rem,1fr)_minmax(10rem,1fr)_7rem_auto]" onSubmit={save}>
        <div>
          <Label className="sr-only" htmlFor={`category-name-${category.id}`}>Nombre de categoría</Label>
          <Input id={`category-name-${category.id}`} maxLength={160} onChange={(event) => setName(event.target.value)} required value={name} />
        </div>
        <div>
          <Label className="sr-only" htmlFor={`category-slug-${category.id}`}>Identificador de categoría</Label>
          <Input id={`category-slug-${category.id}`} maxLength={120} onChange={(event) => setSlug(event.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" required value={slug} />
        </div>
        <div>
          <Label className="sr-only" htmlFor={`category-sort-${category.id}`}>Orden de categoría</Label>
          <Input id={`category-sort-${category.id}`} max={10000} min={1} onChange={(event) => setSortOrder(event.target.value)} required type="number" value={sortOrder} />
        </div>
        <Button disabled={saving} size="sm" type="submit" variant="outline">Guardar</Button>
      </form>
    </div>
  );
}
