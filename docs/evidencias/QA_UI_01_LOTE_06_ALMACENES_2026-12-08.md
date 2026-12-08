# SOLQARYN — QA-UI-01 lote 06: almacenes y ubicaciones

## 2026-12-08 Honduras — Recuperación de regresión unitaria del lote 06

[Run 48070286804](https://github.com/solqaryn/Solqaryn/actions/runs/48070286804), SHA `3a01ff29f969e2cdf6945f15066fe7c4fc519519`, 35 jobs: ocho aprobados, dos fallidos y 25 omitidos. Plan 147490992836, smoke 147491287193, higiene 147491287375, backend 147491287457 y los cuatro barridos 147491287403, 147491287496, 147491287530, 147491287745 aprobados. Verificados los seis casos exactos por grupo mediante logs, 24/24 y 16 resoluciones. Frontend 147491287435: 11 grupos unitarios anteriores aprobados; grupo de operaciones financieras, físicas y configuración, 55 casos aprobados y cuatro fallidos en ubicaciones-almacen-list.component.spec.ts. El cierre 147494163169 bloqueó correctamente el resultado; LIVE 147494163009 no se ejecutó.

Causa: el doble de TenantContextService devolvía un objeto nuevo en cada consulta, contrario al contexto inmutable y estable verificado de producción; las filas simuladas sólo contenían id y los catálogos carecían del envelope y propietario requeridos. Se corrige el contrato de las pruebas con contexto estable y filas completas, conservando todas las aserciones originales de concurrencia, cancelación y recuperación. Se agregan dos regresiones: respuesta de fila inválida y sustitución de identidad, y rechazo de padres de otro almacén con recuperación correcta. No se retira ninguna validación del producto; el único archivo frontend modificado es el spec unitario.

La recuperación exige procedencia y changeset exactos, comparación de todo el frontend salvo ese spec, backend idéntico, identidad del run original y sus 35 jobs, verificación de los 24 casos aprobados y pasos unitarios aprobados mediante sus registros. Se preservan los 11 grupos previos y los 55 casos del grupo fallido; se ejecuta el archivo corregido con seis pruebas, regresiones aún pendientes, compilación y navegador, y LIVE obligatorio. Se repiten lint, auditoría de dependencias, smoke e higiene por vigencia. Se admite identidad frontend desplegada con el árbol exacto del intento anterior sólo si la única diferencia frontend es ese spec; no se altera la comprobación backend. No se modifican registros LIVE, infraestructura, esquema ni código aplicativo en esta recuperación. Si el catálogo LIVE carece de registros poblados, el resultado se mantiene explícitamente no certificado para los escenarios no ejecutados. 20/150 rutas certificadas hasta acreditar ambas rutas. No se ha ejecutado compilación local. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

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
