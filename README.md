# ROSINELDA OS

Aplicación web en construcción para La Rosinelda (Ibarra), dentro del VibeThon
2026 de IEEE Computer Society UTN SBC. El alcance previsto reúne web pública,
POS y administración. ROSINELDA OS es un nombre provisional.

## Estado

La aplicación cuenta con Foundation visual, autenticación, catálogo público,
gestión local de catálogo e inventario, checkout y facturación simulados,
dashboard persistente y gestión de anuncios/promociones. Las ventas son
exclusivamente simuladas. La conexión a Turso de producción no forma parte de
estas instrucciones.

La interfaz usa la paleta oficial indicada por el organizador para la Misión
11, el SVG original servido desde `public/brand/rosinelda-logo-color.svg` y
Open Sans con fallback sans del sistema. El OTF comercial Myriad Pro no se
distribuye porque no se confirmó licencia web. El concepto «De la paila a la
copa» se conserva.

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
Open Sans se distribuye con su licencia OFL.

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

### Verificar propagación de precios en QA

Con la SQLite desechable preparada, establece `ROSI_QA_PUBLIC_CATALOG=1` antes de iniciar `npm run dev -- --hostname 127.0.0.1`. En `/catalogo` abre la ficha desde el enlace de Copa QA Azul. La ficha muestra la etiqueta de demostración y el precio ficticio. El modo requiere desarrollo y ruta a la base desechable. Consulta el [procedimiento de mantenimiento e inicialización](docs/DEPLOYMENT_CHECKLIST.md) para migrar una base vacía y crear su primer administrador.

### Candidato local de Misión 14

Para QA usa una SQLite desechable y el seed descrito arriba. Las imágenes privadas aprobadas pueden asociarse por ID desde la administración. Cuando se habilita `ROSI_BLOB_PUBLIC_MEDIA=1`, catálogo y POS usan la ruta de la aplicación. El proveedor real y la publicación quedan sujetos al ensayo y permisos descritos en el [checklist](docs/DEPLOYMENT_CHECKLIST.md). La [matriz de aceptación](docs/ACCEPTANCE_MATRIX_M12.md) distingue evidencia de integración, HTTP y navegador.

### Verificación y entrega

El candidato local incluye la demostración simulada y una factura imprimible. La matriz registra 56 de 68 criterios aprobados, incluidos 42 de 50 P0. Consulta el [checklist único](docs/DEPLOYMENT_CHECKLIST.md) y la [evidencia de cierre](docs/RELEASE_HARDENING.md) para reproducir el escenario y gestionar la entrega autorizada.

### Operación Omega

La verificación local registró 56/68 criterios aprobados, incluidos 42/50 P0. El registro de vacíos y fallos recuperables se reproduce con el adaptador local descrito en [Release hardening](docs/RELEASE_HARDENING.md). El [checklist único](docs/DEPLOYMENT_CHECKLIST.md) contiene el orden de ejecución para autorizar publicación, migrar, registrar imágenes privadas y validar la entrega. El guion maestro de 3:45 se conserva en la documentación local del concurso.

### Candidato público sin recursos privados

La portada usa composición CSS e iconografía incluida en Lucide. Las fichas
mantienen un estado legible sin foto. El mecanismo existente de Blob privado
solo sirve imágenes aprobadas y asociadas a un producto activo. El índice
local de fotos y videos queda vacío en esta rama. El logotipo y el catálogo
comercial originales permanecen en el proyecto privado. Los ejemplos con
prefijo demo del JSON se usan para validar contratos, no se cargan como oferta
comercial. El seed QA local suministra POS, inventario, usuarios y catálogo
ficticios para la demostración.
