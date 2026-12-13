# ROSINELDA · implementación de identidad oficial

> **Rama pública saneada.** Los resultados siguientes corresponden al proyecto privado de concurso. Este candidato usa iconografía genérica y deja el índice de medios vacío.

**Misión 11 · actualización del organizador: 2026-12-11**

## Autoridad y archivos disponibles

Los siete HEX confirmados en el mensaje del propietario son obligatorios y sustituyen las propuestas de la Misión 07. El concepto «De la paila a la copa» se mantiene. El organizador confirmó que el Vibe Pack corresponde a los recursos entregados por Rosinelda.

La carpeta autorizada incluye `rosinelda_logo_Color.svg`, `Guía visual · La Rosinelda.pdf` y `MyriadPro-Bold.otf`. Se leyó la guía, que confirma los siete HEX exactos, Myriad Pro comercial y Open Sans como alternativa. Solo se recibió el peso Bold; no se copió ni distribuyó el OTF porque falta confirmación de licencia web.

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

El OTF de Myriad Pro no se incorpora. Mientras no se confirme licencia web, Open Sans encabeza la pila local con fuentes del sistema como respaldo. El navegador no solicita archivos tipográficos externos.

`src/components/brand/rosinelda-logo.tsx` usa el SVG oficial en EXPERIENCE, POS, Manager y autenticación, con el arte original sin redibujar. Se conserva el `viewBox`, colores, trazados y proporciones. La pila local funciona sin red.

## Superficies revisadas

- **EXPERIENCE:** titular «De la paila a la copa», composición editorial, acentos equilibrados y placeholder explícito. Se verificó escritorio (1600 px) y catálogo móvil (390 px). Solo usar medios con autorización específica para el concurso; autorización de concurso no equivale a publicación comercial permanente.
- **POS:** tarjetas con nombre, precio y disponibilidad jerarquizados, pedido sticky en escritorio y resumen fijo con total en móvil, controles de 44 px y estados diferenciados por icono/texto y color. Se revisó a 320, 390 y 1366 px; «Revisar pedido» mueve foco al carrito, sin crear una venta.
- **MANAGER:** navegación con densidad operativa, cuatro métricas diferenciadas, estados de inventario/facturas y estados vacíos; los datos siguen procediendo de la API persistente. Se revisó a 320, 390 y 1366 px.
- **Autenticación:** la pantalla integra el SVG y conserva los controles existentes. El fixture de administrador inició sesión y llegó al dashboard local mediante el formulario protegido.

La interacción especial que se menciona en las bases sigue sin detalle. Se conservan las interacciones existentes; no se crea una interacción oficial por suposición.

## Recursos del concurso y menú candidato · Misión 13

El organizador confirmó que las fotografías y videos originales optimizados de Google Drive forman parte del Vibe Pack y deben utilizarse en el contexto del concurso. `scripts/prepare-contest-media.mjs` verifica los hashes de origen contra `../../documentacion/media-manifest.json` y prepara 63 variantes WebP de 21 fotografías (2.147.306 bytes totales) bajo `../../recursos/media-optimized`; ninguna imagen ni video original se copia al repositorio Git. Las fichas usan las asociaciones exactas del manifiesto; entradas sin foto asociada mantienen el fallback. Las fotos se usan en portada, catálogo y detalle; los videos están en disclosure por producto, con `preload="none"`, controles y póster de la misma ficha.

Para esta sesión se habilitó una ruta de vista previa solo de desarrollo con `ROSI_CONTEST_MEDIA_LOCAL_PREVIEW=1`, host loopback y `NODE_ENV=development`. HTTP local verificó foto WebP 640 con 200 y segmento de video con `Range` 206 (1.024 bytes). Esto no autoriza publicación comercial: no desplegar ni subir medios a Blob hasta obtener autorización expresa del propietario para el destino y alcance permanentes. La procedencia se conserva en el manifiesto privado local; los metadatos públicos generados contienen solo ID de ficha, descripción accesible y dimensiones, sin enlaces de Drive ni hashes originales.

El menú lateral móvil animado es una propuesta candidata del proyecto, no una interacción asignada por el organizador. La descripción de la interacción específica en las bases sigue sin aclaración expresa. El menú implementa apertura/cierre con teclado, foco inicial y retorno, trampa Tab dentro del diálogo, Escape, bloqueo de scroll y `prefers-reduced-motion`; se mantendrá marcado como candidato hasta recibir especificación oficial.

## Estado de entrega

- Local: desarrollo y validación únicamente. El SVG está preparado como asset estático; los derivados de fotos y videos permanecen fuera del repositorio.
- Vibe Pack: PDF, SVG, paleta, fotos y videos usados en preview local de concurso; Open Sans permanece como alternativa.
- Pendiente: autorización explícita del propietario para publicación efectiva; licencia web Myriad Pro; definición del organizador sobre interacción específica. No se publicaron medios ni se desplegó.
