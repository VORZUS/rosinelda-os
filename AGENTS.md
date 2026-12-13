# ROSINELDA OS — instrucciones del proyecto

## 1. Objetivo y fuentes
Construir una sola aplicación web responsiva para La Rosinelda (Ibarra), para el VibeThon 2026 de IEEE Computer Society UTN SBC. El producto combina sitio público, caja POS y administración. El nombre ROSINELDA OS es provisional. Las bases oficiales prevalecen sobre este documento; ninguna propuesta opcional sustituye un requisito obligatorio.

Recursos locales (fuera del repositorio): `../recursos/` y `../documentacion/`. Usar fotografías oficiales, no sustituirlas por imágenes inventadas. No subir originales pesados, fuentes tipográficas ni manuales privados al repositorio sin autorización/licencia. Ignorar archivos `._*` de macOS; comprobar duplicados por hash. Preparar copias web optimizadas y subirlas a Vercel Blob cuando se autorice. Mantener originales intactos.

El manual de marca y la identidad del Vibe Pack no son necesariamente lo mismo. Quedan pendientes el SVG oficial, los tres HEX y la interacción obligatoria del Vibe Pack; no inventarlos. Usar tokens CSS semánticos y placeholders explícitamente provisionales hasta confirmarlos. Eslogan del manual: «El placer de saborear». No atribuir al negocio precios, recetas, horarios o datos de contacto sin una fuente confirmada.

## 2. Stack y límites
- Next.js App Router, TypeScript, Tailwind CSS, npm. Proyecto existente: no reinicializarlo.
- Turso/libSQL obligatorio, Drizzle ORM y migraciones SQL versionadas (no reintroducir drizzle-kit sin justificar y revisar auditoría).
- Vercel para backend y despliegue, Vercel Blob para imágenes. Repositorio público GitHub con commits reales progresivos.
- Usar dependencias existentes (Zod, JOSE, Lucide, Motion, Recharts, Vitest) cuando aporten valor. No instalar paquetes innecesarios ni usar `--force` / `--legacy-peer-deps` para esconder conflictos.
- No APIs externas en la aplicación final; pagos y facturas simulados, sin SRI ni pasarelas reales. Los datos comerciales de prueba no deben confundirse con información real.
- Secretos únicamente en entorno servidor (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BLOB_READ_WRITE_TOKEN`, `SESSION_SECRET`); ejemplos sin valores reales. No leer ni imprimir credenciales, ni enviar secretos a agentes o repositorios. No contratar servicios ni publicar sin autorización del propietario.

## 3. Módulos obligatorios y aceptación
| Módulo | Aceptación mínima |
|---|---|
| Catálogo | Alta, edición, desactivación, categoría, imagen y precio; cambios visibles en POS y catálogo público. Incluye sabores, conos, copas, toppings y bebidas. |
| POS | Pedido, cantidades, descuentos, subtotal, IVA y total calculados en servidor. |
| Pagos | Efectivo con vuelto, tarjeta simulada con regla determinista aprobada/rechazada y transferencia con referencia; persistir cada intento, incluido rechazo. |
| Facturación | Número secuencial único, consumidor final/cliente ficticio, detalle, impuestos, forma de pago; consultar, imprimir, anular con motivo y reintegrar stock una sola vez. |
| Inventario | Insumos, stock mínimo, ingresos, salidas, recetas por producto, historial y bloqueo si no hay stock. |
| Dashboard | Ventas del día, productos más vendidos, stock bajo, totales por medio de pago calculados desde datos persistentes. |
| Usuarios | Inicio de sesión y roles ADMIN y CASHIER; autorización en servidor para cada operación; cajero vende y consulta, no administra catálogo, precios o inventario. |
| Web pública | Presentación, catálogo, promociones y contacto, sin login; cambios del panel reflejados en web. |

IVA configurable, 15% por defecto según bases. Moneda USD: dinero en centavos enteros, tasas en puntos base y política de redondeo explícita y probada. Cantidades de insumos en unidades base enteras (g/ml/unidad) con recetas verificables. Zona horaria America/Guayaquil para informes del día.

## 4. Diseño técnico propuesto
- `src/app/`: rutas públicas, login, POS, administración y API Route Handlers.
- `src/components/`: componentes compartidos y por dominio; accesibilidad, teclado, pantallas móviles, escritorio y tablet.
- `src/server/`: acceso a datos, autorización, validación y servicios de negocio; nunca importar en cliente.
- `src/lib/`: utilidades puras, dinero, tipos/contratos compartidos sin secretos.
- `db/migrations/`: SQL numerado; `scripts/`: migración/seed reproducible; `tests/`: Vitest. El esquema final y contratos se aprueban antes de implementar módulos dependientes.

Entidades candidatas: users, sessions (si se usan sesiones persistentes), settings, categories, products, ingredients, recipes/recipe_items, orders/order_items, payment_attempts, invoices/invoice_items o snapshots equivalentes, invoice_sequence, inventory_movements, promotions, audit_events. Definir claves foráneas, índices, restricciones y estados válidos; evitar duplicación innecesaria. Guardar snapshots de precio, impuesto y receta efectiva para que cambios posteriores no alteren ventas ni reversos históricos.

### Venta y anulación
- El servidor valida usuario, productos activos, precios actuales, cantidades, descuento, IVA, pago y stock. No confiar en totales enviados por cliente.
- Usar transacción de escritura Turso que garantice atomicidad de venta aprobada, pago aprobado, factura y movimientos de inventario. Descontar stock con condiciones de suficiencia; evitar números de factura repetidos con restricción UNIQUE y secuencia transaccional. No asumir que una lectura previa evita concurrencia.
- Los rechazos de pago deben quedar registrados sin cerrar la venta ni descontar stock; diseñar un pedido/borrador o intento asociado y persistirlo fuera de la transacción de cierre cuando corresponda. Si falla el cierre, no persistir un pago aprobado huérfano. Diferenciar rechazo de fallo técnico.
- Idempotencia para reintentos de checkout y anulación. Anulación en transacción, motivo obligatorio, conservar comprobante e historial; revertir exactamente los movimientos originales una sola vez. No borrar ventas históricas.
- Validación de entradas, errores claros, estados de carga, cookies HttpOnly/SameSite/Secure en producción, contraseñas hasheadas con una implementación adecuada y rate limiting donde corresponda. No datos de tarjeta reales.

## 5. Datos y medios
Catálogo identificado por nombres de recursos: Copa Rosinelda, Copa Tropical, Copa Amor, Copa Mix, Copa Payaso, Banana Split, Fresas con crema, Duraznos con crema, Ensalada de frutas, Copa Frisky, Frozen de sabores, Granizados de sabores, Granizado natural, Helados de palo, Sánduches, Crepes, Waffles, Desayunos, Affogato, Latte frío y Mocaccino. No es una lista exhaustiva de la carta real. Affogato tiene fotografía y Mocaccino video según inventario; comprobar antes de publicar. Añadir los tipos de producto requeridos por bases aunque no estén en el inventario multimedia. Precios/recetas/stock de demostración claramente etiquetados y cargados mediante seed a la base; no hardcodearlos en pantallas. Incluir usuarios de demo y credenciales ficticias en README, nunca credenciales de infraestructura.

## 6. Orden y coordinación
1. Foundation: comprobar npm audit/lint/build, documentar estado, arquitectura, contratos, diseño inicial del esquema y casos de aceptación.
2. Backend: migraciones, seed, autenticación/roles, catálogo, inventario; después checkout, pagos, facturas, reversos y dashboard.
3. Frontend: sitio público, administración, caja; consumir contratos reales. No vender datos ficticios de UI como integración terminada.
4. Integración, pruebas y despliegue. Solo después, extras (constructor de helados, pantalla de cocina, fidelización, QR de demostración u otros) si hay tiempo y no ponen en riesgo el filtro.
5. Pitch de 2:00 a 4:00 en YouTube (público/no listado), grabado sobre producción: problema, frontend PC/móvil, backend y mapa DB, venta completa y uso de IA. README con stack, IA, ERD, prueba y credenciales demo. Verificar accesibilidad de los tres enlaces y enviar antes del cierre.

Johnny aprueba decisiones, operaciones externas y entregas. Dot Vorzus gestiona infraestructura autorizada. Copilot (Fusion Standard) implementa y prueba. Codex de terceros (Astra solicitado, no verificado) puede revisar arquitectura y código no sensible; mantenerlo en solo lectura hasta resolver aislamiento, sin acceso a credenciales ni al repositorio autenticado. No ejecutar dos agentes escritores en el mismo árbol simultáneamente; si se usan en paralelo, ramas y worktrees separados, contratos comunes, revisión humana de diffs y merges. Commits incrementales auténticos; no falsificar tiempos. No sobrescribir cambios existentes ni hacer push sin autorización.

## 7. Pruebas mínimas y definición de terminado
- Cálculo en centavos: redondeos, descuentos, IVA configurable, efectivo insuficiente/vuelto.
- Pago aprobado/rechazado; rollback al fallar factura/stock/pago; sin stock y ventas concurrentes; idempotencia; numeración única; anulación y doble anulación.
- Autorización ADMIN/CASHIER y rutas protegidas. Catálogo/promociones actualizados en POS y web pública; dashboard conciliado con ventas/pagos válidos.
- UI móvil/desktop/tablet, teclado, contraste, errores, carga y estados vacíos.
- Ejecutar lint, comprobación de tipos, tests, build y audit; reportar fallos reales, no inventar resultados. Revisar dependencias de producción antes del despliegue.
- Al terminar cada tarea: archivos modificados, comandos y resultados, decisiones, riesgos, pendientes y propuesta de commit. No declarar un módulo terminado sin evidencia.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
