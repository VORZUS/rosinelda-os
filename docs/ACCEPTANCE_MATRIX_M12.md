# Matriz de aceptación · cierre definitivo local

Actualizada el 2026-12-12 en el cierre definitivo local. Fuente canónica: `../../documentacion/acceptance-tests.json` (68 casos). Se conserva la definición y todos los pasos originales de aceptación. Un `PASS` requiere evidencia automatizada o de navegador que cubra el criterio; no implica un entorno externo ni aprobación del torneo. `BLOCKED` refleja una dependencia aprobada aún ausente; `NOT RUN` indica que no se cubrió el criterio completo. Un `FAIL` registra una ejecución cuyo resultado contradice el criterio.

| ID | Caso | Prioridad | Estado | Evidencia / límite |
|---|---|---:|---|---|
| CAT-01 | Alta de artículo válido | P0 | PASS | Fixture F-MEDIOS con PNG ficticio y proveedor Blob emulado. ADMIN persiste una copa activa con categoría, receta e imagen aprobada a 300¢. Dos lecturas independientes conservan una copa, el mismo enlace de imagen en ficha y POS, y la ruta GET real entrega el PNG 200. tests/integration/public-media.test.ts. Prueba del controlador con SQLite y proveedor simulado. |
| CAT-02 | Edición de precio y propagación | P0 | PASS | ADMIN PATCH 200 cambió P-COPA de 300 a 350 centavos. El catálogo POS con sesión CASHIER devolvió 350. El enlace obtenido del HTML de /catalogo llevó a una ficha 200 y el precio visible en el HTML cambió de USD 3,00 a USD 3,50. Vista QA local con base desechable. HTTP local en localhost 2026-12-12 y tests/integration/catalog-inventory.test.ts. La vista QA usa las rutas normales del catálogo con P-COPA etiquetado como demostración. |
| CAT-03 | Desactivar sin destruir historia | P0 | PASS | HTTP local retiró P-COPA del catálogo y POS, rechazó nueva venta con 409 PRODUCT_UNAVAILABLE y conservó nombre y precio 300¢ en la factura previa. Escenario HTTP M14 y tests/integration/transaction-engine.test.ts. |
| CAT-04 | Cinco familias y validación administrativa | P1 | PASS | HTTP autenticado ADMIN identificó las cinco familias. Alta sin nombre, con precio negativo y con centavos fraccionarios devolvieron 400 INVALID_REQUEST. El conteo persistido siguió igual. Comprobación HTTP contra SQLite desechable. |
| CAT-05 | Desconocidos en Catalog Data | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| POS-01 | Centavos, descuento y total | P0 | PASS | En navegador local: subtotal 600, descuento 100, base 500, IVA 75, total 575 centavos; persistido en una factura. |
| POS-02 | Cantidades y descuento inválidos | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| POS-03 | Cambiar cantidad o quitar línea | P1 | PASS | Caja en navegador pasó de dos líneas de cantidad a una unidad sin descuento, mostró base 300¢, IVA 45¢ y total 345¢. Al quitar la única línea quedó el pedido vacío con Cobrar pedido deshabilitado. Se volvió a agregar. Navegador IAB, fixture P-COPA. |
| POS-04 | Precio cambiado con carrito abierto | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| MON-01 | Regla de redondeo en empates | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| MON-02 | IVA configurable y no retroactivo | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| PAG-01 | Cobro en efectivo con vuelto | P0 | PASS | En navegador local: pago en efectivo de 575 centavos con recibido 1000 y vuelto 425. |
| PAG-02 | Efectivo insuficiente | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| PAG-03 | Tarjeta rechazada y nuevo intento | P0 | PASS | En navegador: tarjeta rechazada sin movimientos de venta; reintento en efectivo en la misma venta; una factura. |
| PAG-04 | Tarjeta aprobada sin datos reales | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| PAG-05 | Transferencia con referencia | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| FAC-01 | Emisión y consulta de factura | P0 | PASS | Consulta en historial y detalle de una factura R-2026-000001001 con snapshots, impuestos y pago CASH. |
| FAC-02 | Anulación exige motivo | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| FAC-03 | Anulación válida y stock restaurado | P0 | PASS | Anulación como ADMIN con motivo; el navegador confirma estado Anulada y la base dese-chable muestra restitución exacta. |
| FAC-04 | Cliente demo y preservación histórica | P1 | PASS | Venta con referencia sintética DEMO-000042 y pago simulado. Tras renombrar y cambiar de 300¢ a 350¢ el producto, la factura completa conservó su cliente y sus importes originales. tests/integration/transaction-engine.test.ts, regresión de instantáneas. |
| INV-01 | Ingreso y stock mínimo | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| INV-02 | Descuento por receta multicomponente | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| INV-03 | Falta de insumo bloquea compra | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| INV-04 | Alerta bajo mínimo y reposición | P1 | PASS | HTTP confirmó alerta de I-BASE en inventario y dashboard a 3 porciones con mínimo 4. Al agregar tres, desapareció a 6. Al quedar exactamente en 4 se activó, por política menor o igual. Comprobación HTTP con movimientos ficticios y saldo restaurado a 5. |
| DASH-01 | Ventas y total por medio | P0 | PASS | Dashboard antes de anular mostró 1 venta, ingresos netos USD 5,75 y pago efectivo; después excluyó la factura anulada. |
| DASH-02 | Corte del día en Guayaquil | P0 | PASS | `tests/integration/dashboard.test.ts`, caso F-CORTE ejecutado en la suite: consulta del 11-12-2026 devuelve exactamente 222¢ y una factura, excluyendo 111¢ del 10 y del 12. SQLite desechable, hora local Guayaquil. |
| DASH-03 | Intentos rechazados y anulación | P0 | PASS | Intento CARD/REJECTED excluido de ingresos; dashboard posterior mostró 1 anulada, 0 ventas e ingresos netos USD 0,00. |
| DASH-04 | Vacío, sin falsos números | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| ROL-01 | Permisos del administrador | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| ROL-02 | Cajero vende y consulta | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| ROL-03 | Cajero no puede escribir en servidor | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| WEB-01 | Catálogo y contactos sin login | P0 | BLOCKED | Navegación anónima y enlace a contacto disponibles. Falta información de contacto vigente autorizada y evidencia completa con promoción demo. Revisión de navegador M14. |
| WEB-02 | Promoción actualizada y expiración | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| WEB-03 | Medio privado servido selectivamente | P0 | BLOCKED | Ruta local emulada: aprobado 200 con MIME y nosniff; preparado y desconocido devuelven 404. Falta comprobar la URL directa sin credenciales en sandbox Blob privado autorizado. tests/integration/public-media.test.ts. |
| SEC-01 | Visitante fuera de área de gestión | P0 | PASS | HTTP local sin sesión: dashboard/facturas 401; catálogo público y promociones 200; HTML /admin sin datos de la factura QA. |
| SEC-02 | Sesión vencida y cierre de sesión | P0 | PASS | HTTP local: sesión autorizada 200, cierre 200, solicitud con cookie anterior 401 UNAUTHENTICATED. |
| SEC-03 | Datos de objeto y alcance | P1 | PASS | Desde HTTP visitante, la consulta documentada del comprobante sintético devolvió 401 y solo error. CASHIER dueño obtuvo 200 con contrato de factura. Se comprobó ausencia de identificador de factura y campos de autenticación en el HTML público. Comprobación HTTP y regresiones de alcance de la factura. |
| SEC-04 | Credenciales y error controlado | P0 | PASS | Solo .env.example aparece en el índice. La compilación con un valor sintético de servidor no lo incluyó en los archivos del cliente. El adaptador QA de base falló durante una solicitud autenticada y la respuesta 503 y el registro compartieron UUID, sin detalle del controlador o credenciales. tests/integration/auth-request.test.ts y búsqueda en .next/static del build con canario sintético. |
| SEC-05 | Sin conexión a servicios no permitidos | P0 | PASS | La traza HTTP/TCP de Node durante venta, factura y medios mostró loopback. Resource Timing en el navegador solo observó el origen local durante la simulación, factura y ficha multimedia. Next intentó consultar npm al arrancar en desarrollo, antes del ensayo comercial. scripts/qa/trace-egress.mjs, scripts/qa/browser-observation.js y flujo HTTP local. No se verificaron destinos durante un despliegue remoto. |
| SEC-06 | Entrada inválida y límite de autenticación | P1 | PASS | HTTP local: contraseña QA incorrecta devolvió 401 genérico y la válida permitió ingresar. Cantidad de tipo texto devolvió 422 sin detalle interno; la solicitud con cantidad entera completó la venta. La suite verifica el límite de intentos. Escenario HTTP M14 y tests/integration/auth-security.test.ts. |
| CON-01 | Doble confirmación del mismo intento | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-02 | Dos cajeros y la última porción | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-03 | Dos ventas válidas sin numeración repetida | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-04 | Anular dos veces en paralelo | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-05 | Fallo transaccional controlado | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-06 | Respuesta perdida tras confirmación | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| UX-01 | Móvil 360×800 y 390×844 | P0 | BLOCKED | Catálogo a 360×800 y 390×844 sin scroll general, botón de menú de 44 px, fotos visibles y ficha sin reproducir video. Contacto navegable con datos vigentes aún pendientes; falta completar recorrido integral en ambos tamaños. Navegador local M14. |
| UX-02 | Tablet 768×1024 y orientación horizontal | P1 | PASS | Selección y recálculo a 768×1024, rotación a 1024×768 sin perder dos unidades o los 575¢ y checkout observado con factura única. Segunda ejecución íntegra en vertical emitió una factura por 575¢ y vuelto de 425¢, sin recortes de los controles. Navegador IAB en ambas orientaciones y lectura HTTP de la factura horizontal. Base desechable. |
| UX-03 | Escritorio, caja y administración | P0 | PASS | ADMIN editó el catálogo a 1366×768 y 1440×900, y abrió el dashboard. Chrome confirmó zoom real de 200 % en caja y factura, ancho útil y scroll de 471 CSS px. La vista previa mostró una factura de una página con importes y sin acciones administrativas. Navegador integrado y Chrome local. Venta y factura sintéticas. |
| UX-04 | Carga, error y reintento | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| A11Y-01 | Flujo completo con teclado | P1 | PASS | Se recorrió por teclado el menú móvil con ciclo, Escape y retorno, y el formulario con Tab usuario → contraseña → Entrar. En caja se activaron por teclado selección, reducción, revisión de pedido, confirmación y reintento. Revisar pedido enfocó su título y la anulación completó con Enter. El cobro utiliza un panel en la página. Navegador IAB y Chrome locales. La vista previa de impresión se cerró con Escape. |
| A11Y-02 | Contraste y estados sin depender de color | P1 | NOT RUN | Se conservan cálculos WCAG de pares de tokens en `BRAND_INTEGRATION.md`; no se comprobó cada estado completo ni escala de grises para rechazo/éxito/stock bajo. |
| A11Y-03 | Lectura de formularios y mensajes | P1 | NOT RUN | DOM/roles del menú y campos revisados parcialmente; Narrator/lector de pantalla no disponible en las herramientas de esta sesión. No se ejecutó el flujo de formulario/error con lector. |
| A11Y-04 | Reflujo, objetivos táctiles y movimiento | P1 | NOT RUN | Parcial: catálogo sin desbordamiento general a 320 px y botón de menú de 44×44; a 390 px la portada/detalle tampoco desborda. El menú respeta reduced motion según preferencia activa del navegador. No se cubrieron todas las pantallas, excepciones WCAG ni la interacción oficial (sin especificación). |
| PERF-01 | Portada móvil y catálogo con caché fría | P1 | NOT RUN | Cinco recargas locales a 390×844 sin perfil F-PERF: mediana LCP portada 224 ms y catálogo 488 ms. Catálogo CLS 0 en las cinco muestras posteriores al arreglo de carga. Fotos observadas hasta 44.248 bytes y cero videos iniciales. No se confirmó caché fría o throttling reglamentario. PerformanceObserver en desarrollo. Muestras con fixture comercial local de QA, no F-PERF ni datos de campo. |
| PERF-02 | Latencia API bajo carga pequeña aislada | P1 | PASS | 30 lecturas por ruta, hasta 3 concurrentes; 200/200, p95 catálogo 33,661 ms y dashboard 73,016 ms; perfil dev local. CSV en docs/qa/perf02-local.csv. |
| PERF-03 | Interacciones de caja y estabilidad visual | P1 | NOT RUN | 20 cambios consecutivos de cantidad en caja móvil dieron mediana de 21 ms de clic a primer cambio del panel y siguiente frame. No se ejecutó el perfil F-PERF completo ni se midió formalmente la estabilidad entre selección y confirmación. scripts/qa/browser-observation.js, IAB en desarrollo a 390×844. |
| PERF-04 | Medios por demanda y manejo de cuota | P2 | NOT RUN | Se verificaron hashes y tamaños de 63 WebP asociados al manifiesto. Ficha con preload none, readyState 0 y cero videos en la traza inicial. HTTP con límite de descarga devolvió 200 WebP, 206 MP4 por rango y 404 para medio ausente. Falta el escenario completo de caché, cambio de ancho de banda y errores en navegador. Índice local, Resource Timing y curl local. |
| ADM-01 | Elegibilidad y entrega oficial | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |
| ADM-02 | Vibe Pack exacto e interacción | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |
| ADM-03 | Repo, README y commits | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| ADM-04 | Stack y oráculos aislados | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| ADM-05 | Pitch y enlaces de entrega | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |
| ADM-06 | Ocho módulos e inscripción sin suposiciones | P0 | BLOCKED | Se ejecutó el recorrido de compra y anulación por navegador con los roles ficticios. Falta el cierre formal de evidencias externas, incluida la interacción oficial del Vibe Pack y el material definitivo de entrega. Informe de cierre y matriz. |
| CAT-06 | Seed de demostración repetible | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-07 | Dos intentos de cobro para un mismo pedido | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| MON-03 | Formato local coherente con centavos | P1 | PASS | El resumen y vista previa de factura mostraron USD 5,75. En otra venta QA, la caja aceptó el decimal 5,75 y el endpoint devolvió 575¢, dos unidades y 0¢ de vuelto. La regresión exige 570¢ para 5,70 y rechaza agrupaciones ambiguas. Navegador, HTTP y tests/unit/cash.test.ts. |
| UX-05 | Flujo obligatorio del Vibe Pack en dos tamaños | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |

## Conteo

- PASS: 52
- BLOCKED: 8
- NOT RUN: 8
- FAIL: 0

## Evidencia M12

- Flujo de compra/rechazo/reintento/factura/dashboard/anulación: navegador local con usuarios ficticios y SQLite desechable; pasos y conciliación persistida en [`RELEASE_HARDENING.md`](./RELEASE_HARDENING.md).
- AUD-01…07: suite de regresión detallada por hallazgo en el informe de hardening; suite completa Vitest M12: 100 aprobadas, 1 omitida.
- Seguridad HTTP: 401 sin sesión en dashboard/facturas; catálogo y promociones públicos 200; sesión cerrada seguida de cookie obsoleta devuelve 401.
- PERF-02: 30 lecturas por endpoint, máximo 3 concurrentes, 0 respuestas no-200; [CSV](./qa/perf02-local.csv).
- `npm audit`: NOT RUN por restricción/autorización de red; no se presenta como aprobado.

## P0 abiertos en el cierre definitivo local

Quedan ocho en estado BLOCKED. WEB-01 y UX-01 requieren contacto vigente autorizado. WEB-03 requiere un sandbox privado autorizado para comprobar el acceso directo. ADM-01, ADM-02, ADM-05, ADM-06 y UX-05 requieren evidencia del concurso o un entorno de entrega autorizado.

PERF-02 conserva evidencia histórica de M12. Las muestras suplementarias de cierre no acreditan el perfil completo de PERF-01/03/04.
