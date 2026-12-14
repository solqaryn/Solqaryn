# QA-UI-01 — Lote 41: catálogo y categorías públicas

## 2026-12-14 Honduras — Lote 41: CI aprobado, verificación LIVE dirigida

- [CI causal 49401860864](https://github.com/solqaryn/Solqaryn/actions/runs/49401860864) SUCCESS, intento 1, SHA `f9169ea73b31aa86c428fbe5eecd36a4feada213`: 10 jobs activos aprobados, 54 omitidos por plan; Scope Lock, backend, frontend, auditorías, 16 anchos y smoke. Los artefactos 16815576329 y 16814350915 conservan regresión de navegador y backend. Vercel QA status SUCCESS para el SHA causal. El smoke no acredita SHA servido ni operaciones funcionales de las cuatro rutas.
- Se incorpora `.github/workflows/qa-ui01-lote41-public-live.yml` y arnés de lectura `.github/qa/qa-lote41-public-live.mjs`: equivalencia causal del árbol de aplicación, identidad estable, navegación real, reconciliación UI/API, filtros de ofertas y categoría, búsqueda vacía, 404 real, acceso anónimo rechazado a catálogo privado, 16 anchos, solicitudes no lectoras interceptadas y prohibidas. No usa datos sintéticos publicados, secretos ni operaciones de escritura. Sintaxis JS, YAML y Python comprobada localmente; ejecución LIVE por acreditar en GitHub. Se mantiene 105/150, 54/54 prioritarias y lotes 01–40 certificados; lote 41 EN_VALIDACIÓN, lote 42 en cola sin publicación. Sin cambios en aplicación, arquitectura, esquema, IAM o proveedores. Reversión por revert.

## 2026-12-14 — Lote 41: catálogo, ofertas y categorías públicas (en validación)

- Alcance: `/tienda/productos`, `/tienda/ofertas`, `/tienda/categorias`, `/tienda/categoria/demo` (patrón dinámico; fixtures locales y slug publicado real en LIVE). Base certificada 105/150 rutas, 54/54 prioritarias, lotes 01–40 intactos. Siguiente lote en cola, sin publicar: portada y detalle público de producto.
- Se invalidan datos de catálogo de la fuente anterior antes de cargar las categorías, se cancelan consultas de productos de la categoría anterior al cambiar recurso, se valida página contra el total de la consulta nueva y se incorpora recuperación explícita del catálogo de categorías. Un envelope fallido de categoría ya no se interpreta como HTTP 404: se muestra error recuperable; 404 e identificador inválido conservan su estado propio.
- Se agregan tres recorridos E2E dirigidos: cambio de fuente con solicitud demorada, recuperación de categorías y filtro obligatorio de ofertas con 16 anchos, y recuperación de envelope fallido de categoría. Se ejecuta la regresión de las fases 2 y 3 en el CI existente, junto con los controles ordinarios aplicables. No se altera autorización, backend, EF, schema, configuración de tienda ni contratos HTTP. No se ejecuta pago, pedido, WhatsApp ni proveedor externo.
- Pendiente: CI causal del lote 41 y LIVE público sobre despliegue equivalente, conciliación de datos, navegación, estados poblado/vacío/no encontrado, filtros, aislamiento de acceso público y ausencia de escrituras. No se certifica por anticipado ni se inicia una segunda publicación mientras este lote esté abierto. MAPA_ARQUITECTURA: SIN_CAMBIO. Reversión por revert.

### Criterios de cierre

CI y evidencia LIVE del mismo árbol de aplicación; ningún estado NOT_RUN se convierte en PASS. Si no existe categoría publicada en QA, el caso poblado queda pendiente; no crear datos públicos ni modificar el catálogo real sin alcance autorizado. Mantener las 105 rutas anteriores y los 40 lotes certificados.
