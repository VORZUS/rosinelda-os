# ROSINELDA · implementación de identidad oficial

**Misión 11 · actualización del organizador: 2026-12-11**

## Autoridad y archivos disponibles

Los siete HEX confirmados en el mensaje del propietario son obligatorios y sustituyen las propuestas de la Misión 07. El concepto «De la paila a la copa» se mantiene. El organizador confirmó que el Vibe Pack corresponde a los recursos entregados por Rosinelda.

La carpeta autorizada apareció después de la primera inspección e incluye `rosinelda_logo_Color.svg`, `Guía visual · La Rosinelda.pdf` y `MyriadPro-Bold.otf`. Se leyó la guía, que confirma los siete HEX exactos, Myriad Pro comercial y Open Sans como alternativa. Solo se recibió el peso Bold; no se copió ni distribuyó el OTF porque falta confirmación de licencia web.

El SVG se analizó como XML con DTD prohibido y resolución externa desactivada. El archivo contiene 37 trazados, cero scripts, cero atributos `on*`, cero `foreignObject`, cero referencias activas externas y cero imágenes embebidas. Su `viewBox` original es `0 0 2272 2364`. Antes de integrar, se verificó SHA-256 idéntico entre fuente y copia. Quedó publicado como recurso estático local en `public/brand/rosinelda-logo-color.svg`; los originales no se modificaron.

La documentación disponible tampoco contiene las descripciones de los hallazgos `AUD-01` a `AUD-07`. No se asigna un resultado inventado a esos IDs. La revisión por temas de Misión 11 queda registrada aquí y en `OVERNIGHT_REPORT.md`.

## Paleta y uso

| Token | HEX | Uso actual |
|---|---|---|
| `--ros-brown` | `#61340E` | Texto, navegación y superficies de acción operativas. |
| `--ros-brown-light` | `#875C38` | Texto secundario y bordes. |
| `--ros-beige` | `#D9C090` | Superficies de apoyo. |
| `--ros-red` | `#BB1F34` | Acción primaria pública, errores y foco. |
| `--ros-yellow` | `#FBD356` | Acentos y estados de atención, con texto marrón. |
| `--ros-sky` | `#7DCBE3` | Paneles informativos, con texto marrón. |
| `--ros-white` | `#FFFFFF` | Fondo y tarjetas. |

El fondo blanco y los grandes bloques beige/celeste equilibran el rojo y amarillo. No se usa el rojo sobre amarillo en texto pequeño. Contrastes AA comprobados: marrón/blanco 10.47:1, marrón claro/blanco 5.80:1, rojo/blanco 6.25:1, marrón/amarillo 7.26:1, marrón/beige 5.93:1, marrón/celeste 5.75:1. `tests/unit/brand-tokens.test.ts` protege los HEX exactos y combinaciones de texto.

## Tipografía y logotipo

El OTF de Myriad Pro no se incorpora. Mientras no se confirme licencia web, el layout solicita Open Sans en Google Fonts y conserva una pila sans del sistema para fallback. Este recurso remoto requiere conexión del navegador; en modo sin conexión se usa el fallback.

`src/components/brand/rosinelda-logo.tsx` usa el SVG oficial en EXPERIENCE, POS, Manager y autenticación, con el arte original sin redibujar. Se conserva el `viewBox`, colores, trazados y proporciones. Se solicita Open Sans a Google Fonts y se mantiene fallback sans del sistema para uso sin red.

## Superficies revisadas

- **EXPERIENCE:** titular «De la paila a la copa», composición editorial, acentos equilibrados y placeholder explícito. Se verificó escritorio (1600 px) y catálogo móvil (390 px). Solo usar medios con autorización específica para el concurso; autorización de concurso no equivale a publicación comercial permanente.
- **POS:** tarjetas con nombre, precio y disponibilidad jerarquizados, pedido sticky en escritorio y resumen fijo con total en móvil, controles de 44 px y estados diferenciados por icono/texto y color. Se revisó a 320, 390 y 1366 px; «Revisar pedido» mueve foco al carrito, sin crear una venta.
- **MANAGER:** navegación con densidad operativa, cuatro métricas diferenciadas, estados de inventario/facturas y estados vacíos; los datos siguen procediendo de la API persistente. Se revisó a 320, 390 y 1366 px.
- **Autenticación:** la pantalla integra el SVG y conserva los controles existentes. El fixture de administrador inició sesión y llegó al dashboard local mediante el formulario protegido.

La interacción especial que se menciona en las bases sigue sin detalle. Se conservan las interacciones existentes; no se crea una interacción oficial por suposición.

## Estado de entrega

- Local: desarrollo y validación únicamente. El SVG está preparado como asset estático del repositorio; no se publicó ni desplegó.
- Vibe Pack: PDF y SVG inspeccionados, paleta y logo integrados. Interacción mencionada en bases sin especificación disponible.
- Pendiente: compartir criterios AUD-01…07, confirmar licencia web para Myriad Pro (si se pretende usarla) y documentar permisos separados de medios para concurso y publicación comercial.
