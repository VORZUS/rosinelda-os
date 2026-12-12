# Lista previa al despliegue

**Estado:** preparación documental únicamente. No hay autorización para conectar Turso, migrar producción, configurar un proyecto Vercel, subir medios ni publicar. No ejecutar esta lista hasta aprobación expresa del propietario y cierre de bloqueos P0.

## 1. Turso: proyecto y acceso

1. El propietario crea una base de datos separada para QA y, en una ventana de release posterior, una base de producción. Selecciona región cercana a usuarios y verifica retención, copias de seguridad y restauración desde la consola oficial vigente.
2. Emite un token de base de datos con privilegio mínimo por entorno; nunca reutiliza el token local, lo imprime en CI ni lo guarda en Git.
3. En QA se conecta solo después de recibir autorización específica para ese entorno y carga datos ficticios. Producción no se conecta durante esta preparación.
4. Configura `TURSO_DATABASE_URL` (`libsql://…`) y `TURSO_AUTH_TOKEN` exclusivamente como variables server-side. La app valida el protocolo y exige ambas variables.

## 2. Migraciones

Valida primero con `node scripts/db/migrate.mjs --database <archivo temporal absoluto>`. El ejecutor aplica versiones en orden, registra checksums y rechaza cambios o huecos del historial. La reconstrucción de tablas de 0003 usa un único flujo libSQL en remoto y verifica referencias antes del commit. El comportamiento del flujo se probó sobre SQLite local. Falta probar el transporte y las restricciones del servicio en Turso QA.

En una ventana futura autorizada, detén escrituras, verifica respaldo restaurable y ejecuta desde una única sesión de mantenimiento con credenciales propias del entorno. Escribe la URL del destino que revisaste en `node scripts/db/migrate.mjs --remote --confirm-target libsql://<base>`. Debe coincidir exactamente con `TURSO_DATABASE_URL`. Comprueba el estado de `schema_migrations`, claves foráneas, triggers y lecturas antes de reanudar escrituras.

Ante un error o desconexión, conserva el estado y consulta el historial y la integridad de la base antes de reintentar. Las versiones anteriores pueden haberse comprometido. Nunca edites el ledger para forzar el avance. Si la integridad es correcta y solo faltan versiones, reintenta con los mismos SQL. Si se requiere revertir, restaura primero el respaldo en un destino aislado y valida historial y datos antes de recuperar el servicio.

## 3. Administrador inicial

Sobre una base migrada y con tabla de usuarios vacía, ejecuta `node scripts/db/bootstrap-admin.mjs --login <identificador> --database <archivo temporal>` para QA local. Para un destino remoto aprobado sustituye `--database <archivo temporal>` por `--remote --confirm-target libsql://<base>`. Utiliza un gestor de secretos para conectar una contraseña aleatoria de 12–128 caracteres a stdin, en UTF-8 y en una sola línea. Usa un valor único por entorno y evita argumentos, variables persistentes y archivos de texto. El CLI almacena scrypt y registra el alta en la misma transacción. Una segunda ejecución falla incluso si el usuario previo fue desactivado. Para cuentas posteriores, usa la gestión autenticada de usuarios.

El seed de QA crea cuentas ficticias conocidas y se usa solo en SQLite desechable. En el futuro destino remoto usa el CLI sobre una base migrada sin seed. Ensaya ambos comandos en Turso QA con autorización antes de usarlos en producción.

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

No preparar release mientras exista P0 BLOCKED, NOT RUN o FAIL; al primer punto de control de Misión 14 hay 10 bloqueados y 3 no ejecutados entre P0. Validar el migrador y el primer administrador con Turso QA antes de uso remoto; ejecutar auditoría de dependencias en red autorizada; confirmar pruebas accesibles/performance y decisión oficial sobre la interacción del Vibe Pack. Antes de cada cambio con autorización, guardar respaldo y versión/hash del artefacto. Para rollback, detener promoción, volver al artefacto anterior, preservar logs de auditoría, restaurar la base solo conforme al procedimiento aprobado y validar stock/facturas; no borrar ni reescribir historial financiero.
