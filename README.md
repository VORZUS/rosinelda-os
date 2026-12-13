# ROSINELDA OS

Sitio público, POS y administración para La Rosinelda (Ibarra), presentado en VibeThon 2026. [Producción](https://rosinelda-os.vercel.app/) utiliza datos de demostración y pagos simulados.

## Stack y comandos

- Next.js App Router, React, TypeScript y Tailwind CSS.
- npm para dependencias.
- Turso/libSQL, Drizzle ORM y migraciones SQL versionadas para persistencia.
- `npm run dev`: servidor local.
- `npm run lint`: ESLint.
- `npm run typecheck`: comprobación TypeScript.
- `npm run build`: compilación de producción.
- `npx vitest run`: pruebas automatizadas.

Configura las variables exclusivamente en el entorno servidor. `.env.example`
contiene nombres vacíos, no credenciales. No compartas archivos `.env*` reales.
`NEXT_PUBLIC_SITE_URL` es una URL pública, no un secreto; complétala solo cuando
el dominio canónico esté confirmado. En local, metadata y sitemap usan
`http://localhost:3000`.

### Identidad y medios

El logotipo, las variantes WebP, los pósteres y los videos del Drive oficial
se sirven desde Vercel Blob privado mediante rutas de la aplicación. Su uso
está autorizado para VibeThon 2026. Los archivos de marca y originales se
conservan fuera de Git. El menú lateral animado es la interacción confirmada.
Open Sans se distribuye con su licencia OFL. PAILO es un personaje conceptual creado para el proyecto. Su clip promocional se generó con IA y se sirve desde Blob privado.

Para comparar Cobre & Rosa en desarrollo, inicia Next en loopback con
`ROSI_CONTEST_MEDIA_LOCAL_PREVIEW=1`. Las variantes de catálogo se leen del
índice privado de `../recursos/media-optimized`. Si tienes la copia optimizada
y aprobada del video, apunta `ROSI_LOCAL_PAILO_PATH` a ese MP4 antes de arrancar.
El servidor verifica el tamaño y el SHA-256 del logotipo y de PAILO. Chrome
permite la reproducción automática silenciada según sus preferencias de
movimiento y ahorro de datos. El botón de reproducción manual sigue disponible.

La prueba del catálogo fuente se omite si falta `CATALOG_SOURCE_DIR`, porque
usa cuatro JSON privados. En el workspace con acceso autorizado, asigna a
esa variable la ruta de `../documentacion/catalog-data` antes de ejecutar Vitest.

En **Configuración comercial → Apariencia y temporadas**, ADMIN puede guardar un
tema, configurar campañas o volver a Cobre & Rosa. Se usa la migración aditiva
`0004`. Las fechas son inclusivas en Guayaquil. Si coinciden campañas, gana la
mayor prioridad y después la fecha de inicio más reciente. La preferencia del
visitante afecta únicamente a su navegador.

**Rosinelda Express** aplica la migración aditiva `0005` y arranca apagado.
ADMIN controla la activación y el vencimiento desde Configuración comercial.
En el catálogo se genera un pedido y un QR con su código. El cliente puede
consultarlo en `/pedido`. En POS, recupera el código de forma manual o mediante
un lector QR que funcione como teclado. El cobro simulado usa la venta existente.
Un pago rechazado queda vinculado a la misma venta para reintentar. Una factura
aprobada habilita el turno, que caja puede avanzar hasta entregado. Anular la
factura cancela el turno. Crear el pedido web no reserva stock.

[Producción](https://rosinelda-os.vercel.app/) identifica los precios, recetas,
existencias y cobros de demostración. Los datos de contacto publicados citan
el directorio turístico municipal.

### Ejecutar con base local desechable (PowerShell)

Desde la raíz del repositorio, crea y prepara un archivo nuevo bajo `$env:TEMP`.
El script aplica migraciones y carga únicamente datos ficticios claramente rotulados. El catálogo comercial privado no se importa:

```powershell
$db = Join-Path $env:TEMP ("rosinelda-" + [guid]::NewGuid().ToString("N") + ".sqlite")
node scripts/db/prepare-local.mjs $db
$env:ROSI_LOCAL_DATABASE_PATH = $db
$env:SESSION_SECRET = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
$env:APP_ORIGIN = "http://127.0.0.1:3000"
$env:ROSI_QA_PUBLIC_CATALOG = "1"
npm run dev -- --hostname 127.0.0.1
```

La aplicación local queda en `http://127.0.0.1:3000`. Usa ese origen en el navegador para este ejemplo. El cliente de servidor
acepta esta base desechable solo fuera del entorno `production`; cuando la
variable no está configurada, el modo remoto requiere `TURSO_DATABASE_URL` y
`TURSO_AUTH_TOKEN`. No configures valores de producción para estas pruebas.
Los productos importados conservan precios, recetas e imágenes pendientes como
`null`; los precios de los seis productos QA son ficticios y están marcados como
demostración. El seed se limita a esta base local.

## Acceso ficticio de demostración

El seed local crea solo identidades reservadas para pruebas:

| Rol | Usuario ficticio | Contraseña ficticia |
|---|---|---|
| ADMIN | `admin@example.test` | `RosineldaDemoOnly-2026!` |
| CASHIER | `cajero-a@example.test` | `RosineldaDemoOnly-2026!` |
| CASHIER | `cajero-b@example.test` | `RosineldaDemoOnly-2026!` |

Estas credenciales son exclusivamente para bases locales desechables o QA
aislada; no son cuentas reales y nunca deben usarse en producción. La primera
siembra hashea la contraseña con scrypt; volver a ejecutar el seed no cambia
contraseñas existentes.

En [producción](https://rosinelda-os.vercel.app/auth/login), el usuario ficticio
`jurado-demo` es CASHIER. La contraseña se entrega al jurado por el canal
privado de la organización. Puede operar caja y consultar sus comprobantes.
La evaluación de ADMIN se muestra en el recorrido de demostración. Las cuentas
locales de la tabla permiten probar ambos roles en una base propia.

## Inteligencia artificial y mapa de datos

Se utilizó Codex para implementar cambios, revisar el código, ejecutar pruebas
y preparar el despliegue. Consulta el [mapa de las tablas, sus relaciones y la
transacción de venta](docs/architecture.md#resumen-de-entrega).

## Diseño y alcance

Consulta [la arquitectura propuesta, los contratos y los casos de aceptación](docs/architecture.md).
Incluye el diseño preliminar de datos y los límites que deben respetarse al
implementar los ocho módulos obligatorios.

Rutas funcionales locales: `/admin` (dashboard), `/admin/catalog`,
`/admin/inventory`, `/admin/settings` (IVA), `/admin/public-content`, `/pos`,
`/invoices` y `/invoices/[invoiceId]`.
El catálogo público `/catalogo`, la portada y el POS consumen datos
persistidos; el POS solo consulta artículos con precio, categoría activa,
receta y stock. El servidor calcula nuevamente precios, descuento, IVA y total.
Los métodos de pago son exclusivamente simulados; no ingreses información
bancaria ni datos personales reales. Las facturas se pueden consultar,
imprimir y anular con motivo; la anulación requiere ADMIN y revierte los
movimientos de stock una sola vez. Las mutaciones requieren CSRF e idempotencia
cuando corresponda.

Escenarios de QA simulados: tarjeta `sim_approved` / `sim_rejected`;
transferencia `SIM-OK0001` (aprobación si la referencia sigue disponible) o
`SIM-NO0001` (rechazo). El efectivo se expresa en centavos enteros por API.
El catálogo de demostración no es la carta comercial real. Los intentos
rechazados se guardan y no descuentan inventario.

El dashboard filtra por fecha comercial de `America/Guayaquil`, consulta
facturas y pagos aprobados, excluye anulaciones de ingresos y productos
vendidos, y muestra el estado de anulaciones por separado. Las alertas usan el
stock actual frente al mínimo persistido. Promociones y anuncio público se
guardan en `promotions`, `site_pages` y `site_page_blocks`; solo se muestran
contenidos publicados y vigentes.

No usar precios, recetas, stock, horarios, contacto ni colores del Vibe Pack como
datos reales hasta que una fuente oficial los confirme. Los datos comerciales de
demostración deberán identificarse como tales y cargarse desde la base de datos.
Las fotografías originales, manuales privados y fuentes no autorizadas no deben
versionarse. Los derivados generados para el preview autorizado del concurso
residen localmente fuera del repositorio; su autorización no cubre publicación
comercial ni almacenamiento remoto.

## Recorrido del jurado

1. Abre la portada y el catálogo públicos. Prueba el menú lateral y Foto/Video en la ficha de Copa Tropical.
2. Entra al POS como `jurado-demo` con la contraseña entregada por el canal privado. Agrega dos Copas Rosinelda, aplica 16,67 % de descuento y prueba una tarjeta simulada rechazada. Reintenta en efectivo con $10,00. Comprueba el total de $5,75, el vuelto de $4,25 y la factura.
3. El pitch muestra las vistas ADMIN, el historial y la restitución de existencias. Para probar ADMIN directamente, usa una base desechable con las credenciales locales de este README. El dashboard destaca el producto más vendido según facturas no anuladas y calcula cuánto falta para el mínimo de inventario.

## Entidades y venta

```mermaid
erDiagram
    users ||--o{ sessions : autentica
    categories ||--o{ products : agrupa
    media_assets o|--o{ products : ilustra
    products ||--o{ recipe_components : define
    inventory_items ||--o{ recipe_components : aporta
    inventory_items ||--o{ inventory_movements : registra
    users ||--o{ sales : opera
    sales ||--|{ sale_lines : conserva
    sales ||--o{ payments : intenta
    sales ||--o| invoices : documenta
    invoices ||--o| invoice_voids : registra
```

El servidor valida sesión, precio, IVA, idempotencia y existencias. Un pago aprobado cierra la venta con factura y movimientos en una sola transacción. Un rechazo conserva el pedido para reintentar. Una anulación autorizada conserva el comprobante y repone el stock.
