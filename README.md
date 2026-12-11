# ROSINELDA OS

Aplicación web en construcción para La Rosinelda (Ibarra), dentro del VibeThon
2026 de IEEE Computer Society UTN SBC. El alcance previsto reúne web pública,
POS y administración. ROSINELDA OS es un nombre provisional.

## Estado

La aplicación cuenta con Foundation visual, experiencia pública preparada con
datos documentados, núcleo de base de datos local y autenticación en desarrollo.
Las operaciones comerciales y la conexión a Turso de producción aún no están
implementadas ni autorizadas.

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

No usar precios, recetas, stock, horarios, contacto ni colores del Vibe Pack como
datos reales hasta que una fuente oficial los confirme. Los datos comerciales de
demostración deberán identificarse como tales y cargarse desde la base de datos.
Las fotografías originales, manuales privados y fuentes no autorizadas no deben
versionarse; usar únicamente derivados web oficiales y autorizados cuando se
apruebe su incorporación.
