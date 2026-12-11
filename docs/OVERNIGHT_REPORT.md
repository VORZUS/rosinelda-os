# ROSINELDA OS · informe de desarrollo local

**Actualizado:** 2026-12-11 · **Fase en curso:** 3D · **Rama:** `feature/catalog-inventory`

## Progreso

**Estimación: 40/100.** Es una estimación de alcance funcional, no un resultado
de rúbrica. Foundation, experiencia pública, persistencia, autenticación y
catálogo/inventario tienen implementación local; checkout, facturación y el
dashboard de datos siguen pendientes.

## Estado por fases

| Fase | Estado | Evidencia |
|---|---|---|
| Foundation / 2A–2D | Completada en commits anteriores | Motor monetario, UI, experiencia pública y catálogo documental; no se modifican esos commits. |
| 3A Database Core | Completada | `a7db3bf57ae10caaa8520625f55606df9b61d844`; QA local descrita en `database-core-qa.md`. |
| 3B Auth & Security | Completada | `9692eac9b192f4d17a217125c73f6add39c8aef7`; 58 pruebas pasaron y una prueba de fuente opcional se omitió. |
| 3C Catalog & Inventory | Completada localmente | `d6ece41e867e3eaf3178ba117cd9d0506d82ce1d` en `feature/catalog-inventory`. |
| 3D Transaction Engine & POS | Pendiente | El POS consume el catálogo persistido; no hay checkout comercial. |
| 3E Management Dashboard | Pendiente | Hay estructura visual; aún no hay indicadores reconciliados con ventas. |
| 4 Premium Visual Experience | Pendiente | El Vibe Pack oficial no está verificado; no se inventará. |
| 5 Local QA & Release Candidate | Pendiente | No hay evidencia completa de los 68 casos. |

## Fuentes y decisiones iniciales

- Se revisaron `AGENTS.md`, `README.md`, `docs/architecture.md`,
  `docs/database-core-qa.md`, QA Master, Acceptance Tests, Design Master,
  Transaction Engine, esquema SQL candidato, Pitch Master, Storyboard y la
  documentación multimedia autorizada.
- El plan canónico contiene 68 casos, todos marcados inicialmente
  `no_ejecutada`. Los estados de este informe se basarán en comandos y pruebas
  realmente ejecutados; no se cambiará el JSON fuente.
- La consulta de `documentacion\catalog-data` fue denegada por los controles de
  permisos. No se volverá a intentar esa operación. Como alternativa local, se
  usará el snapshot previamente integrado en `src/data/catalog.json` (21
  productos y 8 categorías), conservando nulos y referencias de fuente.
- La ruta indicada `recursos\media-optimized` no existe en el entorno. El
  manifiesto consultado marca los medios con `publicacion_autorizada: false`;
  no se copiará, expondrá ni servirá material multimedia.
- Los productos documentados tienen precio, receta, ingredientes, alérgenos y
  disponibilidad pendientes. Se preservarán como `null`; no se convertirán en
  precio cero ni se habilitarán para venta. Los fixtures sintéticos seguirán
  identificados y separados.
- Todo el desarrollo y las pruebas usan bases locales desechables. No se
  conectará Turso de producción, no se desplegará ni se publicará.

## Fase 3C · catálogo e inventario

Implementado localmente:

- Migración versionada `0003_catalog_inventory.sql` con procedencia, estado
  comercial, categoría activa/propuesta, precio nullable e invariantes de
  disponibilidad.
- Importación Zod, transaccional e idempotente del snapshot versionado:
  21 productos y 8 categorías. Precios, recetas y medios sin confirmar siguen
  como `null`; los productos documentados no son vendibles.
- Adaptador público de lectura desde la base local. Portada, catálogo y fichas
  individuales reflejan cambios persistidos; medios no se publican.
- Administración protegida de productos, categorías, recetas, insumos,
  ajustes idempotentes, movimientos e historial; mutaciones requieren ADMIN y
  CSRF. CASHIER queda rechazado también por los servicios administrativos.
- Catálogo operativo disponible para POS con precio y suficiencia calculada
  desde recetas e inventario. No implementa checkout, cobro ni factura.
- El historial ahora consulta todos los tipos de movimiento, incluidos los
  que utilizará el motor de venta/anulación.
- `scripts/db/prepare-local.mjs` prepara una base desechable y fue ejecutado
  dos veces; la repetición no duplicó ni alteró la importación.

**Rutas:** `/catalogo`, `/catalogo/[slug]`, `/admin/catalog`,
`/admin/inventory`, `/api/v1/admin/catalog/categories`,
`/api/v1/admin/catalog/products`, rutas de receta, `/api/v1/admin/inventory/*`
y `/api/v1/pos/catalog`.

**QA ejecutado:** `npx vitest run` — 64 aprobadas, 1 omitida; incluye
importación repetible, actualización de DB poblada, disponibilidad,
restricciones de inventario, mapeo público de datos documentados/manuales,
medios null y denegación de CASHIER en servicios. `npm run lint`,
`npm run typecheck`, `npm run build`, `npm audit` (0 vulnerabilidades) y
`git diff --check` pasaron.

Smoke HTTP público de `/catalogo`: 200 y contiene el producto documentado
«Copa Rosinelda». El smoke autenticado de login/API fue denegado por control de
aprobación manual; no se reintentó ni se eludió. Por ello, autorización de
servicios tiene prueba, pero autorización HTTP end-to-end queda **BLOCKED**.
El catálogo público se validó localmente; Turso remoto no se ha probado.
`acceptance-tests.json` permanece sin modificaciones y no se marcan casos
oficiales por ID sin ejecutar su flujo exacto.

El checkpoint local de 3C es
`d6ece41e867e3eaf3178ba117cd9d0506d82ce1d`
(`feat: implement catalog and inventory management`). Árbol limpio tras el
commit. No se publicó ni fusionó la rama.

**Archivos incluidos (44):**

```text
.env.example
AGENTS.md
README.md
db/migrations/0003_catalog_inventory.sql
docs/OVERNIGHT_REPORT.md
docs/architecture.md
scripts/db/local-database.mjs
scripts/db/migrator.mjs
scripts/db/prepare-local.mjs
scripts/db/seed.mjs
src/app/admin/catalog/page.tsx
src/app/admin/inventory/page.tsx
src/app/admin/page.tsx
src/app/api/v1/admin/catalog/categories/[id]/route.ts
src/app/api/v1/admin/catalog/categories/route.ts
src/app/api/v1/admin/catalog/products/[id]/recipe/route.ts
src/app/api/v1/admin/catalog/products/[id]/route.ts
src/app/api/v1/admin/catalog/products/route.ts
src/app/api/v1/admin/inventory/items/[id]/movements/route.ts
src/app/api/v1/admin/inventory/items/[id]/route.ts
src/app/api/v1/admin/inventory/items/route.ts
src/app/api/v1/pos/catalog/route.ts
src/app/catalogo/[slug]/page.tsx
src/app/catalogo/page.tsx
src/app/page.tsx
src/app/pos/page.tsx
src/components/admin/catalog-management.tsx
src/components/admin/inventory-management.tsx
src/components/navigation/app-shell.tsx
src/components/pos/pos-catalog.tsx
src/components/public/catalog-browser.tsx
src/components/public/product-card.tsx
src/lib/catalog/schema.ts
src/server/catalog/contracts.ts
src/server/catalog/http.ts
src/server/catalog/import.d.mts
src/server/catalog/import.mjs
src/server/catalog/import.ts
src/server/catalog/management.ts
src/server/catalog/repository.ts
src/server/db/client.ts
src/server/db/local-database.d.mts
src/server/db/local-database.mjs
tests/integration/catalog-inventory.test.ts
```

## Riesgos y pendientes

- La autorización HTTP end-to-end de 3C no se pudo comprobar por una operación
  bloqueada por aprobación manual. La verificación no se repetirá ni se
  sorteará.
- No se ha implementado checkout; descuentos de venta y anulaciones todavía
  no producen movimientos de inventario.
- La validez pública de contactos, promociones, imágenes y datos comerciales
  permanece sin confirmar.
- La concurrencia remota Turso no se puede acreditar con pruebas locales
  serializadas.
- El SVG, los tres HEX y la interacción del Vibe Pack siguen pendientes.
- No se ha estimado consumo de créditos; esta interfaz no lo expone.

## Próximas fases

- **3D:** checkout atómico, métodos de pago simulados, intentos rechazados,
  factura secuencial, idempotencia, anulaciones e inventario transaccional.
- **3E:** métricas persistentes conciliadas con ventas válidas en
  `America/Guayaquil`; pagos rechazados excluidos.
- **4:** mejora visual basada en tokens provisionales; no inventar elementos
  oficiales del Vibe Pack ni publicar medios.
- **5:** ejecutar y clasificar los casos oficiales aplicables, completar
  auditoría local, actualizar README/mapa y preparar candidato local.

## Instrucciones locales

Usar únicamente las instrucciones de README para instalar, migrar y probar una
base local desechable. No cargar variables de producción. Las credenciales de
demo reservadas `example.test` son únicamente para fixtures locales.

## Fase 3D · cierre del motor comercial

**Estado verificado localmente: implementado y probado en base efímera.** El cierre comercial conserva los cambios previos del motor y añade checkout, intentos, factura imprimible e historial, IVA administrable, reintento y anulación autorizada.

- Caso obligatorio: 2 copas sintéticas de $3,00; subtotal $6,00; descuento $1,00; base imponible $5,00; IVA $0,75; total $5,75. Primer intento de tarjeta rechazado y persistido, sin cambiar stock. El mismo `saleId` admite reintento en efectivo por $10,00, vuelto $4,25, una factura secuencial y descuentos de 2 unidades base y 2 de topping (fixtures base 5 y topping 10). La anulación autorizada restaura exactamente ambos saldos.
- Repetir checkout, reintento o anulación con la misma clave y cuerpo devuelve el resultado original. Los conflictos por reutilizar clave, segunda aprobación y segunda anulación no duplican factura ni movimientos. Pruebas incluyen rollback, respuesta de commit incierta y competencia SQLite local con conexiones separadas.
- Rutas locales: `/pos`, `/admin/settings`, `/invoices`, `/invoices/[invoiceId]`, `POST /api/v1/checkout`, `POST /api/v1/checkout/[saleId]/payment-attempts`, `GET /api/v1/invoices`, `GET /api/v1/invoices/[invoiceId]` y `POST /api/v1/invoices/[invoiceId]/void`.
- Verificación ejecutada: `npx vitest run` — 77 aprobadas, 1 omitida; `npm run lint` — pasó; `npm run typecheck` — pasó; `npm run build` — pasó; `git diff --check` — pasó. `npm audit` no obtuvo respuesta del endpoint de advisories de npm por restricción de red; queda pendiente, no aprobado.
- Limitaciones: la prueba de concurrencia es SQLite/libSQL local y no acredita concurrencia remota de Turso. No se probaron rutas HTTP autenticadas en navegador; el motor comprueba roles en transacciones y hay cobertura de autorización de servicios. Medios, despliegue y pagos reales siguen fuera de alcance.
- Avance estimado: 86%. Fases completadas: Foundation, 3A–3D. Pendientes: 3E, fase 4, fase 5. Vibe Pack oficial (SVG, tres HEX e interacción) pendiente; tokens existentes son provisionales.
- Próximo checkpoint: commit local de 3D, sujeto a firma Git configurada.

## Estado posterior a 3D

El dashboard todavía es visual y no tiene API persistente. No hay administración persistente de promociones o contenido público. Estos requisitos pasan a 3E/4; ninguna métrica se considera conectada todavía.

## Fase 3E · dashboard y contenido público

**Estado verificado localmente: implementación funcional en base de datos desechable.** El dashboard ya no muestra indicadores ficticios. El resumen y el historial consultan la base persistida con un rango de fechas comercial en `America/Guayaquil` (máximo 366 días); los cobros rechazados no aparecen porque no generan factura. Una factura anulada se mantiene en el historial, incrementa el contador de anulaciones y se excluye de ingresos, métodos de pago y productos vendidos. Las alertas reflejan el stock actual frente al mínimo guardado.

- Implementada la ruta ADMIN `GET /api/v1/dashboard` con lecturas dentro de una transacción de lectura; `/admin` incluye ventas vigentes, facturas emitidas, ingresos netos, métodos de pago, productos más vendidos, alertas e historial filtrado.
- Implementada gestión ADMIN con CSRF en `/admin/public-content`: anuncios persistidos en `site_pages`/`site_page_blocks`, y promociones con borrador/publicación manual en la tabla `promotions` existente. La portada muestra solo el anuncio publicado y promociones cuya ventana de vigencia incluye el instante actual. No se copiaron medios ni se añadieron precios o datos comerciales.
- Verificación: `npx vitest run` — 79 aprobadas, 1 omitida; `npm run lint` — pasó; `npm run typecheck` — pasó; `npm run build` — pasó (31 rutas); `git diff --check` — pasó.
- La prueba de integración concilia el escenario de rechazo, aprobación en efectivo por 575 centavos, anulación, estado de factura y publicación programada. Los rangos de fecha comercial también tienen prueba.
- Rutas nuevas: `/admin`, `/admin/public-content`, `GET /api/v1/dashboard`, `GET/POST /api/v1/admin/promotions`, `PUT /api/v1/admin/promotions/{id}`, `GET/PUT /api/v1/admin/public-content`, `GET /api/v1/promotions`.
- Riesgos: npm audit sigue sin respuesta del endpoint de advisories de npm por restricción de red. No se probó autorización HTTP en navegador; el smoke autenticado previo fue bloqueado por una aprobación manual y no se reintentó. La concurrencia Turso remota sigue sin probar. Sin datos iniciales de promociones/anuncios, sus estados vacíos son intencionales.
- Avance estimado: 90%. Completadas: Foundation y fases 3D–3E. Pendientes: fase 4 (experiencia visual integral), fase 5 (QA de 68 casos y candidato RC). Vibe Pack oficial pendiente; no se inventaron sus elementos.
- Ejecución local: seguir las instrucciones de este README para crear una base local desechable; `npm run dev` levanta la app en `http://localhost:3000`.

## Estado posterior a 3E

El resumen del dashboard concilia ventas vigentes y anulaciones sobre una sola instantánea local. El esquema base ya incluía tablas `promotions` y `site_pages`; no fue necesaria una migración nueva. El siguiente checkpoint integra 3E localmente y conserva 3D en el commit anterior.
