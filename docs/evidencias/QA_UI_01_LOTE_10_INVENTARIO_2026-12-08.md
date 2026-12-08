# QA-UI-01 — Lote 10: inventario

## 2026-12-08 Honduras — Lote 10: seis listados de inventario

Base aplicativo `db72dffe4a5d7e57acdba994c8a1c9eadba97f12` (lote 09). Trabajo agrupado sobre /inventario/movimientos, /inventario/transferencias, /inventario/conteos, /inventario/reservas, /inventario/ajustes y /inventario/existencias. Se protege la información y los permisos contra cambios de membresía; se rechazan páginas equivocadas, registros duplicados y respuestas inconsistentes; se corrigen cargas dependientes del Kardex, catálogos y rangos inválidos, navegación desde datos obsoletos, y confirmación de estado e identidad al confirmar/anular ajustes. No se modifica backend, DDL, permisos concedidos ni datos LIVE. Se conserva la evidencia anterior y el contrato de trazabilidad (Editar).

Se preparan 12 casos E2E por grupo (seis nuevos más seis regresiones, 48 ejecuciones dirigidas), 16 anchos en los nuevos casos, unitarias de reservas con contratos completos y dos regresiones nuevas, compilación, smoke y equivalencia causal de las 2731 pruebas backend. LIVE: seis lecturas reales, estado poblado o vacío explícito, guard anónimo, identidad por capa, 16 anchos y cero escrituras. No se certifican los recorridos de alta/edición/transiciones no ejercitados por esta tanda ni se incrementa la matriz. No se ejecutó compilación local. No activar el lote mientras 48138044688 tenga validación LIVE pendiente, porque ambos usan la misma rama y despliegue QA. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Recuperación causal del lote 10

El run 48140819437 (SHA 16ebdc5ea53931432480ea5eda458a529411c2e6) falló antes de ejecutar controles funcionales: el plan contenía terminología de identidad retirada. Se corrige el texto y la selección causal del changeset de recuperación; se verifican el run fallido, sus jobs omitidos, el changeset original, la matriz y la equivalencia exacta del frontend/backend. Se mantiene el Scope Lock original y se requieren CI, barrido dirigido, smoke, LIVE y cierre. No se acredita ninguna ruta adicional ni se alteran datos, migraciones o infraestructura. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Recuperación de higiene del lote 10

El run 48144375954, SHA `aeb246e4e9aa5c62bee1345735b7656e1f9d7ba5`, confirmó Scope Lock, autoevaluación de catálogos e identidad; el plan falló por una línea vacía adicional al final de la evidencia. Se corrige el EOF y se acredita la cadena exacta de ambos intentos fallidos, conservando la comprobación de higiene del cambio nuevo y del lote completo frente a su base original. No se sustituyen controles ni se certifican rutas. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Reparación funcional de Ajustes del lote 10

El run 48146462430, SHA `832daf64b8b0172df9bda67628f7099b0217baf6`, aprobó plan, Scope Lock/higiene, equivalencia backend y smoke; fallaron frontend y los cuatro grupos responsive por TS2339 en Ajustes: el botón de cerrar mensaje intentaba escribir una señal derivada de solo lectura. Se conecta al método cerrarMensaje, que limpia únicamente la señal privada de origen y conserva la proyección condicionada a la membresía. Se conserva el historial causal y se exige nuevamente la compilación y los controles afectados; no se alteran pruebas, permisos, datos ni esquema. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Recuperación visual acotada del lote 10

Run 48147500436, SHA `388cdcdc5f1a9c97fdb67103bd11f02961865d7c`: compilación de producción, presupuestos, unitarias, cuatro grupos responsive (48 casos), backend y smoke aprobados. La regresión visual tuvo 75 aprobados y 30 fallidos: fixtures de Ajustes, Existencias y catálogo Kardex devolvían tamaños 20, 20 y 10 en vez de 10, 25 y 100 solicitados. Se corrigen solo los datos simulados de esos recorridos y se añaden comprobaciones de solicitud; no se modifica la aplicación ni se eliminan aserciones. Se acredita la equivalencia de código, jobs, artefactos y resultados anteriores; se ejecutan los 30 fallos exactos y LIVE pendiente. No se acreditan rutas adicionales. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Reparación de definición del lote 10

GitHub rechazó las definiciones 48152036929 y 48152034215 del SHA `9c9641ed36f6b51dfd67668999ce2fd364aeb6f8` antes de ejecutar trabajos. Se reconstruye qa-ci desde su último contenido válido, conservando el nuevo input, un solo job dirigido y un solo job ordinario; la expresión de selección de 30 casos permanece íntegra. No se modifica código de aplicación ni fixtures en esta reparación; se mantiene la equivalencia causal y el cierre obligatorio. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.
