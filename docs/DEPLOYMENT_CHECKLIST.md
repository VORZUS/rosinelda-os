# Lista previa al despliegue

**Estado:** preparación documental únicamente. No hay autorización para conectar Turso, migrar producción, configurar un proyecto Vercel, subir medios ni publicar. No ejecutar esta lista hasta aprobación expresa del propietario y cierre de bloqueos P0.

## 1. Turso: proyecto y acceso

1. El propietario crea una base de datos separada para QA y, en una ventana de release posterior, una base de producción. Selecciona región cercana a usuarios y verifica retención, copias de seguridad y restauración desde la consola oficial vigente.
2. Emite un token de base de datos con privilegio mínimo por entorno; nunca reutiliza el token local, lo imprime en CI ni lo guarda en Git.
3. En QA se conecta solo después de recibir autorización específica para ese entorno y carga datos ficticios. Producción no se conecta durante esta preparación.
4. Configura `TURSO_DATABASE_URL` (`libsql://…`) y `TURSO_AUTH_TOKEN` exclusivamente como variables server-side. La app valida el protocolo y exige ambas variables.

## 2. Migraciones: bloqueo técnico actual

El migrador disponible es local: `scripts/db/prepare-local.mjs` aplica migraciones a SQLite temporal, carga usuarios de prueba e importa el catálogo; `scripts/migrate-local.mjs` también exige una ruta absoluta de archivo local. **Ninguno es un migrador remoto de Turso. No ejecutar estos scripts contra producción ni cambiar su destino.**

Antes de cualquier base remota, implementar y revisar por separado un migrador compatible con Turso/libSQL que incluya checksum/versiones, serialización de migración, fallo/rollback documentado, validación de foreign keys/triggers y registro de versiones. Validarlo con una base QA desechable y respaldo restaurable. En una futura ventana aprobada: tomar respaldo, revisar diff/versión pendiente, ejecutar migraciones una sola vez con identidad restringida, confirmar `schema_migrations`, restricciones, triggers y lectura/escritura de QA; luego repetir producción solo con aprobación explícita y procedimiento de rollback probado. No ejecutar seed ni importar Catalog Data en producción.

## 3. Administrador inicial

Las credenciales `admin@example.test` / `RosineldaDemoOnly-2026!` y `scripts/db/prepare-local.mjs` son exclusivamente QA. No existe un flujo de bootstrap de primer administrador seguro listo para producción. Antes del release se debe implementar y auditar un bootstrap de un solo uso, de alcance limitado, con secreto aleatorio de corta duración entregado fuera de banda, consumo transaccional, evento de auditoría y desactivación automática. El propietario establece una contraseña única mediante canal seguro y valida MFA si se adopta; la contraseña nunca debe quedar en una captura, log o documento. No reutilizar contraseñas de demo.

## 4. Variables por entorno

En configuración server-side de Vercel, separada para Preview y Production:

| Variable | Uso | Regla |
|---|---|---|
| `TURSO_DATABASE_URL` | URL libSQL de la base del entorno | Sin exponer al cliente; nunca apuntar un Preview a la base de producción. |
| `TURSO_AUTH_TOKEN` | Acceso a esa base | Token mínimo, rotación y alcance por entorno. |
| `SESSION_SECRET` | Firmar/verificar sesiones | Generar aleatorio de al menos 32 bytes con gestor de secretos; jamás derivarlo de una contraseña o guardarlo en Git. |
| `APP_ORIGIN` | Validación de origen CSRF | Origen HTTPS canónico exacto, sin ruta, distinto por entorno. |
| `NEXT_PUBLIC_SITE_URL` | Metadata, robots y sitemap | URL pública canónica por entorno; no es secreto. |
| `BLOB_READ_WRITE_TOKEN` | No consumido actualmente por la aplicación | No configurarlo hasta que el propietario apruebe el alcance, exista integración revisada y se necesite almacenamiento. |

`.env.example` contiene nombres vacíos. No pegar valores reales en consola compartida, documentación ni tickets.

## 5. Vercel: solo cuando se autorice

1. Confirmar por escrito repositorio, rama, dominio, cuenta propietaria, responsable de release, datos permitidos y plan de reversa.
2. Crear/seleccionar el proyecto desde la cuenta del propietario; establecer raíz de proyecto `aplicacion`, framework Next.js y comandos `npm run build` / `npm run start` (Vercel usa el adaptador Next.js gestionado; validar la configuración vigente antes de crear).
3. Configurar las variables de Preview y Production por separado; activar Production solo tras QA. Mantener `ROSI_LOCAL_DATABASE_PATH` y `ROSI_CONTEST_MEDIA_LOCAL_PREVIEW` ausentes en producción.
4. Crear primero una Preview aislada con base Turso QA, usuarios ficticios y medios sintéticos o expresamente aprobados para esa Preview. Revisar protección de Preview, logs sin secretos y rutas sensibles.
5. Ejecutar Vitest, lint, typecheck, build y pruebas HTTP autenticadas en Preview autorizada; no llamar a pagos reales ni servicios externos prohibidos.
6. Solicitar decisión final del propietario sobre dominio, datos, medios y despliegue. Sin aprobación no promover a Production. Mantener el release reversible y comprobar login, roles, dashboard, factura, stock, logout y errores después de promover.

## 6. Multimedia y licencias

El permiso recibido cubre fotos/videos optimizados para el contexto del concurso. Hoy se sirven solo como preview local usando asociaciones de `documentacion/media-manifest.json`; derivados fuera de Git y videos bajo demanda. Antes de cualquier Vercel o publicación permanente, solicitar al propietario alcance escrito de destino, retención y publicación comercial. No subir originales ni derivados a Blob en esta fase. Una integración futura debe mapear IDs aprobados a almacenamiento privado, controlar acceso/caché, soportar rangos de video y fallbacks, medir cuota y conservar procedencia. No incluir `MyriadPro-Bold.otf`; usar Open Sans hasta confirmar licencia web.

## 7. Condiciones de salida y rollback

No preparar release mientras exista P0 BLOCKED, NOT RUN o FAIL; al cierre de Misión 13 hay 10 bloqueados, 4 no ejecutados y 1 fallido entre P0. Completar el migrador remoto y el administrador inicial seguro; ejecutar auditoría de dependencias en red autorizada; confirmar pruebas accesibles/performance y decisión oficial sobre la interacción del Vibe Pack. Antes de cada cambio con autorización, guardar respaldo y versión/hash del artefacto. Para rollback, detener promoción, volver al artefacto anterior, preservar logs de auditoría, restaurar la base solo conforme al procedimiento aprobado y validar stock/facturas; no borrar ni reescribir historial financiero.
