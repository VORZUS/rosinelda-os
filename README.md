# ROSINELDA OS

Aplicación web en construcción para La Rosinelda (Ibarra), dentro del VibeThon
2026 de IEEE Computer Society UTN SBC. El alcance previsto reúne web pública,
POS y administración. ROSINELDA OS es un nombre provisional.

## Estado

La fase Foundation conserva el proyecto Next.js existente y define arquitectura,
contratos y criterios de aceptación. Los módulos comerciales, la autenticación,
la base de datos y las integraciones aún no están implementados. No se conectan
servicios externos ni se publican datos o recursos en esta fase.

## Stack y comandos

- Next.js App Router, React, TypeScript y Tailwind CSS.
- npm para dependencias.
- Turso/libSQL y Drizzle ORM están previstos para la persistencia; todavía no hay
  conexión ni migraciones.
- `npm run dev`: servidor local.
- `npm run lint`: ESLint.
- `npm run typecheck`: comprobación TypeScript.
- `npm run build`: compilación de producción.

Configura las variables exclusivamente en el entorno servidor. `.env.example`
contiene nombres vacíos, no credenciales. No compartas archivos `.env*` reales.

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
