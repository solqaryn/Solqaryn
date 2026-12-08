# SOLQARYN — QA-UI-01 lote 06: almacenes y ubicaciones

## 2026-12-08 Honduras — Inicio del lote 06: almacenes y ubicaciones internas

Autorización vigente del propietario para continuar QA-UI-01, base `aa38d28920ffe0d5fc98c5045b913cc2ce513bbd`, 20/150 certificadas (20/54 prioritarias). Se seleccionan /almacenes y /ubicaciones-almacen, sus filtros, listados, formularios modales y dependencias jerárquicas. Ambas rutas permanecen NO CERTIFICADAS hasta resultado causal completo.

Se corrigen defectos funcionales de los listados: una respuesta HTTP 200 con success=false o datos incoherentes podía aparentar éxito en activar, desactivar o eliminar; no había recuperación explícita de catálogos rechazados ni de padres dependientes. Se incorpora confirmación y serialización institucional de mutaciones, validación de identificador, estado y envelope, lectura posterior sin repetición automática de escrituras, comprobación de contexto y permisos, recuperación de catálogos y descarte de opciones obsoletas. Los formularios validan respuestas de catálogos y detalle antes de habilitar guardado, protegen identidad y contexto, conservan la relación histórica permitida, bloquean nombres y códigos de sólo espacios, permiten reintentar cargas y verifican el guardado confirmado. En ubicaciones se conserva la propiedad inmutable del almacén y se cancela la lectura de padres obsoleta. Sin cambios de backend, esquema, permisos, dependencias ni infraestructura.

Una ejecución coordinada: plan causal, preservación de 20 certificaciones y 2731 pruebas backend por equivalencia exacta, regresión frontend, smoke y seis casos dirigidos por cuatro grupos (24 casos previstos). En MySQL descartable se comprueba alta, edición, filtros, catálogo dependiente, respuesta de mutación rechazada, activación/desactivación y eliminación lógica de registros de prueba. LIVE sólo lectura de negocio, identidad de árboles, autenticación, guardia anónima, recuperación de catálogos, filtro real vacío, formularios de alta, 16 resoluciones de listado y modal. Se valida edición y galería con registros reales cuando existan y catálogo padre cuando exista almacén autorizado. El informe separa esos estados; la ausencia de datos poblados no certifica operaciones omitidas. No se crean almacenes ni sucursales LIVE sin comprobar sus dependencias y autorización; no se modifican registros preexistentes. Si falta un escenario obligatorio, se registra la brecha y permanece sin certificar.

Compilación y recorridos pendientes del resultado de GitHub; no se afirma prueba local. Rollback por revert. MAPA_ARQUITECTURA: SIN_CAMBIO.

## Dictamen vigente

| Ruta | Estado |
|---|---|
| /almacenes | NO CERTIFICADA |
| /ubicaciones-almacen | NO CERTIFICADA |

Contador vigente 20/150. Objetivo 22/150 únicamente tras cierre integral de ambas rutas.
