# ROSINELDA OS

Aplicación web en construcción para La Rosinelda (Ibarra), dentro del VibeThon
2026 de IEEE Computer Society UTN SBC. El alcance previsto reúne web pública,
POS y administración. ROSINELDA OS es un nombre provisional.

## Estado

La aplicación cuenta con Foundation visual, autenticación, catálogo público y
gestión local de catálogo e inventario. El checkout, facturación y dashboard
persistente siguen pendientes. La conexión a Turso de producción no forma parte
de estas instrucciones.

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

### Ejecutar con base local desechable (PowerShell)

Desde la raíz del repositorio, crea y prepara un archivo nuevo bajo `$env:TEMP`.
El script aplica migraciones, carga fixtures sintéticos y después importa el
snapshot documentado (`src/data/catalog.json`) de forma idempotente:

```powershell
$db = Join-Path $env:TEMP ("rosinelda-" + [guid]::NewGuid().ToString("N") + ".sqlite")
node scripts/db/prepare-local.mjs $db
$env:ROSI_LOCAL_DATABASE_PATH = $db
$env:SESSION_SECRET = [guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
npm run dev
```

La aplicación local queda en `http://localhost:3000`. El cliente de servidor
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

## Diseño y alcance

Consulta [la arquitectura propuesta, los contratos y los casos de aceptación](docs/architecture.md).
Incluye el diseño preliminar de datos y los límites que deben respetarse al
implementar los ocho módulos obligatorios.

Rutas de administración disponibles: `/admin/catalog` y `/admin/inventory`.
El catálogo público `/catalogo`, la portada y el POS consumen datos persistidos;
el POS solo consulta artículos con precio, categoría activa, receta y stock.
Las mutaciones administrativas usan sesiones con rol ADMIN y protección CSRF.

No usar precios, recetas, stock, horarios, contacto ni colores del Vibe Pack como
datos reales hasta que una fuente oficial los confirme. Los datos comerciales de
demostración deberán identificarse como tales y cargarse desde la base de datos.
Las fotografías originales, manuales privados y fuentes no autorizadas no deben
versionarse; usar únicamente derivados web oficiales y autorizados cuando se
apruebe su incorporación.
