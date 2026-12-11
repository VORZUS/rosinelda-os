# ROSINELDA · implementación de identidad oficial

**Misión 11 · actualización del organizador: 2026-12-11**

## Autoridad y archivos disponibles

Los siete HEX confirmados en el mensaje del propietario son obligatorios y sustituyen las propuestas de la Misión 07. El concepto «De la paila a la copa» se mantiene. El organizador confirmó que el Vibe Pack corresponde a los recursos entregados por Rosinelda.

La carpeta autorizada `<workspace>\recursos\vibe-pack` no está presente en el entorno local; por ello no se encontró `rosinelda_logo_Color.svg`, `Guía visual · La Rosinelda.pdf` ni `MyriadPro-Bold.otf` en esa carpeta. No se leyó ni copió la fuente comercial encontrada fuera de esa ruta, no se derivó un logo de otro documento y no se intentó reconstruir la guía. Sin el SVG no es posible comprobar su seguridad ni publicarlo en `public/` de forma responsable.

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

El componente de marca queda como texto «La Rosinelda» hasta recuperar el SVG autorizado. No se muestra un icono genérico como logotipo, no se redibuja el SVG y no se referencia una ruta de archivo inexistente. Cuando esté disponible, validar el XML antes de copiarlo: sin `<script>`, atributos `on*`, `foreignObject`, enlaces externos, recursos de imagen o entidades; conservar el `viewBox`, colores, trazados y proporciones.

## Superficies revisadas

- **EXPERIENCE:** titular «De la paila a la copa», composición editorial, acentos cálidos y placeholder explícito. Solo usar medios con autorización específica para el concurso; autorización de concurso no equivale a publicación comercial permanente.
- **POS:** tarjetas con nombre, precio y disponibilidad jerarquizados, pedido sticky, total destacado en marrón, controles de 44 px y estados diferenciados por icono/texto y color.
- **MANAGER:** navegación con densidad operativa, cuatro métricas visualmente diferenciadas y estados de inventario/facturas; los datos siguen procediendo de la API persistente.
- **Autenticación:** pantalla de acceso consistente con la paleta y controles existentes.

La interacción especial que se menciona en las bases sigue sin detalle. Se conservan las interacciones existentes; no se crea una interacción oficial por suposición.

## Estado de entrega

- Local: únicamente desarrollo y validación. No se publicó ni desplegó.
- Vibe Pack: paleta recibida en el mensaje del propietario; archivos locales SVG/PDF ausentes; interacción aún no especificada.
- Pendiente para integración total: restaurar los tres archivos dentro de la ruta autorizada, adjuntar las descripciones AUD-01…07 y obtener autorización separada de medios para concurso y publicación comercial.
