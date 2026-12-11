# Foundation: arquitectura y criterios

Este documento describe una arquitectura objetivo, no una afirmación de que los
módulos ya estén construidos. Se preserva el Next.js App Router existente. El
esquema SQL definitivo y los contratos deberán aprobarse antes de implementar
servicios dependientes.

## Estado inicial

El repositorio contiene el esqueleto de Next.js 16, React 19, TypeScript y
Tailwind CSS. La aplicación tiene únicamente la ruta inicial, layout y estilos
de `src/app/`; no existen todavía API Route Handlers, autenticación, modelos,
migraciones, seed ni pruebas de dominio. El catálogo, los precios y las
operaciones comerciales no deben simularse como integración terminada.

## Estructura objetivo

```text
src/
  app/
    (public)/                 web pública y catálogo sin login
    (auth)/login/             inicio y cierre de sesión
    (pos)/                    caja
    (admin)/                  dashboard, catálogo, inventario y usuarios
    api/v1/                   Route Handlers HTTP, adaptadores delgados
  components/
    ui/                       componentes accesibles compartidos
    catalog/ pos/ admin/      componentes de dominio
  server/
    auth/                     sesión, hash y autorización por rol
    db/                       cliente libSQL, schema y transacciones
    repositories/             persistencia por agregado
    services/                 reglas y casos de uso
    validation/               esquemas de entrada y validación
  lib/
    contracts/                tipos compartidos de requests/responses
    money/                    aritmética pura en centavos y puntos base
    errors/                   errores de dominio y formato HTTP
db/
  migrations/                 SQL numerado y versionado
scripts/                       migración y seed reproducibles
tests/
  unit/                        dinero y reglas puras
  integration/                 persistencia, transacciones y permisos
docs/                          arquitectura, decisiones y evidencia
```

`src/server/**` solo se importa desde código de servidor. Los componentes de
cliente no acceden directamente a libSQL, tokens ni servicios de dominio
privilegiados. Los Route Handlers validan la petición, resuelven sesión y rol,
invocan un caso de uso y traducen el resultado a HTTP; no duplican reglas de
negocio.

## Contratos frontend/backend propuestos

Los siguientes contratos son una línea base para discusión, no endpoints
implementados. El frontend consume JSON de la API propia bajo `/api/v1`; la capa
de servidor es la autoridad para permisos, precios, impuestos, pago y stock.

### Convenciones

- IDs opacos como strings; cantidades de venta como enteros positivos.
- Dinero en centavos USD enteros (`priceCents`, `subtotalCents`,
  `taxCents`, `totalCents`); tasas en puntos base (`taxRateBps`). No usar
  `float` para dinero.
- Fechas de API en ISO 8601. Los informes del día usan
  `America/Guayaquil`.
- Requests validados en servidor con esquemas compartidos/versionados; rechazar
  campos no admitidos y totales calculados por el cliente.
- Respuesta de éxito: `{ "data": ... }`. Error estable:
  `{ "error": { "code": "...", "message": "...", "details"?: ... } }`.
  No devolver secretos, trazas ni datos sensibles.
- Operaciones de checkout y anulación aceptan una clave de idempotencia. Repetir
  una petición no debe duplicar venta, factura, pago ni movimientos.
- Autenticación mediante cookie de sesión `HttpOnly`, `SameSite` y `Secure` en
  producción. El backend vuelve a comprobar ADMIN/CASHIER en cada operación.

### Operaciones previstas

| Operación | Contrato funcional |
|---|---|
| `GET /api/v1/catalog/products` | Productos activos y categorías que el POS/web pueden mostrar; incluye precio vigente en centavos e imagen autorizada. |
| `POST /api/v1/admin/products` y `PATCH /api/v1/admin/products/{id}` | Alta/edición/desactivación, categoría, imagen y precio; solo ADMIN. |
| `POST /api/v1/checkout` | Recibe líneas `{ productId, quantity }`, descuento solicitado, método de pago y datos propios de ese método. No acepta subtotal, IVA o total como autoridad. El servidor relee precios, configura impuestos y verifica stock. |
| `GET /api/v1/invoices` y `GET /api/v1/invoices/{id}` | Consulta autorizada de comprobantes con snapshots, detalle, impuestos y pago; permite imprimir una vista del comprobante. |
| `POST /api/v1/invoices/{id}/void` | Motivo obligatorio e idempotencia. Conserva el comprobante, registra la anulación y revierte movimientos originales una sola vez. |
| `GET /api/v1/inventory` y `POST /api/v1/inventory/movements` | Consulta de insumos/historial y registro de ingresos/salidas; ADMIN para ajustes. No permite stock insuficiente. |
| `GET /api/v1/dashboard` | Resumen persistido de ventas del día, productos vendidos, alertas de stock y totales por medio de pago. |
| `POST /api/v1/auth/session` y `DELETE /api/v1/auth/session` | Inicio/cierre de sesión; contraseña verificada con hash, respuesta sin credenciales. |
| `GET /api/v1/promotions` | Promociones publicadas para la web pública; los cambios del panel deben reflejarse en catálogo/POS según su vigencia. |

El rechazo de un pago es un resultado de negocio persistido: informa el intento
fallido, no cierra la venta ni descuenta inventario. Un fallo técnico no debe
presentarse como rechazo. La aprobación, factura, secuencia y movimientos de
stock se confirman atómicamente; no se guarda un pago aprobado huérfano.
Transferencias almacenan la referencia, nunca secretos bancarios ni datos de
tarjeta reales. La tarjeta es una simulación con una regla determinista aprobada
para el proyecto; no se integra una pasarela.

## Diseño preliminar de persistencia

Turso/libSQL con Drizzle ORM; migraciones SQL numeradas y reproducibles en
`db/migrations/`. No ejecutar generación de esquema en producción ni introducir
`drizzle-kit` sin justificarlo y revisar auditoría.

| Entidad propuesta | Responsabilidad e integridad |
|---|---|
| `users`, `sessions` | Usuario activo y rol ADMIN/CASHIER; almacenar hash de contraseña, no contraseña en claro. Sesiones revocables. |
| `settings` | Configuración versionable, incluido IVA configurable (15% por defecto según bases). |
| `categories`, `products` | Catálogo administrable; precio vigente en centavos, estado activo e imagen autorizada. |
| `ingredients`, `recipes`, `recipe_items` | Insumos en unidades base enteras (g/ml/unidad) y cantidades verificables por producto. |
| `orders`, `order_items` | Pedido y líneas persistentes; guardar snapshot de precio, descuento, impuesto y receta efectiva. |
| `payment_attempts` | Cada intento aprobado o rechazado, método y resultado; no guardar datos de tarjeta reales. |
| `invoices`, `invoice_items`, `invoice_sequence` | Comprobante con número único, cliente ficticio/consumidor final, snapshots, impuestos y forma de pago; secuencia protegida por restricción única y transacción. |
| `inventory_movements` | Ingresos, consumos, ajustes y reversos referenciados al origen; conservar el historial. |
| `promotions` | Vigencia y estado para publicación coherente en web y caja. |
| `audit_events` | Actor, acción y objeto para operaciones administrativas sensibles, sin credenciales. |

Las claves foráneas, restricciones de estados, índices e invariantes concretos se
definen en la revisión del esquema antes de crear migraciones. Los snapshots
preservan los cálculos históricos aunque cambien los datos actuales. La
anulación se registra, no borra una venta ni repone stock más de una vez.

### Decisiones que requieren aprobación antes del backend

- Política exacta de redondeo del IVA y descuentos (propuesta a evaluar:
  redondeo half-up a centavos, calculado de forma consistente y probada).
- Regla determinista de aprobación/rechazo para la tarjeta simulada.
- Forma de modelar borradores/checkout para conservar intentos rechazados sin
  cerrar ventas y sin pagos aprobados huérfanos.
- Esquema final, índices, estados válidos, secuencia e idempotencia compatibles
  con las transacciones de escritura disponibles en Turso/libSQL.
- Activos e interacción obligatoria del Vibe Pack: SVG oficial y sus tres HEX
  siguen pendientes de confirmación; no aproximarlos con identidad inventada.
- Fuentes confirmadas para precios, recetas, inventario, datos de contacto,
  promociones, marca y medios; no inferirlos del catálogo de recursos.

## Casos de aceptación de los ocho módulos

Los casos definen lo que debe demostrar una implementación futura. No afirman
que dichos flujos ya existan.

| Módulo | Criterios de aceptación verificables |
|---|---|
| Catálogo | ADMIN crea, edita y desactiva productos; asocia categoría e imagen autorizada y fija precio en centavos. Las modificaciones aparecen en POS y web pública. Se incluyen sabores, conos, copas, toppings y bebidas; valores de demo identificados y sembrados desde base de datos. |
| POS | CASHIER compone pedido y cantidades, aplica descuento permitido y ve subtotal, IVA configurable (15% por defecto) y total recalculados en servidor. Pruebas cubren importes enteros, redondeo aprobado, descuento y efectivo insuficiente/vuelto. |
| Pagos | Efectivo calcula vuelto; tarjeta simulada aplica exactamente la regla determinista aprobada; transferencia exige referencia. Cada intento, incluso rechazo, queda persistido. El rechazo no cierra la venta ni descuenta stock; fallo técnico se distingue y no deja pago aprobado huérfano. No se capturan datos reales de tarjeta. |
| Facturación | Venta aprobada genera número secuencial único y detalle persistente con cliente ficticio/consumidor final, impuestos y método de pago. Se puede consultar e imprimir; anulación requiere motivo, conserva historial y revierte el stock exactamente una vez. Reintento de checkout/anulación es idempotente. |
| Inventario | ADMIN crea insumos con unidades base enteras, umbral mínimo y recetas verificables; registra ingresos/salidas y consulta historial. Una venta descuenta receta efectiva de forma atómica; stock insuficiente y ventas concurrentes no permiten saldo negativo. |
| Dashboard | Totales de ventas del día, productos más vendidos, stock bajo y ventas por método se calculan desde ventas/pagos persistidos y válidos, en zona horaria `America/Guayaquil`; conciliación excluye rechazos y trata anulaciones correctamente. |
| Usuarios | Inicio/cierre de sesión seguro, contraseñas hasheadas, sesiones con cookies seguras y autorización comprobada en servidor para cada operación. ADMIN administra; CASHIER vende y consulta, pero no administra catálogo, precios ni inventario. Rutas/API protegidas y pruebas de ambos roles. |
| Web pública | Presentación, catálogo, promociones y contacto sin login, responsive y accesible. Lee datos publicados del backend y refleja cambios aprobados de catálogo/promociones; no presenta placeholders, precios o contenido sin confirmar como información real. |

Las pruebas cruzadas deben cubrir atomicidad al fallar stock, factura o pago;
idempotencia; numeración única; anulación repetida; autorización; accesibilidad
por teclado, contraste, estados de carga/error/vacío y pantallas móvil/tablet/
escritorio.

## Recursos y seguridad

- Secretos solo en entorno de servidor: `TURSO_DATABASE_URL`,
  `TURSO_AUTH_TOKEN`, `BLOB_READ_WRITE_TOKEN` y `SESSION_SECRET`. `.env.example`
  está vacío y no contiene valores utilizables.
- No crear integraciones externas, no publicar y no subir medios a Blob hasta
  tener autorización explícita.
- Mantener fuera del repositorio originales multimedia, fuentes no licenciadas,
  manuales privados y carpetas de recursos locales. Versionar únicamente
  derivados oficiales optimizados cuando se autorice.
- No inventar precios, recetas, stock, horario, contacto, colores del Vibe Pack
  ni resultados de pruebas. Etiquetar claramente datos ficticios de demostración.
