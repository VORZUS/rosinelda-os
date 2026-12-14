<div align="center">

# ROSINELDA OS

**De la vitrina a la entrega, una sola venta conectada.**

Una demostración para **La Rosinelda**, heladería artesanal de Ibarra, preparada para **VibeThon 2026** por **VORZUS**.

[**Ver el pitch y la demo de 4 minutos**](https://youtu.be/w3tasxditBM) · [Abrir la demo web](https://rosinelda-os.vercel.app/) · [Explorar el catálogo](https://rosinelda-os.vercel.app/catalogo) · [Abrir caja](https://rosinelda-os.vercel.app/pos) · [Ver arquitectura](docs/architecture.md)

<img src="https://rosinelda-os.vercel.app/api/v1/contest-media/copa-tropical/photo-1280" width="760" alt="Copa Tropical de La Rosinelda, con fruta y dos barquillos">

</div>

> **Demostración académica.** Precios, recetas y existencias ilustrativos. Pagos simulados y comprobantes internos sin validez tributaria. No ingreses datos bancarios ni personales reales.

## El problema

Un catálogo muestra qué pedir, pero por sí solo no registra el cobro, no descuenta los insumos y no indica cuándo está listo el pedido. ROSINELDA OS conecta esas tareas: el cliente elige y sigue su orden, caja la cobra y prepara, y administración ve el resultado sin volver a digitar la venta.

## Una venta comprobada

En un ensayo sobre la [web publicada](https://rosinelda-os.vercel.app/) el **13 de diciembre de 2026**, la **Orden Express #14** recorrió todo el sistema:

| Momento | Evidencia de la demo |
| --- | --- |
| 🧾 Pedido web | Una Copa Tropical: subtotal **$2,75**, IVA **$0,41**, total **$3,16**. |
| ✋ Tarjeta rechazada | El pedido se conservó. No se emitió comprobante ni se descontó inventario. |
| ✅ Efectivo aprobado | Con **$10,00**, el vuelto fue **$6,84**. Se emitió **R-2026-000000019**. |
| 📦 Datos sincronizados | Sus dos insumos pasaron de **73 a 72** unidades cada uno. El resumen pasó de **16 a 17 ventas** y de **$91,12 a $94,28** en ingresos de demo. |
| 🔔 Entrega | Caja avanzó la orden de pagada a preparación, lista y entregada. El cliente vio **Entregado** en seguimiento. |

**Repítelo en la demo:** añade una Copa Tropical al pedido web y anota el número. En Caja → Rosinelda Express, recupérala con ese número. Elige **Tarjeta simulada → Rechazada**, y luego **Efectivo → $10,00 → Reintentar pago en esta venta**. En Express, avanza el pedido por las tres etapas. El número de la orden puede cambiar en cada prueba; los importes dependen del catálogo vigente. No se cobra dinero real.

## Las ocho partes del sistema

| Módulo | Qué demuestra |
| --- | --- |
| **Web pública** | Portada, historia, carta, promociones, contacto, fichas con foto/video y menú lateral animado. |
| **Catálogo** | Productos, categorías, precios, fotos, recetas y disponibilidad; distingue lo documentado de los datos ficticios. |
| **Punto de venta** | Cantidades, descuentos, IVA y total calculados en el servidor; admite venta presencial y pedido Express. |
| **Pagos** | Efectivo con vuelto y tarjeta/transferencia simuladas. Conserva el intento rechazado y permite reintentar. |
| **Comprobantes** | Numeración persistente, historial, impresión térmica de **58/80 mm** y anulación con motivo. |
| **Inventario** | Insumos por receta, mínimos y movimientos; el servidor bloquea la venta sin stock. |
| **Panel** | Ventas, medios de pago, productos más vendidos y alertas de inventario. |
| **Usuarios** | Roles **ADMIN** y **CASHIER** con permisos validados en el servidor. |

**Rosinelda Express** es el extra: historial de pedidos del cliente, QR o recuperación por número en caja y tres columnas de preparación. Una orden web imprime **Orden #**; una venta presencial imprime **Turno #** y no aparece en la cola Express. El número de retiro no sustituye el número del comprobante ni permite consultar un pedido ajeno en la web.

## Arquitectura

**Next.js App Router · React · TypeScript · Tailwind CSS · Turso/libSQL · Drizzle ORM · Vercel · Vercel Blob**

```mermaid
flowchart LR
    Web["Web pública"] --> API["API de Next.js en Vercel"]
    POS["Caja y pedidos Express"] --> API
    Admin["Administración"] --> API
    API --> DB[("Turso / libSQL")]
    API --> Blob[("Vercel Blob privado")]
```

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : autentica
    USERS ||--o{ SALES : opera
    CATEGORIES ||--o{ PRODUCTS : agrupa
    PRODUCTS ||--o{ RECIPE_COMPONENTS : define
    INVENTORY_ITEMS ||--o{ RECIPE_COMPONENTS : aporta
    SALES ||--|{ SALE_LINES : conserva
    SALES ||--o{ PAYMENTS : registra
    SALES ||--o| INVOICES : documenta
    SALES o|--o| EXPRESS_ORDERS : vincula
    INVOICES ||--o| INVOICE_VOIDS : conserva
    INVENTORY_ITEMS ||--o{ INVENTORY_MOVEMENTS : registra
```

Al aprobarse el pago, el servidor cierra la venta, emite el comprobante y registra los movimientos en **una sola transacción**. Un rechazo no cierra la venta ni toca el stock. Una anulación por ADMIN conserva la evidencia y reintegra las cantidades una sola vez. Crear un pedido Express antes de pagar no reserva inventario.

[Arquitectura y contratos](docs/architecture.md) · [Matriz de aceptación](docs/ACCEPTANCE_MATRIX_M12.md) · [Lista de despliegue](docs/DEPLOYMENT_CHECKLIST.md)

## Acceso para el jurado

- **Sin cuenta:** [portada](https://rosinelda-os.vercel.app/) y [catálogo](https://rosinelda-os.vercel.app/catalogo). Prueba el menú lateral y la opción Foto/Video en la ficha de Copa Tropical.
- **JURADO · Administración:** [entrar al panel administrativo](https://rosinelda-os.vercel.app/auth/login). Permite revisar catálogo, inventario, usuarios y panel con un acceso ADMIN habilitado para la evaluación.
- **JURADO2 · Caja y consulta:** [entrar al punto de venta](https://rosinelda-os.vercel.app/pos). Permite probar cobros simulados, pedidos Express y comprobantes con un acceso CASHIER habilitado para la evaluación.

Los accesos autenticados se comparten únicamente por el canal privado autorizado de la organización. El repositorio y el formulario no contienen contraseñas. Si no tienes acceso, puedes consultar el catálogo público y realizar el recorrido local descrito abajo.

<details>
<summary><strong>Instalación y pruebas locales</strong></summary>

Con Node.js y npm instalados, desde la raíz ejecuta `npm ci`. Luego crea una base nueva y desechable en PowerShell:

```powershell
$db = Join-Path $env:TEMP ("rosinelda-" + [guid]::NewGuid().ToString("N") + ".sqlite")
node scripts/db/prepare-local.mjs $db
$env:ROSI_LOCAL_DATABASE_PATH = $db
$env:SESSION_SECRET = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$env:APP_ORIGIN = "http://127.0.0.1:3000"
$env:ROSI_QA_PUBLIC_CATALOG = "1"
npm run dev -- --hostname 127.0.0.1
```

Abre `http://127.0.0.1:3000`. La base local solo se admite fuera de `production` y el seed no importa el catálogo comercial privado.

| Rol local | Usuario ficticio | Contraseña local ficticia |
| --- | --- | --- |
| ADMIN | `admin@example.test` | `RosineldaDemoOnly-2026!` |
| CASHIER | `cajero-a@example.test` | `RosineldaDemoOnly-2026!` |
| CASHIER | `cajero-b@example.test` | `RosineldaDemoOnly-2026!` |

```bash
npm run lint
npm run build
npm run typecheck
npx vitest run
```

El catálogo fuente solo se prueba si está disponible `CATALOG_SOURCE_DIR` con los cuatro JSON autorizados. Consulta `.env.example` para nombres de variables; nunca versionar credenciales. Fuera del modo local desechable, Turso requiere `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN` en el servidor.

</details>

## Marca, IA y límites

- **Marca y Vibe Pack:** logotipo original, medios autorizados para la demostración del torneo y menú lateral animado. No se presenta la demo como tienda oficial; la autorización del torneo no cubre una reutilización comercial. Los originales privados no se publican en Git. Open Sans se distribuye bajo OFL.
- **IA:** ChatGPT ayudó con investigación, diseño y guion; Codex, Copilot y el asistente Vorzus apoyaron implementación, revisión y pruebas. PAILO es un personaje conceptual creado con IA. Las cifras del ensayo de arriba se verificaron en la aplicación, no se generaron.
- **Alcance:** pagos simulados, sin pasarela real ni emisión del SRI. No se publican credenciales, datos personales ni la carta comercial como si estuviera confirmada.
