# ROSINELDA OS · informe de desarrollo local

> **Estado vigente de Operación Omega:** 56 PASS, 8 BLOCKED, 4 NOT RUN y 0 FAIL. P0 42/50. Suite local completa con 117 pruebas sin omisiones.

**Actualizado:** 2026-12-11 · **Fase:** Misión 13, aceptación/QA local · **Rama:** `feature/transaction-engine`

## Progreso

**Estimación M12: 95/100 (histórica, no recalculada).** La suite de aceptación
actualizada tiene 37 PASS, 10 BLOCKED, 20 NOT RUN y 1 FAIL. Los bloqueos y el
fallo P0 impiden considerar terminado el release; la cifra anterior no es una
puntuación de rúbrica ni autorización para desplegar.

## Estado por fases

| Fase | Estado | Evidencia |
|---|---|---|
| Foundation / 2A–2D | Completada en commits anteriores | Motor monetario, UI, experiencia pública y catálogo documental; no se modifican esos commits. |
| 3A Database Core | Completada | `a7db3bf57ae10caaa8520625f55606df9b61d844`; QA local descrita en `database-core-qa.md`. |
| 3B Auth & Security | Completada | `9692eac9b192f4d17a217125c73f6add39c8aef7`; 58 pruebas pasaron y una prueba de fuente opcional se omitió. |
| 3C Catalog & Inventory | Completada localmente | `d6ece41e867e3eaf3178ba117cd9d0506d82ce1d` en `feature/catalog-inventory`. |
| 3D Transaction Engine & POS | Completada localmente | `98b608d`; fixture F-VENTA, reintento, factura, anulación, rollback e idempotencia probados en SQLite local. |
| 3E Management Dashboard | Completada localmente | `0279263`; resumen persistido, conciliación, rango Guayaquil, anuncios y promociones; integración local. |
| 4 Premium Visual Experience | Completada localmente; identidad M11 parcial | `ad3e431` aportó portada editorial y SEO; los tokens M07 fueron sustituidos por la paleta oficial disponible en esta misión. |
| 5 Local QA & Release Candidate | En curso | Misión 13: 37 PASS, 10 BLOCKED, 20 NOT RUN, 1 FAIL; detalle de evidencia al final de este informe. |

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

## Fase 4 · experiencia visual premium

**Estado: implementación local terminada; tokens visuales provisionales.** La portada pública adopta la dirección editorial «De la paila a la copa», con jerarquía tipográfica, paleta cálida provisional, catálogo y secciones dinámicas conectadas con promociones y anuncio publicados. Se añadieron metadatos en español, Open Graph/Twitter, canonicales por catálogo y producto, JSON-LD `IceCreamShop` basado solo en ubicación general y año de fundación documentados, más `robots.txt` y sitemap dinámico. `NEXT_PUBLIC_SITE_URL` queda vacío por defecto para que no se suplante un dominio.

- Corregido un mismatch de hidratación en `FadeIn`: el estado inicial ya no depende de la preferencia de movimiento reducida detectada de forma distinta en servidor y navegador. El ajuste de movimiento reducido sigue respetado.
- Revisión en navegador: portada y catálogo en 320, 390, 768 y 1366 px sin desbordamiento horizontal; una sola cabecera H1; filtros del catálogo presentes; canonical, OG, robots y sitemap revisados. No se hizo una auditoría completa de accesibilidad ni de las superficies POS/Manager en navegador.
- No se copiaron ni sirvieron medios originales: el manifiesto no autoriza su publicación y no se inventó el Vibe Pack. No se publicaron contactos o dirección exacta que no estén verificados. Tokens fácilmente reemplazables.
- Rutas SEO añadidas: `/robots.txt`, `/sitemap.xml`; metadatos en `/`, `/catalogo` y `/catalogo/[slug]`.
- Verificación local: Vitest — 80 aprobadas, 1 omitida; lint, typecheck y build — pasaron; `git diff --check` — pasó. El build genera 33 rutas y contiene las rutas de dashboard, POS, facturas, catálogo y contenido administrativo. `npm audit` no pudo consultar el registro de advisories por la restricción de red.
- Avance estimado: 93%. Completadas: 3D, 3E y fase 4 local. Pendiente: cierre de QA fase 5 y entrega del Vibe Pack oficial. Faltan revisión completa de accesibilidad, POS/Manager en tamaños reales y auditoría HTTP autenticada.

## Fase 5 · matriz local de aceptación (corte previo a M12, histórico)

Clasificación de los 68 casos leídos de `documentacion/acceptance-tests.json`. `PASS` significa que existe una prueba automatizada local o evidencia directa que cubre el criterio principal del caso; no certifica Turso remoto ni un ciclo completo con actores humanos. `BLOCKED` indica que faltan medios/contactos aprobados, materiales oficiales o autorización de navegador. `NOT RUN` indica que no se obtuvo evidencia equivalente suficiente. No hubo casos `FAIL` en las verificaciones ejecutadas. Conteo: 37 PASS, 10 BLOCKED, 21 NOT RUN, 0 FAIL.

| Caso | Estado | Caso | Estado | Caso | Estado | Caso | Estado |
|---|---|---|---|---|---|---|---|
|---|---|---|---|---|---|---|---|
| CAT-01 | BLOCKED | CAT-02 | NOT RUN | CAT-03 | NOT RUN | CAT-04 | NOT RUN |
| CAT-05 | PASS | CAT-06 | PASS | POS-01 | PASS | POS-02 | PASS |
| POS-03 | NOT RUN | POS-04 | PASS | MON-01 | PASS | MON-02 | PASS |
| MON-03 | NOT RUN | PAG-01 | PASS | PAG-02 | PASS | PAG-03 | PASS |
| PAG-04 | PASS | PAG-05 | PASS | FAC-01 | PASS | FAC-02 | PASS |
| FAC-03 | PASS | FAC-04 | NOT RUN | INV-01 | PASS | INV-02 | PASS |
| INV-03 | PASS | INV-04 | NOT RUN | DASH-01 | PASS | DASH-02 | NOT RUN |
| DASH-03 | PASS | DASH-04 | NOT RUN | ROL-01 | PASS | ROL-02 | PASS |
| ROL-03 | PASS | WEB-01 | BLOCKED | WEB-02 | PASS | WEB-03 | BLOCKED |
| SEC-01 | PASS | SEC-02 | PASS | SEC-03 | NOT RUN | SEC-04 | PASS |
| SEC-05 | NOT RUN | SEC-06 | PASS | CON-01 | PASS | CON-02 | PASS |
| CON-03 | PASS | CON-04 | PASS | CON-05 | PASS | CON-06 | PASS |
| CON-07 | PASS | UX-01 | BLOCKED | UX-02 | NOT RUN | UX-03 | BLOCKED |
| UX-04 | NOT RUN | UX-05 | BLOCKED | A11Y-01 | NOT RUN | A11Y-02 | NOT RUN |
| A11Y-03 | NOT RUN | A11Y-04 | NOT RUN | PERF-01 | NOT RUN | PERF-02 | NOT RUN |
| PERF-03 | NOT RUN | PERF-04 | NOT RUN | ADM-01 | BLOCKED | ADM-02 | BLOCKED |
| ADM-03 | PASS | ADM-04 | PASS | ADM-05 | BLOCKED | ADM-06 | BLOCKED |

Evidencia principal para PASS: `tests/unit/money.test.ts`, `tests/unit/catalog.test.ts`, `tests/unit/catalog-source.test.ts`, `tests/integration/transaction-engine.test.ts`, `tests/integration/database-core.test.ts`, `tests/integration/auth-security.test.ts`, `tests/integration/catalog-inventory.test.ts` y `tests/integration/dashboard.test.ts`. Las pruebas paralelas de concurrencia usan SQLite/libSQL local únicamente. `DASH-02` permanece NOT RUN: la regresión cubre inclusión/exclusión en medianoche Guayaquil, pero no reproduce los dos importes exactos de F-CORTE. ADM-01/02/05/06 y UX-05 requieren entregables oficiales no disponibles (elegibilidad, pitch/enlaces, inscripción y descripción exacta de interacción). CAT-01 y WEB-03 requieren medios ficticios autorizados y un sandbox de entrega selectiva que no están disponibles. WEB-01 requiere datos de contacto aprobados. UX-01/03 tuvieron revisión visual autenticada en esta misión, pero sus resultados esperados completos aún no se ejecutaron: UX-01 pide dimensiones exactas y fotos legibles; UX-03 incluye tablas, factura imprimible y visibilidad de acciones privadas. ADM-03/04 se limita a repositorio/documentación y stack/oráculos locales; no valida entrega externa. `INV-04` permanece sin PASS: falta evidencia de alerta visible en dashboard. `PAG-04` pasa con tarjeta simulada, conciliación en panel y aserción de campos de pago sin datos de tarjeta.

## Release candidate local

- Commits locales: `98b608d` (3D), `0279263` (3E), `ad3e431` (4) y `1bc235c` (regresión/QA).
- Rutas locales: `/`, `/catalogo`, `/catalogo/[slug]`, `/pos`, `/admin`, `/admin/public-content`, `/invoices`, `/invoices/[invoiceId]`; APIs detalladas en `docs/architecture.md`.
- Estado del repositorio: rama local limpia tras `1bc235c`; sin push, despliegue, migraciones remotas, medios publicados o credenciales reales.
- Ejecución: desde `aplicacion`, crear `.env.local` a partir de `.env.example` con una base SQLite local desechable; ejecutar `npm install`, `npm run db:migrate`, `npm run dev`. Ver README para datos demo y comandos de pruebas.
- Verificaciones de release: Vitest 80 aprobadas, 1 omitida; lint/typecheck/build correctos; `git diff --check` correcto. `npm audit` bloqueado por falta de acceso al endpoint. No se declara probado Turso remoto.
- Pendiente antes de desplegar: ejecutar los 21 casos NOT RUN y desbloquear los 10 BLOCKED cuando se autoricen materiales/datos o exista aprobación de navegador; sustituir tokens cuando se entregue Vibe Pack oficial; confirmar dominio e información comercial; auditoría HTTP autenticada y CSRF en navegador; revisar POS/Manager responsive y accesibilidad; habilitar auditoría npm con red; revisión independiente del RC. El Vibe Pack permanece pendiente.

## Misión 11 · integración de identidad oficial y revisión local

**Estado: paleta, PDF y SVG oficial integrados localmente; AUD-01…07 siguen pendientes de sus descripciones.** La guía visual confirma los siete HEX y Open Sans como alternativa si Myriad Pro no tiene licencia web. Los tokens oficiales sustituyen las propuestas históricas de la fase 4. El SVG se analizó como XML con DTD y resolución externa desactivadas; no contiene scripts, `on*`, `foreignObject`, referencias externas ni imágenes embebidas. La copia en `public/brand/rosinelda-logo-color.svg` es idéntica en SHA-256 al original. No se copió ni distribuyó el OTF comercial.

- `RosineldaLogo` integra el asset en EXPERIENCE, POS, Manager y autenticación. `documentacion/DESIGN_MASTER.md` distingue dirección M07 histórica de identidad M11 oficial.
- Navegador local: EXPERIENCE escritorio (1600 px) y catálogo móvil (390 px), con filtro funcional; Manager y POS escritorio (1366 px) y estrechos (320/390 px). Sin overflow horizontal. Los datos Manager están vacíos y los cinco productos POS son fixtures sintéticos de QA. No se creó una venta ni factura.
- El login local con fixture de administrador fue exitoso tras esperar la preparación del token CSRF y redirigió a `/admin`; `/pos` autenticado cargó el catálogo. No se eludió la protección.
- Se añadió resumen fijo para pedido/total en POS móvil y enlace «Revisar pedido» con foco al encabezado del carrito; revisión a 320 y 390 px confirmó visibilidad y scroll/foco. Respeta movimiento reducido.
- Se preservan placeholders de fotos: la guía no concede permiso para reutilización ni diferencia sus alcances; falta autorización separada para concurso y publicación comercial.
- La matriz canónica de 68 casos no contiene IDs `AUD-*`; no se atribuyen criterios inventados. Los resultados de misión 11 están en la matriz complementaria. No se cambió el JSON fuente.

| Comprobación M11 | Estado | Evidencia / límite |
|---|---|---|
| Siete tokens HEX oficiales exactos | PASS | Prueba `tests/unit/brand-tokens.test.ts`. |
| Contraste de combinaciones de texto usadas | PASS | Prueba unitaria: ratios AA seleccionados; no sustituye auditoría integral. |
| Guía PDF y colores oficiales | PASS | PDF inspeccionado; los siete valores coinciden. |
| Integración y seguridad del SVG oficial | PASS | Parseo seguro y hash original/copía idéntico. |
| EXPERIENCE, POS y Manager responsive con logo | PASS | Navegador local; 320/390/1366 px (EXPERIENCE también a 1600 px); sin overflow. |
| Resumen del carrito móvil y navegación al pedido | PASS | El total sigue visible; el CTA desplaza y enfoca el encabezado. Sin cobro. |
| Login del fixture local y acceso protegido | PASS | Sesión obtenida mediante formulario; dashboard y POS cargaron. |
| Hallazgos AUD-01…07 y cierre de sus criterios | BLOCKED | Las descripciones no están en los documentos ni se han recibido todavía. |
| Uso de Myriad Pro bajo licencia web | NOT RUN | Se usa Open Sans; licencia web de Myriad no confirmada. |
| Auditoría completa de teclado, lector y árbol accesible | NOT RUN | Pruebas automáticas de contraste no implican auditoría de accesibilidad completa. |
| Autorización de foto para concurso y comercio permanente | BLOCKED | No se recibió evidencia de alcance; solo placeholder. |

- Verificación M11 tras la integración: `npx vitest run` — 82 PASS, 1 omitida; `npm run lint`, `npm run typecheck`, `npm run build` (33 rutas) y `git diff --check` — PASS. `npm audit --audit-level=moderate` — BLOCKED por respuesta inaccesible de `registry.npmjs.org`; no se obtuvo un reporte de vulnerabilidades.
- Commits locales M11: `0863ecc` (tokens y experiencia), `0504f8d` (documentación), `87364c3` (SVG oficial y resumen POS móvil), más este checkpoint de documentación. `documentacion/DESIGN_MASTER.md` está fuera del repositorio Git de `aplicacion`; se actualizó localmente y no puede incluirse en estos commits.
- Estado: el logo queda como asset local del repositorio para la entrega; no se publicó ni desplegó, no se conectó a producción ni se modificó el JSON fuente de los 68 casos. No se incorporaron fotografías comerciales ni el OTF.
- Siguiente paso: recibir y corregir AUD-01…07 con sus criterios verificables, solicitar evidencia de alcance de medios, completar auditoría accesible y de seguridad, habilitar `npm audit` y reclasificar solo casos con evidencia antes de auditoría independiente o cualquier entrega.

## Misión 12 · hardening y cierre de auditoría local

**Actualización del 2026-12-11. Este estado reemplaza para AUD-01…07 y la matriz los bloqueos históricos indicados en M11.** Se recuperaron los cambios locales sin descartar ni restablecer archivos. Las correcciones de los siete hallazgos quedaron verificadas; el informe detallado por causa, archivos y prueba está en [`RELEASE_HARDENING.md`](./RELEASE_HARDENING.md).

- **Estado / avance estimado:** 95% del producto local; 7/7 hallazgos de M12 corregidos. El candidato local puede entregarse para auditoría independiente; no se declara terminado ni listo para despliegue porque la matriz aún contiene 10 BLOCKED y 22 NOT RUN.
- **Fases:** 3D, 3E y experiencia visual de fase 4 ya implementadas. M12 hardening completado. Pendientes: cubrir casos de accesibilidad, rendimiento y seguridad aún no ejecutados; validar dependencias bloqueadas; auditoría independiente y cualquier acción de release externa.
- **Funcionalidad:** recuperación de checkout ligada al usuario autenticado; pedido rechazado congelado y reintento sobre snapshots persistidos; confirmación de IVA; número visual de factura consistente; ranking agrupado por ID estable; guardas administrativas de sesión transaccional; conversión decimal exacta del descuento.
- **Flujo comprobado:** dos copas de USD 3,00; descuento USD 1,00; base USD 5,00; IVA USD 0,75; total USD 5,75. Tarjeta rechazada sin movimiento de stock; pago en efectivo de USD 10,00, vuelto USD 4,25; una factura `R-2026-000001001`; descuento de receta 5→3 y 10→8; anulación ADMIN y restitución 3→5 y 8→10. El dashboard concilió antes y después la factura/anulación. SQLite verificó 1 factura, 1 anulación, 2 pagos y un solo par SALE más un solo par VOID_RETURN.
- **Rutas revisadas:** `/pos`, `/admin`, `/admin/inventory`, `/invoices`, `/invoices/[invoiceId]`, `/catalogo`, `GET /api/v1/dashboard`, `GET /api/v1/invoices`, `GET /api/v1/promotions`, `GET /api/v1/auth/csrf`, `POST/DELETE /api/v1/auth/session` y `GET /api/v1/pos/catalog`.
- **Pruebas M12:** `npm exec vitest -- run` — 100 PASS, 1 omitida (12 archivos aprobados, 1 omitido); `npm run lint` — PASS; `npm run typecheck` — PASS; `npm run build` — PASS, 33 rutas; `git diff --check` — PASS sin whitespace error (avisos LF→CRLF). PERF-02: 30 lecturas autenticadas por endpoint, hasta 3 simultáneas; 200 en ambas rutas; p95 de catálogo 33,661 ms y dashboard 73,016 ms, en servidor de desarrollo local. CSV en `docs/qa/perf02-local.csv`.
- **Interrupción de navegador:** el flujo comercial y vistas autenticadas quedaron comprobados. El usuario detuvo Computer Use con Escape durante una comprobación posterior de redirección anónima; no se hicieron más acciones de navegador. La redirección final `/admin`/`/pos` no tiene confirmación visual, aunque endpoints privados devuelven 401 y no se observó información privada en sus HTML.
- **Seguridad:** con sesión ausente dashboard/facturas HTTP devuelven 401; tras logout, cookie anterior devuelve 401; público `/catalogo` y promociones devuelve 200. No se ejecutó `npm audit` porque la red/registro no está autorizado en la sesión. No se conectó Turso de producción. Las pruebas de concurrencia local no prueban Turso remoto. No se realizó captura exhaustiva de destinos de red.
- **Accesibilidad/performance pendientes:** los cuatro casos A11Y continúan NOT RUN por falta de prueba completa de teclado, lector, escala de grises, reflujo 320 CSS px, medición táctil y movimiento reducido en esta ejecución. PERF-01/03/04 siguen NOT RUN; no se registraron LCP/CLS, traza de 20 interacciones ni red/medios limitados. Se calcularon pares oficiales de contraste usados por tokens (10,47:1; 5,80:1; 6,25:1; 5,93:1; 7,26:1; 5,75:1), sin presentar eso como auditoría total.
- **Matriz:** `../../documentacion/acceptance-tests.json` se actualizó con los estados de 68 casos sustentados por evidencia; resumen versionado en [`ACCEPTANCE_MATRIX_M12.md`](./ACCEPTANCE_MATRIX_M12.md): 36 PASS, 10 BLOCKED, 22 NOT RUN, 0 FAIL. En P0, 35 PASS y 15 abiertos (10 BLOCKED, 5 NOT RUN). Los casos de AUD-01…07 se detallan separadamente, porque no existen IDs AUD en la matriz oficial interna.
- **Vibe Pack/identidad:** SVG y paleta oficial permanecen integrados desde M11. Open Sans sigue como alternativa; no se distribuye Myriad Pro. La interacción oficial no aclarada continúa pendiente, sin requisito inventado. No se añadieron medios ni se modificaron originales.
- **Riesgos y límites:** `npm audit` sin evidencia por falta de red autorizada; responsive y accesibilidad completos pendientes; algunos casos P0 de la matriz no tienen evidencia integral; no se midió comportamiento de Turso remoto, proveedor, pasarela o SRI.
- **Repositorio/commits:** rama local `feature/transaction-engine`; código/regresiones en `ca6ba8d` (`fix: harden transaction recovery and admin sessions`) y ajuste de render de sesión/prueba determinista en `6067f07` (`fix: defer session gates to request time`). Documentación, matriz-resumen y CSV en commit independiente que contiene este informe; su hash se entrega en el informe final. Matriz JSON canónica actualizada fuera del repositorio Git de `aplicacion`. No se hizo push.
- **Ejecución local:** desde `aplicacion`, usa una base local desechable según README; `npm install`, `npm run db:migrate`, `npm run dev`; validaciones `npm exec vitest -- run`, `npm run lint`, `npm run typecheck`, `npm run build`. No reutilizar la SQLite de QA temporal.
- **Antes de cualquier despliegue:** cerrar los casos P0 BLOCKED/NOT RUN con permisos/materiales aprobados; completar pruebas accesibles y responsive; ejecutar `npm audit` en red autorizada; auditoría independiente; confirmar cambios, dominio y release por la persona responsable. No se desplegó ni publicó.

## Misión 13 · aceptación visual, multimedia y release local

### Alcance y evidencia nueva

- Se preservaron los cambios locales de integración multimedia, menú candidato y regresión de dashboard. Rama `feature/transaction-engine`; HEAD inicial `78c77db`.
- Suite completa `npm exec vitest -- run`: **101 aprobadas, 1 omitida** (12 archivos aprobados, 1 omitido).
- La diferencia histórica de 37 PASS a 36 PASS entre el informe previo y M12 se explica porque SEC-04 y SEC-06 bajaron a NOT RUN al no cubrir sus criterios completos, mientras PERF-02 pasó a PASS con medición local (cambio neto −1 PASS).
- De los 15 P0 inicialmente abiertos, DASH-02 pasa y CAT-02 queda FAIL; 14 siguen sin satisfacer aceptación: BLOCKED CAT-01, WEB-01, WEB-03, UX-01, UX-03, ADM-01, ADM-02, ADM-05, ADM-06, UX-05; NOT RUN CAT-03, SEC-04, SEC-05; FAIL CAT-02.
- `DASH-02` pasa con F-CORTE reproducido exactamente en SQLite local: la consulta del 11-12-2026 en `America/Guayaquil` devuelve 222¢ y una factura, y excluye 111¢ del día previo y del siguiente. Prueba: `tests/integration/dashboard.test.ts`.
- `CAT-02` se ejecutó en navegador: ADMIN guardó P-COPA a 350¢ y POS reflejó 350¢; `/catalogo/p-copa` contestó 404, por lo que falta la propagación a web. Estado **FAIL**, manteniendo íntegro el resultado esperado original. No se expuso el producto QA sintético para fabricar PASS.
- Menú lateral candidato en navegador móvil: diálogo accesible, foco inicial/retorno, ciclo Tab/Shift+Tab, Escape, scroll lock. `prefers-reduced-motion` estaba activo y el menú no desplazó. No es una interacción asignada por el organizador.
- Portada/catálogo/detalle usaron fotos originales por asociación del manifiesto. El navegador mostró Copa Rosinelda con su foto; el video por producto usa `preload=none` y controles. En detalle local el video seguía `readyState=0`. HTTP: foto WebP 640 respondió 200 y `Range: bytes=0-1023` devolvió 206/1.024 bytes.
- Preparación validada: 21 fotos, 63 variantes WebP, 2.147.306 bytes en `recursos/media-optimized`, fuera del repositorio; 21 referencias de video bajo demanda, cero copias de video. El manifiesto conserva procedencia y asociación. No se copiaron originales ni el OTF.
- El preview multimedia requiere `NODE_ENV=development`, host loopback y `ROSI_CONTEST_MEDIA_LOCAL_PREVIEW=1`. Autorización de concurso solamente; publicación permanente/Blob/Vercel queda pendiente de aprobación expresa del propietario.

### Accesibilidad, rendimiento y matriz

- `A11Y-01…04` permanecen NOT RUN: se probaron parcialmente menú con teclado, foco, 320/390 px y movimiento reducido, pero no el flujo completo de caja, lector de pantalla, todos los estados en grises ni reflujo/objetivos de toda la aplicación. Narrator y axe no estuvieron disponibles.
- `PERF-01/03` permanecen NOT RUN: el puente del navegador no expone Performance API; no hay mediciones de cinco cargas LCP/CLS ni 20 interacciones. `PERF-04` permanece NOT RUN pese a prueba parcial 200/206; no se simuló red limitada ni medio ausente, ni se midió solicitudes repetidas. `PERF-02` sigue como medición del servidor de desarrollo, no producción.
- Matriz canónica: **37 PASS, 10 BLOCKED, 20 NOT RUN, 1 FAIL**. P0: 36 PASS, 10 BLOCKED, 3 NOT RUN y 1 FAIL. Los criterios originales no se alteraron.
- `npm audit` no ejecutado: la red/registro no está autorizado. No hubo secretos, Turso producción, migración remota, Blob, push ni despliegue.

### Rutas, archivos y pendientes

- Rutas revisadas: `/`, `/catalogo`, `/catalogo/copa-rosinelda`, `/pos`, `/admin/catalog` y APIs locales de preview de foto/video. `/admin` es la ruta del dashboard; `/admin/dashboard` no existe.
- Actualizados: `docs/ACCEPTANCE_MATRIX_M12.md`, `docs/BRAND_INTEGRATION.md`, `docs/RELEASE_HARDENING.md`, `README.md`, `../../documentacion/DESIGN_MASTER.md` y `../../documentacion/acceptance-tests.json`. Creada `docs/DEPLOYMENT_CHECKLIST.md`.
- Commits M13 separados: `24e2569` (regresión DASH-02), `35aa8ed` (medios y menú candidato) y `025eb55` (matriz y documentación). La matriz canónica `../../documentacion/acceptance-tests.json` está fuera del repositorio Git de `aplicacion`; quedó actualizada localmente.
- Antes de entrega/despliegue: corregir CAT-02 sin hacer públicos productos demo, completar accesibilidad/rendimiento con herramientas, resolver bloqueos P0 oficiales, autorizar publicación multimedia, implementar/revisar migrador remoto y método seguro para crear el primer administrador. Open Sans sigue activa; Myriad Pro no se distribuye; interacción específica continúa sin detalle.

### Verificaciones de cierre Misión 13

- `npm exec vitest -- run`: PASS — 101 aprobadas, 1 omitida.
- `npm run lint`: PASS.
- `npm run typecheck`: PASS.
- `npm run build`: PASS — Next.js compiló y generó 33 rutas, incluido el handler de preview multimedia local.
- `git diff --check`: PASS — sin errores; Git solo avisó conversión LF→CRLF en archivos editados.
- `npm audit`: NOT RUN — la red/registro npm no está autorizado.

## Misión 14 · primer punto de control (2026-12-12)

- CAT-02 PASS. El filtro de productos sintéticos causaba el 404 de P-COPA fuera del POS. La vista QA usa desarrollo, una SQLite desechable y activación explícita. HTTP local confirmó ADMIN PATCH 200, POS autenticado CASHIER con 350¢ y ficha 200 desde el enlace real con USD 3,50 (antes USD 3,00). La regresión verifica también que el catálogo comercial excluye P-COPA.
- Los comandos `scripts/db/migrate.mjs` y `scripts/db/bootstrap-admin.mjs` se probaron contra SQLite local. Se aplicaron 0001–0003, se verificaron referencias y checksums, se volvió a ejecutar sin cambios y se rechazó crear un segundo administrador. La preparación para Hrana usa un solo flujo para la migración 0003 y requiere confirmar explícitamente la URL antes de conectar. El transporte Turso aún requiere ensayo en QA autorizada.
- Aceptación combinada: **38 PASS, 10 BLOCKED, 20 NOT RUN, 0 FAIL**, con **37/50 P0** y **38/68 en total**. El 95/100 de desarrollo sigue siendo una estimación histórica. El siguiente bloque queda en espera del control de cuota del propietario.

## Misión 14 · cierre del candidato local (2026-12-12)

- Desarrollo estimado **96/100** para el alcance implementable local, frente al 95/100 histórico. Aceptación comprobada **41/68 (60,3 %)** y **39/50 P0 (78 %)**. Matriz completa: 41 PASS, 9 BLOCKED, 18 NOT RUN, 0 FAIL.
- CAT-03 pasó por integración y HTTP. El flujo local autenticado editó el artículo, configuró receta, ajustó stock, activó el artículo y abrió su ficha. El rechazo de tarjeta conservó 5/10, cero factura y cero ingresos. El reintento sobre la misma venta generó una factura por 575¢ con 425¢ de vuelto. El stock pasó a 3/8 y los ingresos a 575¢. La anulación ADMIN devolvió 5/10 e ingresos 0¢. Desactivar el artículo lo quitó del catálogo y POS, una venta nueva devolvió 409 y la factura retuvo la línea histórica. CASHIER recibió 403 al editar y anular.
- CAT-01 pasó por integración F-MEDIOS con PNG ficticio, registro publicado, SQLite y proveedor Blob emulado. Dos lecturas persistidas muestran una copa a 300¢ con la misma ruta de imagen en ficha y POS. El controlador entrega 200 o 404 según autorización y valida tipo, tamaño y asociación. La URL directa de Blob no se probó. No hubo carga remota. SEC-06 pasó por HTTP, con 401 y 422 genéricos y recuperación normal. La suite conserva pruebas de límite, sesión, roles, autorización e idempotencia.
- Navegador local: catálogo en 360×800, 390×844 y 320 px sin desbordamiento general. Se verificó botón de menú de 44 px, apertura con Enter, retorno con Escape, ciclo con Shift+Tab y ficha Copa Rosinelda con imagen de variante 320. El video estaba en readyState 0 antes de reproducir. El navegador integrado recibió 403 CSRF al iniciar sesión. La prueba autenticada quedó cubierta por HTTP y no acredita edición visual, zoom ni impresión. No hubo lector de pantalla ni medición F-PERF. HTTP multimedia dio WebP 200 de 22.742 bytes, MP4 206 de 1.024 bytes y medio faltante 404.
- Quedan 11 P0 abiertos. WEB-01 y UX-01 requieren datos de contacto aprobados y revisión completa. WEB-03 requiere sandbox privado. UX-03 requiere sesión funcional en navegador, impresión y zoom. SEC-04/05 requieren inducción de error en backend y captura de egreso integral, respectivamente. ADM-01/02/05/06 y UX-05 requieren evidencia oficial o externa. A11Y-01…04 y PERF-01/03/04 tienen límites documentados en la matriz. PERF-02 conserva su medición local histórica.
- Verificaciones finales: 109 Vitest aprobadas y 1 omitida, lint, typecheck, build y diff check correctos. Las bases desechables aplicaron 0001–0003 y la regresión verificó referencias. npm audit quedó sin ejecutar por falta de autorización para el registro. No se usaron credenciales reales, no se hizo push ni se conectó producción.

## Cierre definitivo local · 2026-12-12

- Desarrollo local estimado **98/100**. Aceptación **52/68 (76,5 %)**, con 52 PASS, 8 BLOCKED, 8 NOT RUN y 0 FAIL. P0 42 PASS y 8 BLOCKED. P1 10 PASS y 7 NOT RUN. P2 1 NOT RUN.
- El 403 original se reprodujo y fue diagnosticado como desalineación de token/cookie por dos GET de desafío. Origin sí coincidía con APP_ORIGIN. Login obtiene el token al enviar, el helper comparte solicitudes pendientes y el servidor reutiliza un desafío válido. Se comprobó acceso de ambos roles en navegador, rechazo de origen alternativo y token distinto, y cierre de sesión con rechazo posterior. Se corrigió el acceso temporal durante el prerender de las rutas protegidas.
- Navegador: ADMIN editó y activó catálogo, guardó receta y ajustó inventario. CASHIER confirmó el rechazo y reintento de dos copas. Factura de 575¢, efectivo de $10,00 y vuelto de 425¢. En Chrome se verificó vista previa de una página sin acciones privadas, zoom 200 % y anulación ADMIN. Inventario volvió a 5/10 y el panel a 0¢. En una segunda venta, efectivo de 5,75 generó factura por 575¢ sin vuelto. HTTP volvió a verificar permisos, factura única y persistencia histórica.
- Los 63 WebP coinciden en tamaño y SHA-256 con el índice privado. El video local devuelve rangos 206 y no carga antes de reproducir. Blob se probó mediante el proveedor emulado de M14, con sandbox real pendiente.
- Resource Timing mostró solo loopback en pago, factura y medios. Node registró loopback durante el ensayo y un intento de consulta del actualizador de Next a npm durante el arranque de desarrollo, previo al flujo, sin auditoría de dependencias. Se retiró la fuente remota de la interfaz. La regresión de fallo inducido verificó 503 y registro correlacionados con UUID y sin información del driver.
- Muestras de desarrollo, no F-PERF: cinco recargas móviles, LCP mediano 224 ms en portada y 488 ms en catálogo. La corrección del estado de carga redujo la muestra de CLS 0,28 a 0 en las cinco recargas observadas. Veinte cambios de cantidad en caja dieron mediana de 21 ms de clic a mutación y siguiente frame. La navegación por teclado y el cobro en ambas orientaciones de tablet pasaron. Reflujo a 320 y movimiento reducido tienen evidencia parcial. Quedan pendientes el perfil de carga formal, lector de pantalla, estados completos en escala de grises y medir todos los objetivos táctiles.
- Vitest 115/115 con Catalog Data original local activado. Pasaron lint, typecheck, build y diff check. SQLite 0001–0003, checksums, rollback ante referencias inválidas y restauración de PRAGMA verificados. npm audit pendiente de registro autorizado. El checklist concentra publicación, Turso, Blob, Vercel, pitch y rollback. Las operaciones externas permanecen pendientes de autorización.

## Operación Omega · 2026-12-12

- Candidato local preparado, **98/100** estimado. Aceptación **56/68 (82,4 %)**: 56 PASS, 8 BLOCKED, 4 NOT RUN y 0 FAIL. P0 42 PASS y 8 BLOCKED, P1 14 PASS y 3 NOT RUN, P2 1 NOT RUN.
- DASH-04 y UX-04 pasaron en navegador con fallo 503 de lectura, estado vacío verificable, recuperación y una factura. A11Y-02 y A11Y-04 pasaron las comprobaciones locales de contraste y reflujo, sin certificar accesibilidad integral. Se corrigieron el fallback nativo del formulario antes de hidratación, el reintento de lectura, la asociación del error de efectivo y el montaje diferido de video.
- F-PERF ya tiene 50 productos y 100 ventas conciliadas verificadas. Quedan pendientes A11Y-03 y PERF-01/03/04 con las condiciones completas y pasos en RELEASE_HARDENING. La foto ausente y los 19 recursos lazy, de los que 14 seguían sin cargar fuera de pantalla, se observaron en navegador. La medición previa de PERF-02 conserva su alcance histórico.
- Verificación CLI SQLite 0001–0003, sin pendientes ni huérfanos. Registro STAGED de WebP sintético comprobado localmente. Comandos de aprobación, conexión, verificación y promoción preparados para un destino autorizado. Videos de publicación siguen limitados al preview local hasta disponer de alcance y entrega remota segura.
- Vitest 117/117, lint, typecheck, build y diff check pasaron. npm audit pendiente de acceso al registro. El repo local excluye originales, fuentes comerciales y bases; no hubo push, despliegue, migración remota ni subida.
- Commits de implementación: `17715b4` (recuperación y accesibilidad) y `ba8ab19` (mantenimiento, multimedia y F-PERF). La guía operativa está en DEPLOYMENT_CHECKLIST.md.
