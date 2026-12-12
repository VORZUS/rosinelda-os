# Misión 12 — release hardening local

Fecha: 2026-12-11 (America/Bogota). Alcance: correcciones AUD-01…07, regresiones locales, flujo comercial en navegador y revisión final. Todo el flujo usó una SQLite desechable, catálogo/stock sintéticos y cuentas ficticias. No hubo tráfico a Turso, Vercel, pasarelas, SRI ni servicios de pago.

## Hallazgos AUD

| ID | Estado | Causa confirmada | Corrección | Archivos principales | Pruebas y resultado |
|---|---|---|---|---|---|
| AUD-01 | PASS | La clave de operación local no demostraba que la persona autenticada que recuperaba una respuesta incierta fuera quien inició la venta. | Se vincula la operación pendiente con `ownerUserId`; antes de rehidratarla se consulta la sesión actual. Ante identidad distinta o sesión desconocida, se bloquea el cobro y se conserva la entrada incierta para recuperación legítima. | `src/components/pos/pos-catalog.tsx`, `src/lib/pos/operation-guard.ts`, `tests/unit/pos-operation-guard.test.ts` | La regresión del helper acepta al propietario y rechaza otro usuario o `null`; Vitest completo pasó. |
| AUD-02 | PASS | El POS podía cambiar el carrito visible tras un rechazo, aunque el servidor reintenta la venta persistida con sus importes originales. | Se congela cantidad y descuento para venta rechazada, se muestran sus snapshots históricos y se diferencia el reintento de la creación de una venta nueva. Una operación incierta bloquea el abandono silencioso. | `src/components/pos/pos-catalog.tsx`, `src/lib/pos/operation-guard.ts`, `tests/unit/pos-operation-guard.test.ts`, `tests/integration/transaction-engine.test.ts` | Prueba unitaria de congelación/importes históricos; integración de rechazo y reintento; navegador rechazó tarjeta y aceptó efectivo en la misma venta. |
| AUD-03 | PASS | El checkout verificaba el precio, pero no que la tasa IVA mostrada siguiera vigente al confirmar. | `expectedVatBps` forma parte del contrato y la huella idempotente. La transacción exige reconfirmación si cambia el IVA para una venta nueva. La búsqueda de idempotencia de una venta existente conserva primero sus snapshots históricos. | `src/server/transactions/contracts.ts`, `src/server/transactions/engine.ts`, `src/components/pos/pos-catalog.tsx`, `tests/integration/transaction-engine.test.ts` | Integración: IVA cambiado rechaza la venta nueva, tasa vigente crea la venta y replay conserva factura/importes originales después de un cambio. |
| AUD-04 | PASS | El dashboard formateaba seis dígitos mientras POS, historial y detalle mostraban nueve. | Se centralizó el formato visible como serie-año-secuencial de nueve dígitos. No se alteró `sequence_number` persistido ni la clave de factura. | `src/lib/invoices/format-invoice-number.ts`, `src/server/dashboard/summary.ts`, `src/components/pos/pos-catalog.tsx`, `src/components/pos/invoice-history.tsx`, `src/components/pos/invoice-detail.tsx`, `tests/unit/invoice-number.test.ts` | Regresión unitaria confirma `ROS-2026-000001001`; prueba del dashboard y flujo de navegador confirma `R-2026-000001001` en POS/historial/detalle. |
| AUD-05 | PASS | El ranking agrupaba `product_id` junto con el nombre histórico, creando entradas separadas si el producto se renombraba. | La agregación usa el identificador estable; la etiqueta visible usa el snapshot más reciente disponible. Los snapshots de líneas de factura permanecen inmutables. | `src/server/dashboard/summary.ts`, `tests/integration/dashboard.test.ts` | Integración vende antes y después del cambio de nombre; mantiene una sola fila con la suma de cantidades y comprueba que ambos snapshots históricos se conservan. |
| AUD-06 | PASS | Algunos mutadores administrativos revalidaban el rol, pero no de forma uniforme dentro de la misma transacción ni la vigencia/estado actual de usuario y sesión. | `assertCurrentTransactionRole` lee sesión no revocada/no vencida, usuario activo y rol permitido dentro de la transacción que muta. Catálogo y usuarios comparten la guarda. | `src/server/auth/transaction-authorization.ts`, `src/server/catalog/management.ts`, `src/server/auth/users.ts`, `tests/integration/admin-transaction-session.test.ts`, `tests/integration/catalog-inventory.test.ts`, `tests/integration/auth-security.test.ts` | Regresiones niegan catálogo y usuarios con sesión expirada, revocada o usuario desactivado. Suite completa pasada. |
| AUD-07 | PASS | Multiplicar el texto decimal del porcentaje por 100 puede incorporar imprecisión binaria antes de redondear a puntos base. | Se valida y convierte el texto decimal directamente a puntos base enteros; se rechazan formato, precisión y límites inválidos. | `src/lib/money/discount-percent.ts`, `src/components/pos/pos-catalog.tsx`, `tests/unit/discount-percent.test.ts` | Casos de dos decimales (0.29, 7.30), 0 y 100 exactos; inválidos vacíos, negativos, >100, tres decimales, texto y notación exponencial. |

### Archivos de regresión por AUD

- `tests/unit/pos-operation-guard.test.ts`
- `tests/unit/discount-percent.test.ts`
- `tests/unit/invoice-number.test.ts`
- `tests/integration/transaction-engine.test.ts`
- `tests/integration/dashboard.test.ts`
- `tests/integration/admin-transaction-session.test.ts`
- `tests/integration/catalog-inventory.test.ts`
- `tests/integration/auth-security.test.ts`

## Flujo de navegador autorizado

Se ejecutó Chrome local contra `http://localhost:3000`, app en desarrollo, con SQLite desechable creada en `%LOCALAPPDATA%\Temp` y semillas sintéticas. Entraron cuentas ficticias `CASHIER` y `ADMIN`; la contraseña demo no se guarda en evidencia.

1. El cajero agregó dos `Copa QA Azul` de USD 3,00. La UI mostró subtotal 600 centavos, descuento 100, base 500, IVA 75 (15 %) y total 575.
2. El primer intento con tarjeta simulada fue rechazado. Antes del reintento, la SQLite mostró una venta pendiente, cero movimientos `SALE` y existencias originales: base 5, topping 10.
3. Se reintentó con efectivo en la misma venta, recibió 1.000 centavos y el POS mostró vuelto de 425. El comprobante mostró `R-2026-000001001`, total USD 5,75 y método `CASH`.
4. La persistencia mostró exactamente una factura, pagos `CARD/REJECTED` y `CASH/APPROVED`, ambos por 575 centavos; receta descontó 2 unidades de cada insumo. No se repitieron factura ni movimientos.
5. El dashboard autenticado mostró 1 venta, ingresos netos USD 5,75, pago efectivo y el artículo vendido. Inventario mostró 3 unidades base (mínimo 4) y 8 toppings.
6. ADMIN anuló la factura con motivo. El detalle pasó a `Anulada`, con la misma numeración e importes históricos; dashboard pasó a 0 ventas/ USD 0,00 netos y 1 factura anulada. Inventario volvió a 5 y 10.
7. Lectura de SQLite tras anular: 1 fila de factura, 1 anulación, 2 pagos y exactamente 2 movimientos `SALE` (-2 cada uno) más 2 `VOID_RETURN` (+2 cada uno). No hubo movimientos duplicados.

También se comprobó que una lectura de dashboard con cookie de sesión ya cerrada devuelve `401 UNAUTHENTICATED`. No se forzó una respuesta de red perdida en navegador: sus protecciones se verifican con regresión automatizada de idempotencia y guardas de identidad.

## Revisión de seguridad y sesiones

- HTTP local sin sesión: `GET /api/v1/dashboard` y `/api/v1/invoices` devolvieron 401 sin datos. `/catalogo` y `/api/v1/promotions` devolvieron 200. La respuesta HTML de `/admin` solo entregó la carcasa protegida y no incluyó la factura, total ni `customer_ref` del fixture.
- Sesión: login ficticio 200, lectura autorizada 200, logout 200 y reuso de la cookie anterior 401.
- Regresión de sesión transaccional incluye sesión vencida, revocada y usuario inactivo; pruebas de auth cubren cookies, CSRF del mismo origen, roles, rechazo genérico y límite de intentos.
- Revisión de alcance de esta misión no acredita tráfico de red de todas las pantallas ni inyección de fallos HTTP. SEC-03/04/05/06 conservan NOT RUN en la matriz cuando el criterio completo no quedó cubierto.
- No se ejecutó `npm audit`: el acceso al registro/red no está autorizado en esta sesión. No se declara audit aprobado ni inexistencia de advisories.
- Las pruebas SQLite serializadas no acreditan concurrencia remota Turso. La única prueba concurrente de escritura sigue limitada a SQLite local.

## Accesibilidad y rendimiento

- Tokens oficiales en `src/app/globals.css`: texto marrón `#61340E` sobre blanco 10,47:1; marrón claro `#875C38` sobre blanco 5,80:1; texto blanco sobre botón marrón 10,47:1 y marrón claro 5,80:1; rojo `#BB1F34` sobre blanco 6,25:1; texto marrón sobre beige 5,93:1, amarillo 7,26:1 y celeste 5,75:1. Cálculos WCAG para las combinaciones token asignadas; no se afirma una auditoría visual/gris integral.
- El árbol accesible del navegador mostró textos de estado como “Pago rechazado”, “Anulada” y “Factura anulada y movimientos de inventario revertidos”; la captura no acredita uso de lector de pantalla. Reflujo exacto de 320 px, medición de objetivos táctiles, flujo solo teclado, lectura por screen reader y movimiento reducido quedan sin prueba completa en M12.
- PERF-02: 30 lecturas autenticadas por endpoint con máximo 3 concurrentes en el servidor local de desarrollo; catálogo POS p95 33,661 ms y dashboard p95 73,016 ms; todos 200. CSV: `docs/qa/perf02-local.csv`. Son mediciones locales de este perfil, no percentiles de campo ni una medición del build de producción.
- PERF-01/03/04 siguen NOT RUN: no se capturaron LCP/CLS, 20 interacciones visuales ni red/medios simulados. No se fabricaron resultados.

## Matriz y decisión de release

La matriz canónica de 68 casos se actualizó en `../../documentacion/acceptance-tests.json`; el resumen versionado está en [`ACCEPTANCE_MATRIX_M12.md`](./ACCEPTANCE_MATRIX_M12.md). Clasificación: **36 PASS, 10 BLOCKED, 22 NOT RUN, 0 FAIL**. De los casos P0, 35 PASS y 15 continúan abiertos (10 BLOCKED, 5 NOT RUN). PASS es evidencia local/automatizada del criterio indicado, no certificación externa.

La matriz deja 22 casos sin evidencia suficiente y 10 bloqueados por dependencias/alcances aprobados pendientes. Este trabajo no autoriza publicación o despliegue, y no recomienda declarar completa la auditoría independiente. El pack gráfico oficial permanece integrado desde M11; Myriad Pro no se distribuye y Open Sans es la alternativa autorizada. La interacción oficial no aclarada sigue documentada como pendiente.

## Verificaciones finales

| Verificación | Resultado |
|---|---|
| `npm exec vitest -- run` | PASS — 12 archivos pasaron, 1 omitido; 100 pruebas aprobadas, 1 omitida. |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS — Next.js generó 33 rutas. |
| `git diff --check` | PASS — sin errores; Git avisó conversión LF→CRLF en dos archivos. |
| `npm audit` | NOT RUN — red/registro no autorizado. |

No se leyó ningún secreto real. No hubo despliegue, publicación, push, cambio remoto, migración remota, Turso de producción ni archivo multimedia comercial.

## Checkpoints locales

- Implementación y regresiones: `ca6ba8d` (`fix: harden transaction recovery and admin sessions`).
- Hardening del render de sesión y aserción determinista: `6067f07` (`fix: defer session gates to request time`). Next dev había señalado `Date.now()` durante la prerenderización de los límites POS/Manager; ahora llaman `connection()` antes de la autorización, y el build de producción vuelve a pasar. La repetición de la suite detectó una aserción de snapshots ordenados por UUID; se cambió a comparación de conjunto ordenado, porque el orden de dos IDs aleatorios no es parte del criterio. Suite final: 100 aprobadas, 1 omitida.
- Documentación, matriz M12 y CSV de latencia: `53e50cc` (`docs: record mission 12 hardening evidence`). Este informe final se actualiza en un checkpoint documental posterior que se incluye en los hashes del cierre.
- La matriz canónica `../../documentacion/acceptance-tests.json` vive fuera del repositorio Git de `aplicacion`; se actualizó localmente por autorización del propietario. Su resumen versionado sí forma parte de este checkpoint documental.

## Límite de la revisión de interfaz

El flujo comercial completo y las vistas autenticadas de POS/Manager se comprobaron antes de la interrupción. Durante una comprobación extra del acceso anónimo, el usuario detuvo Computer Use con Escape; no se hicieron más acciones de navegador después de esa señal. Queda sin confirmación visual final la navegación del navegador desde `/admin` y `/pos` hacia login. Sí se comprobó por HTTP que los endpoints privados devuelven 401 con sesión ausente, que los HTML solicitados no incluyen datos de la factura QA y que una cookie tras logout devuelve 401. Next dev registró la transición de `NEXT_REDIRECT` al producir la ruta protegida; el build optimizado pasa y no se observó exposición de datos. No se ocultó ese límite.

## Misión 13 — aceptación visual y recursos de concurso

### Evidencia y cambios de estado

- Suite completa Vitest: `npm exec vitest -- run` — **101 aprobadas, 1 omitida** (12 archivos aprobados, 1 omitido). Incluye F-CORTE exacto: 222 centavos el 11 de diciembre en Guayaquil, excluyendo 111 centavos del día anterior y del siguiente.
- **DASH-02 PASS:** regresión local `tests/integration/dashboard.test.ts`, SQLite desechable.
- **CAT-02 FAIL:** ADMIN guardó P-COPA a 350 centavos, POS reflejó 350 y el resumen del pedido usó 350; `/catalogo/p-copa` respondió 404. La propagación pública completa no se cumple. El seed sintético se mantuvo como demostración y no se expuso para forzar PASS.
- **A11Y-01…04 NOT RUN:** comprobación parcial del menú público candidato por teclado (foco inicial/retorno, ciclo Tab, Escape y scroll lock), botón 44×44, reflujo de catálogo a 320 px y portada/detalle a 390 px, y movimiento reducido bajo la preferencia activa. No cubre flujo completo de caja, lector, todos los estados en grises, reflujo de toda la app ni la interacción oficial aún sin especificación.
- **PERF-01/03 NOT RUN:** el puente de navegador no expone `Performance` para medir LCP/CLS ni registrar 20 interacciones. No se sustituyeron métricas por estimaciones. **PERF-02 PASS** sigue siendo desarrollo local, no producción/campo.
- **PERF-04 NOT RUN, con verificación parcial:** el navegador dejó `video.readyState=0` con `preload=none`; HTTP local devolvió foto WebP 640 (200) y segmento de video de 1.024 bytes (206, `Content-Range`). Se generaron 63 variantes de 21 fotos, 2.147.306 bytes en total. No se simuló red limitada ni medio ausente; videos originales no se copiaron ni transcodificaron.
- El navegador mostró la asociación Copa Rosinelda/foto y video bajo demanda. El generador valida el manifiesto; derivados fuera del repo. El permiso de concurso no equivale a permiso comercial permanente.
- El menú lateral con `prefers-reduced-motion` es candidato del proyecto, no requisito asignado. Las bases aún no especifican la interacción mencionada.

La matriz canónica conserva pasos y resultados esperados originales. Estado de 68 casos: **37 PASS, 10 BLOCKED, 20 NOT RUN, 1 FAIL**. Entre P0: 36 PASS, 10 BLOCKED, 3 NOT RUN y CAT-02 FAIL. `npm audit` permanece NOT RUN por red no autorizada. Identidad oficial intacta; Open Sans se mantiene y el OTF comercial no se incluye.

### Verificaciones de cierre

- `npm exec vitest -- run`: PASS — 101 aprobadas, 1 omitida.
- `npm run lint`: PASS; `npm run typecheck`: PASS.
- `npm run build`: PASS — Next.js compiló y generó 33 rutas; el handler de preview multimedia está presente y protegido en código para desarrollo loopback.
- `git diff --check`: PASS — sin errores; solo avisos de normalización CRLF de Git.
- `npm audit`: NOT RUN — red/registro no autorizado; no es un resultado aprobado.

## Misión 14 · verificación del primer bloque

La vista QA del catálogo muestra productos ficticios etiquetados en las rutas normales cuando se habilita en desarrollo con SQLite desechable. CAT-02 pasó vía HTTP local e integración. `tests/integration/db-maintenance.test.ts` cubre confirmación del destino, migración con un solo flujo sobre SQLite, integridad referencial e historial, y creación única del administrador con hash y auditoría. Los comandos CLI aplicaron y repitieron migraciones locales, crearon un administrador y rechazaron el segundo intento. El ensayo remoto y los restantes controles de seguridad y aceptación quedan fuera de este punto de control.

## Misión 14 · validación final local

El flujo comercial se ejecutó por HTTP con datos ficticios y SQLite desechable. Se comprobó rechazo sin efectos, reintento idempotente, factura única, conciliación y reposición exacta. CAT-03 conserva la factura al retirar el producto. SEC-06 verificó entrada inválida, mensajes genéricos y recuperación. El control de límites acepta solo la IP validada de Vercel en el runtime gestionado. En local se limita por identificador. El proxy de imágenes consulta publicación y asociación antes de abrir el proveedor. El video local conserva solicitud por rangos, y las rutas de archivo resuelven el destino real dentro del directorio autorizado.

La regresión de Blob emula el proveedor e invoca el controlador de la app. La comprobación de acceso directo al objeto privado requiere sandbox futuro. Quedan pendientes la cobertura de red de SEC-05 y el fallo inducido y revisión completa de logs de SEC-04. El helper de error se probó con 503 genérico y UUID, y el índice de Git solo contiene .env.example entre los archivos .env. Estos resultados parciales y el rechazo CSRF del navegador integrado no se usaron para aprobar criterios incompletos.

Vitest 109 aprobadas, 1 omitida. Lint, typecheck, build y git diff --check pasaron. No se ejecutó npm audit porque la red del registro no estaba autorizada. El resultado es un candidato local con 11 P0 abiertos. Consultar la matriz y el checklist antes de considerar una entrega.

## Evidencia del cierre definitivo

**CSRF.** En IAB, un POST legítimo falló con cookie y token presentes y Origin coincidente con el valor canónico. Dos GET de desafío habían devuelto valores distintos durante la preparación del formulario. Se movió el desafío al envío, se agruparon solicitudes simultáneas en el cliente y se reutilizó la cookie válida en el servidor. Las cuatro superficies que consultaban la cookie usan el mismo helper. El servidor sigue comprobando coincidencia en tiempo constante, origen exacto y tipo JSON. En producción requiere APP_ORIGIN HTTPS. El par localhost y 127.0.0.1 se probó como orígenes distintos. Ni Host ni Referer sustituyen al Origin canónico.

**SEC-04 y SEC-05.** `tests/integration/auth-request.test.ts` sustituye el cliente por un adaptador que falla de forma controlada y comprueba el contrato HTTP y el único registro con UUID. El build con canario de servidor sintético no incluyó su valor en `.next/static`. Git solo tiene `.env.example` entre los archivos `.env*`. El cliente observado durante pago, factura y medios registró loopback y el monitor de Node solo detectó loopback durante el escenario. El monitor también vio un intento de consulta de arranque a registry.npmjs.org del marco de desarrollo, fuera del recorrido. Las pruebas no cubren el egreso de infraestructura productiva.

**Operación e impresión.** Venta y anulación verificadas desde la interfaz y desde el ensayo HTTP reproducible. La impresión oculta navegación y acciones, permite una tabla sin ancho mínimo de pantalla y evita partir una línea. Chrome mostró el comprobante de una página con importes legibles. Se midió reflujo a zoom real 200 %. El parser de efectivo acepta punto y coma decimal sin interpretar separadores de miles. Se añadió una regresión que renombra y cambia el precio del producto luego de facturar a un cliente ficticio.

**Salida local.** 115 pruebas aprobadas, 0 fallidas, 0 omitidas. Lint, typecheck, build y git diff --check pasaron. El caso de migración inválida revirtió su DDL y ledger, restauró claves foráneas y permitió reintentar. El migrador y el bootstrap esperan validación en Turso QA. La matriz conserva criterios originales y deja 8 P0 bloqueados. El resultado actual es 52 PASS, 8 BLOCKED, 8 NOT RUN y 0 FAIL. Esto es evidencia local. Para la entrega, usar el checklist único de despliegue.

## Operación Omega

Se cerraron DASH-04 y UX-04 en IAB con SQLite desechable. El dashboard conservó los cero y las tablas de la última lectura durante el error y pudo actualizar. Caja mostró carga, error, reintento y búsqueda vacía como estados distintos, y emitió una sola factura tras recuperarse. El guard de hidratación evita presentar un formulario listo antes del JS y el fallback nativo utiliza POST. Solo se usaron credenciales ficticias de QA en esa comprobación. Reintentar una lectura no ejecuta cobros.

### Procedimiento breve de QA

1. Prepara una SQLite desechable con README, abre localhost y define temporalmente `ROSI_QA_READ_FAULT=1` antes del servidor. Para reproducir un fallo, guarda en el archivo `$env:ROSI_LOCAL_DATABASE_PATH.read-fault` (construir con `$env:ROSI_LOCAL_DATABASE_PATH + '.read-fault'`) una sola palabra `dashboard`, `pos` o `photo`. Solo aplica a lecturas, en desarrollo y con origen loopback. Para el ensayo de recuperación, inspecciona estado y botón, elimina el marcador que acabas de crear y pulsa el reintento. En caja prueba además un término sin coincidencias, quítalo y cobra una vez. Verifica el conteo de facturas.
2. Para A11Y-03, abre con Narrador o NVDA ya instalado y prueba solo con teclado. Recorre login, categorías de catálogo y caja; verifica etiquetas, encabezados y anuncio del total. Introduce `5,555` en Efectivo recibido y escucha el mensaje vinculado. Corrige a `5,75`, finaliza la operación y comprueba anuncio del comprobante y acceso a su tabla. En una ficha con video compara la descripción y, si el clip incluye voz u otro audio significativo, verifica subtítulos o transcripción equivalente. La comprobación de árbol hecha aquí no acredita lo que anuncia el lector.
3. Para F-PERF establece `ROSI_QA_PERF_DB` a un nombre de archivo nuevo bajo el directorio temporal. Ejecuta `npm exec vitest -- run tests/integration/performance-fixture.test.ts` y verifica la base con `node scripts/db/verify.mjs --database <ruta>`. Luego usa ese archivo como `ROSI_LOCAL_DATABASE_PATH` y habilita `ROSI_QA_PUBLIC_CATALOG=1` en el servidor de desarrollo ligado a loopback. El fixture genera 50 productos y 100 ventas conciliadas sin importar catálogo comercial. Si existe un sandbox aprobado, repite con el build de producción y su Turso aislado.
4. En Chrome DevTools, activa móvil, Disable cache y un perfil personalizado con latencia 150 ms, descarga 1,6 Mbps y subida 0,75 Mbps. En Performance aplica CPU 4× si está disponible y registra navegador, versión y equipo. Registra cinco cargas frías de portada y catálogo con LCP, CLS, bytes iniciales de imágenes y cero video inicial. Para PERF-03 alterna 20 cambios de cantidad y registra la latencia de clic a actualización del pedido y si se mueven controles antes de confirmar. Para PERF-04 inspecciona el waterfall inicial, baja al último elemento, abre/cierra la ficha multimedia y repite con `photo`. Comprueba que el video no se descargue antes de reproducir, el reemplazo sea legible y las solicitudes repetidas queden explicadas. Guarda el informe de laboratorio separado del resultado histórico PERF-02.

Se comprobaron estados de rechazo, éxito y alerta de inventario con escala de grises. Pasaron los contrastes de tokens usados en esos estados y se midió reflujo, menú de 44 px y foco con movimiento reducido. Esto acredita los casos muestreados, sin afirmar conformidad WCAG integral. El video ahora se monta al abrir el detalle y se pausa al cerrarlo. Frente a foto ausente la ficha conserva descripción y menú. La prueba HTTP descargó 22.742 bytes a 10 KiB/s y obtuvo 206 para un rango de video. Quedan pendientes la sesión de lector y la traza completa de desempeño/perfil F-PERF.

Se verificaron 0001–0003 y cero violaciones con el CLI de lectura. El registro de imagen sintética se probó en SQLite. La aprobación requiere un Blob privado y un Turso autorizados y coteja bytes, tipo, tamaño y SHA-256 antes del cambio auditado. No se ejecutó contra un almacén remoto. En índice e historial local, la búsqueda por nombres de archivos de credenciales, bases, videos y tipografía comercial solo encontró el ejemplo de entorno entre los patrones revisados. El SVG oficial permanece en el árbol.

Suite de cierre: 117 aprobadas, 0 fallidas, 0 omitidas, con Catalog Data autorizado. Pasaron lint, typecheck, build y diff check. No se ejecutó npm audit por falta de autorización para consultar el registro. El checklist único indica cómo hacerlo.
