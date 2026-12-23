# QA P4 — Identidad y ERP como autoridad única

Estado: candidato sujeto a pruebas causales y verificación desplegada QA.

- El registro publicado resuelve la empresa de cada solicitud, no el navegador ni la sesión. La respuesta incorpora un ámbito de partición estable por empresa que no confiere autorización. La nueva frontera compara dicho ámbito con la empresa resuelta por la API en cada operación. Un slug reasignado bloquea solicitudes del contexto previo; carrito, recibos y sesiones se segregan por ámbito y origen del navegador; no se importan claves históricas por slug.
- Se conserva la proyección de catálogo del ERP, sus precios, marcas, imágenes y existencias. La URL legible basada en nombre admite una coincidencia inequívoca dentro de una empresa y rechaza ambigüedad; la forma canónica con ID se conserva por estabilidad histórica. No hay catálogo duplicado, fuentes demo ni fallback empresarial en QA pública.
- La caché incluye empresa y todos los filtros tipados; cambios del ERP invalidan los segmentos de disponibilidad, imágenes, precios, categorías e identidad. Se conservan las escrituras exclusivamente en el ERP y la revalidación fiscal/comercial del checkout. Se evita compartir DbContext en consultas concurrentes de promociones.
- Se depura la terminología visible de los componentes públicos, sin alterar datos comerciales aportados por la empresa ni rutas internas administrativas. El título y las direcciones siguen la identidad verificada. Las operaciones resueltas y privadas no se cachean en HTTP.
- Sin migración, cambios DNS, IAM, cobros reales ni promoción a producción. Reversión de código por revert; las pruebas se realizan sobre MySQL desechable y QA con fixtures temporales, nunca sobre DEV o Main.
