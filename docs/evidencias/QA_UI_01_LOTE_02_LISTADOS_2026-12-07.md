# QA-UI-01 — Lote 02: cinco listados prioritarios

Fecha: 2026-12-07, Honduras.
Base QA: `f2e8b6725f78f21324063cb6ba8e29d186fa931c`.

## Alcance y motivo

Se seleccionan cinco listados de las 54 rutas prioritarias por el patrón común de CRUD administrativo, dependencias y permisos de mutación. Se preserva el lote 01 certificado. No se transfieren evidencias ni certificaciones de una ruta a otra.

## Implementación

- Listados de categorías, sucursales, proveedores, clientes y tipos de cliente: respuesta de activación/desactivación validada por éxito explícito, identificador y estado solicitado; DELETE validado por éxito explícito y contrato de objeto vacío.
- Una operación a la vez por listado, incluyendo la espera de la confirmación; revalidación de contexto y permiso efectivo, y descarte de respuestas obsoletas.
- Recarga del listado desde el servidor; mensajes de error cuando el resultado no puede acreditarse. Se mantienen las restricciones de registros de sistema, predeterminados y asignados en tipos de cliente, y la recuperación de página en sucursales.
- Backend y esquema sin modificación. No se realizan escrituras sobre datos QA LIVE. Las regresiones E2E usan el entorno desechable del flujo coordinado existente.

## Evidencia pendiente

La prueba unitaria dirigida valida el contrato de mutación, cancelación, exclusión de concurrencia, revocación y contexto. Los cinco recorridos E2E incorporan confirmación/cancelación, rechazo de respuesta incoherente, activación/desactivación reales y eliminación lógica con verificación del servidor. No se presume éxito de CI antes de su conclusión. Para cada ruta resta reconciliar el resultado causal con los permisos granulares, estados/dependencias aplicables y la equivalencia LIVE. Ninguna ruta de este lote se declara certificada por el changeset.

| Ruta | Estado integral |
|---|---|
| /categorias | NO CERTIFICADA |
| /sucursales | NO CERTIFICADA |
| /proveedores | NO CERTIFICADA |
| /clientes | NO CERTIFICADA |
| /tipo-clientes | NO CERTIFICADA |

Conteo integral previo conservado: 5/150. No se toca DEV, MAIN, PROD, R1 ni las automatizaciones.
