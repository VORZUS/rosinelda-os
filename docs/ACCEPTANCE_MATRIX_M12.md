# Matriz de aceptación — cierre local M12

Actualizada el 2026-12-12 al cierre local de Misión 14. Fuente canónica: `../../documentacion/acceptance-tests.json` (68 casos). Se conserva la definición y todos los pasos originales de aceptación. Un `PASS` requiere evidencia automatizada o de navegador que cubra el criterio; no implica un entorno externo ni aprobación del torneo. `BLOCKED` refleja una dependencia aprobada aún ausente; `NOT RUN` indica que no se cubrió el criterio completo. Un `FAIL` registra una ejecución cuyo resultado contradice el criterio.

| ID | Caso | Prioridad | Estado | Evidencia / límite |
|---|---|---:|---|---|
| CAT-01 | Alta de artículo válido | P0 | PASS | Fixture F-MEDIOS con PNG ficticio y proveedor Blob emulado. ADMIN persiste una copa activa con categoría, receta e imagen aprobada a 300¢. Dos lecturas independientes conservan una copa, el mismo enlace de imagen en ficha y POS, y la ruta GET real entrega el PNG 200. tests/integration/public-media.test.ts. Prueba del controlador con SQLite y proveedor simulado. |
| CAT-02 | Edición de precio y propagación | P0 | PASS | ADMIN PATCH 200 cambió P-COPA de 300 a 350 centavos. El catálogo POS con sesión CASHIER devolvió 350. El enlace obtenido del HTML de /catalogo llevó a una ficha 200 y el precio visible en el HTML cambió de USD 3,00 a USD 3,50. Vista QA local con base desechable. HTTP local en localhost 2026-12-12 y tests/integration/catalog-inventory.test.ts. La vista QA usa las rutas normales del catálogo con P-COPA etiquetado como demostración. |
| CAT-03 | Desactivar sin destruir historia | P0 | PASS | HTTP local retiró P-COPA del catálogo y POS, rechazó nueva venta con 409 PRODUCT_UNAVAILABLE y conservó nombre y precio 300¢ en la factura previa. Escenario HTTP M14 y tests/integration/transaction-engine.test.ts. |
| CAT-04 | Cinco familias y validación administrativa | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| CAT-05 | Desconocidos en Catalog Data | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| POS-01 | Centavos, descuento y total | P0 | PASS | En navegador local: subtotal 600, descuento 100, base 500, IVA 75, total 575 centavos; persistido en una factura. |
| POS-02 | Cantidades y descuento inválidos | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| POS-03 | Cambiar cantidad o quitar línea | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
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
| FAC-04 | Cliente demo y preservación histórica | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| INV-01 | Ingreso y stock mínimo | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| INV-02 | Descuento por receta multicomponente | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| INV-03 | Falta de insumo bloquea compra | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| INV-04 | Alerta bajo mínimo y reposición | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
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
| SEC-03 | Datos de objeto y alcance | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| SEC-04 | Credenciales y error controlado | P0 | NOT RUN | Solo .env.example está versionado. El helper devuelve error 503 genérico y UUID de correlación. Falta ejecutar el fallo del backend con adaptador QA y revisar todos los artefactos y logs. git ls-files y tests/integration/auth-security.test.ts. |
| SEC-05 | Sin conexión a servicios no permitidos | P0 | NOT RUN | Flujo comercial y medios pasaron contra loopback. Falta traza combinada de salida de navegador y backend. La tipografía remota sigue declarada en el layout. Escenario HTTP M14 e inventario del layout. |
| SEC-06 | Entrada inválida y límite de autenticación | P1 | PASS | HTTP local: contraseña QA incorrecta devolvió 401 genérico y la válida permitió ingresar. Cantidad de tipo texto devolvió 422 sin detalle interno; la solicitud con cantidad entera completó la venta. La suite verifica el límite de intentos. Escenario HTTP M14 y tests/integration/auth-security.test.ts. |
| CON-01 | Doble confirmación del mismo intento | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-02 | Dos cajeros y la última porción | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-03 | Dos ventas válidas sin numeración repetida | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-04 | Anular dos veces en paralelo | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-05 | Fallo transaccional controlado | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-06 | Respuesta perdida tras confirmación | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| UX-01 | Móvil 360×800 y 390×844 | P0 | BLOCKED | Catálogo a 360×800 y 390×844 sin scroll general, botón de menú de 44 px, fotos visibles y ficha sin reproducir video. Contacto navegable con datos vigentes aún pendientes; falta completar recorrido integral en ambos tamaños. Navegador local M14. |
| UX-02 | Tablet 768×1024 y orientación horizontal | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| UX-03 | Escritorio, caja y administración | P0 | BLOCKED | El inicio de sesión del navegador integrado recibió rechazo CSRF. La autenticación HTTP local sí funcionó. Pendientes ambas resoluciones autenticadas, zoom 200 % e impresión. Navegador y HTTP locales M14. |
| UX-04 | Carga, error y reintento | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| A11Y-01 | Flujo completo con teclado | P1 | NOT RUN | Parcial: el menú público candidato pasa apertura, foco inicial, Tab/Shift+Tab, Escape, retorno de foco y scroll lock en navegador. No se ejecutó el flujo completo de caja, formulario y diálogo de cobro definido por el caso. |
| A11Y-02 | Contraste y estados sin depender de color | P1 | NOT RUN | Se conservan cálculos WCAG de pares de tokens en `BRAND_INTEGRATION.md`; no se comprobó cada estado completo ni escala de grises para rechazo/éxito/stock bajo. |
| A11Y-03 | Lectura de formularios y mensajes | P1 | NOT RUN | DOM/roles del menú y campos revisados parcialmente; Narrator/lector de pantalla no disponible en las herramientas de esta sesión. No se ejecutó el flujo de formulario/error con lector. |
| A11Y-04 | Reflujo, objetivos táctiles y movimiento | P1 | NOT RUN | Parcial: catálogo sin desbordamiento general a 320 px y botón de menú de 44×44; a 390 px la portada/detalle tampoco desborda. El menú respeta reduced motion según preferencia activa del navegador. No se cubrieron todas las pantallas, excepciones WCAG ni la interacción oficial (sin especificación). |
| PERF-01 | Portada móvil y catálogo con caché fría | P1 | NOT RUN | Faltan cinco cargas del fixture F-PERF con perfil de red/CPU y medidas LCP/CLS. Navegador integrado sin API de rendimiento y Chrome independiente no pudo iniciar GPU. Revisión local M14. |
| PERF-02 | Latencia API bajo carga pequeña aislada | P1 | PASS | 30 lecturas por ruta, hasta 3 concurrentes; 200/200, p95 catálogo 33,661 ms y dashboard 73,016 ms; perfil dev local. CSV en docs/qa/perf02-local.csv. |
| PERF-03 | Interacciones de caja y estabilidad visual | P1 | NOT RUN | Pendientes las 20 interacciones y estabilidad visual bajo F-PERF. Revisión local M14. |
| PERF-04 | Medios por demanda y manejo de cuota | P2 | NOT RUN | Ficha local con video en readyState 0 antes de reproducir. HTTP devolvió WebP de 22.742 bytes, rango MP4 de 1.024 bytes y 404 para medio inexistente. Falta throttling y traza de solicitudes. Navegador local y HTTP M14. |
| ADM-01 | Elegibilidad y entrega oficial | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |
| ADM-02 | Vibe Pack exacto e interacción | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |
| ADM-03 | Repo, README y commits | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| ADM-04 | Stack y oráculos aislados | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| ADM-05 | Pitch y enlaces de entrega | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |
| ADM-06 | Ocho módulos e inscripción sin suposiciones | P0 | BLOCKED | La venta HTTP local cruzó catálogo, POS, pagos, facturación, inventario, dashboard, permisos y ficha pública. Falta evidencia oficial completa de la interacción y la entrega. Informe M14 y evidencia histórica ADM. |
| CAT-06 | Seed de demostración repetible | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| CON-07 | Dos intentos de cobro para un mismo pedido | P0 | PASS | PASS según prueba automatizada local y evidencia asociada en la matriz de release M12; la aprobación no implica cobertura remota. |
| MON-03 | Formato local coherente con centavos | P1 | NOT RUN | Sin evidencia suficiente; no ejecutado. |
| UX-05 | Flujo obligatorio del Vibe Pack en dos tamaños | P0 | BLOCKED | BLOCKED: sigue pendiente el material/permiso específico indicado en la matriz M12; no se sustituye con material o requisitos inventados. |

## Conteo

- PASS: 41
- BLOCKED: 9
- NOT RUN: 18
- FAIL: 0

## Evidencia M12

- Flujo de compra/rechazo/reintento/factura/dashboard/anulación: navegador local con usuarios ficticios y SQLite desechable; pasos y conciliación persistida en [`RELEASE_HARDENING.md`](./RELEASE_HARDENING.md).
- AUD-01…07: suite de regresión detallada por hallazgo en el informe de hardening; suite completa Vitest M12: 100 aprobadas, 1 omitida.
- Seguridad HTTP: 401 sin sesión en dashboard/facturas; catálogo y promociones públicos 200; sesión cerrada seguida de cookie obsoleta devuelve 401.
- PERF-02: 30 lecturas por endpoint, máximo 3 concurrentes, 0 respuestas no-200; [CSV](./qa/perf02-local.csv).
- `npm audit`: NOT RUN por restricción/autorización de red; no se presenta como aprobado.

## Casos prioritarios pendientes

Los P0 en estado BLOCKED, NOT RUN o FAIL siguen abiertos. DASH-02 pasó por la regresión F-CORTE exacta. CAT-02 pasa en M14 con el catálogo QA etiquetado y las rutas habituales. El catálogo comercial sigue excluyendo P-COPA. A11Y-01…04 y PERF-01/03/04 permanecen NOT RUN porque las evidencias parciales no cubren el caso completo. PERF-02 se conserva como medición local del servidor de desarrollo, no rendimiento de producción.

### P0 abiertos tras la Misión 14

Quedan **11 P0 abiertos**. **BLOCKED** WEB-01, WEB-03, UX-01, UX-03, ADM-01, ADM-02, ADM-05, ADM-06, UX-05. **NOT RUN** SEC-04, SEC-05. CAT-01 y CAT-03 pasan con evidencia local. PERF-02 conserva su resultado histórico.
