# SOLQARYN — QA-UI-01 | Certificación del lote 11

Fecha: 2026-12-09 (Honduras). Alcance exclusivo: repositorio solqaryn/Solqaryn, rama qa, QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT.

## Resultado

**CERTIFICADAS: /productos/1 y /productos/1/variantes, en el alcance combinado de QA-UI-01.** Matriz: 38 de 150; 112 pendientes. Las cinco rutas de Productos quedan cerradas en este punto. No implica certificación del punto QA-UI-01 completo ni del entorno productivo.

## Evidencia causal y equivalencia

- Código local: bf2885fd8b48db58fcd2be7c3879cb467407bc0e, run [48441056963](https://github.com/solqaryn/Solqaryn/actions/runs/48441056963), SUCCESS intento 1, diez trabajos. 608 casos funcionales en cuatro grupos, 105 regresiones visuales, 2740 pruebas backend; Scope Lock aprobado. Marcadores de los cuatro grupos: QA_LOTE11_FORMULARIOS_PERSISTIDOS, QA_LOTE11_DETALLE_IDENTIDAD, QA_LOTE11_VARIANTES_IDENTIDAD_PERSISTIDA, QA_LOTE11_AJUSTE_FORMAL_DESDE_PRODUCTO = PASS.
- Cierre LIVE: 75bcabf614dafa4ed69277d2ca79f70bd353d3a7, run [48466941511](https://github.com/solqaryn/Solqaryn/actions/runs/48466941511), SUCCESS intento 1; plan 148881249647, LIVE 148881471066, cierre 148882515955. El plan comprobó cuatro ZIP anteriores y equivalencia causal de las 16 resoluciones, el resultado LIVE aprobó ambas rutas y el cierre exigido. Scope Lock PASS.
- Artefacto [16363554904](https://github.com/solqaryn/Solqaryn/actions/runs/48466941511/artifacts/16363554904), 751 bytes; SHA-256 7bb61a8d9808937b237aea6b1a952c504fd3b0c9384e0fbf029b876146a3f250. ZIP descargado y hash contrastado; contiene qa-ui01-lote11-residual-live.json. Identidad inicial: frontend y backend 4e10dbda1153a80a207f0080e0f09be009e8abe7. Identidad final: backend igual, frontend 75bcabf614dafa4ed69277d2ca79f70bd353d3a7; equivalencia de árboles comprobada por el gate. Los cambios desde el código aprobado se limitan a orquestación y evidencia.

## Resultados diferenciados

| Control | Entorno controlado | QA desplegado |
| --- | --- | --- |
| Identidad y recuperación | Cambio de producto, empresa y rutas inválidas | Identidad, recuperación, guard y contexto verificados |
| Ajuste físico formal | Borrador, confirmación y stock de 5 a 7; variante y almacén exactos | No aplicó: variante inactiva y producto no simple |
| Edición de variante | PUT persistido, cantidad física intacta, cambio de identidad | No había variante comercial disponible |
| Descarga | Blob y nombres, autorización y endpoint específico/respaldo, rechazo de identidad ajena | Galerías vacías, cero descargas efectuadas |
| Eliminación y estado | Controles de autorización, restricciones de stock y regresiones de backend | No había variante comercial elegible |
| Responsive | 16 anchos, cuatro grupos | 16 anchos por cada ruta |
| Seguridad | RBAC, identidad, aislamiento, rechazo y regresión | Autenticado, anónimo denegado, empresa verificada, cero escrituras |

El registro LIVE fue poblado con una variante inactiva y sin imágenes, no hubo un segundo producto. Se validaron los estados reales aplicables, sin sembrar información ni cambiar permisos o datos para forzar casos positivos. Esta certificación combina evidencia funcional controlada y equivalencia autenticada desplegada; no declara descargas reales de Cloudinary ni mutaciones positivas LIVE no ejecutadas.

## Continuidad

Se preservan las 36 certificaciones previas; el total asciende a 38/150. Selección del siguiente lote: /almacenes/nuevo, /almacenes/1/editar, /ubicaciones-almacen/nueva y /ubicaciones-almacen/1/editar, pendientes de su propio recorrido. Registro documental exclusivamente; no requiere nueva ejecución de regresión por equivalencia de aplicación, dependencias, pruebas y esquema. No se modifica ninguna otra rama o automatización. Rollback: revert del registro documental.
