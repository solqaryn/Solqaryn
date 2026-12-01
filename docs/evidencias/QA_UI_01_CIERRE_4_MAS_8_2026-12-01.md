# QA-UI-01: cierre coordinado de cuatro y ocho rutas

**Estado: evidencia parcial reconciliada; V10 pendiente de validación y aplicación autorizada. No certificado integralmente.** Rama `qa` exclusivamente. Las verificaciones previas de recuperación de listados no sustituyen las operaciones ni el aislamiento.
- Lote de cuatro: [46561647571](https://github.com/solqaryn/Solqaryn/actions/runs/46561647571), 16/16 escenarios dirigidos en `32ef51e2`.
- Lote de ocho: [46563642986](https://github.com/solqaryn/Solqaryn/actions/runs/46563642986), 32/32 escenarios dirigidos en `9f731587`.
- Cotizaciones/Pedidos: [46565710644](https://github.com/solqaryn/Solqaryn/actions/runs/46565710644), ensayo MySQL A/B del repositorio de lectura paginada en `a66e58d`. No demuestra por sí solo todas las acciones ni el estado desplegado.

| Ruta | Evidencia necesaria además del listado verde |
| --- | --- |
| Cuentas por cobrar | Factura ficticia con saldo exacto, estado vacío real, exclusión de estados no cobrables, lectura autorizada y alcance empresarial. El listado en sí no escribe. |
| Solicitudes de compra | Alta, edición, envío, aprobación y rechazo con persistencia, catálogo de productos/proveedores y respectivos permisos. |
| Centros de costo | Alta y edición, catálogo de sucursales, activación/desactivación, eliminación lógica, unicidad por empresa y A/B para los cuatro tipos. No cerrar sin solución de propiedad. |
| Cotizaciones | Datos y vacío, alta/edición, envío, resolución y conversión o duplicación según permiso; datos y acciones separados por empresa. |
| Facturas de proveedor | Edición de borrador, registro/anulación, validación de orden, proveedor, recepción y totales; aislamiento A/B. |
| Notas de crédito de proveedor | Alta/edición, registro/anulación, saldo e integridad con factura y devolución; aislamiento A/B. |
| Devoluciones a proveedor | Alta/edición, confirmación/anulación con inventario y referencias a recepción/factura; aislamiento A/B. |
| Pedidos de venta | Alta desde cotización, detalle/edición, reserva, facturación y anulación según estado; aislamiento por empresa y roles. |
| Evaluaciones de proveedor | Generación desde recepción materializada, reejecución idempotente, detalle y filtros; permisos y alcance empresarial. |
| Devoluciones de clientes | Alta, confirmación/anulación, cantidades, saldo o inventario según resolución; aislamiento A/B. |
| Movimientos de inventario | Kardex persistido con filtros, detalle y vacío real, sin escribir desde esta vista; aislamiento de movimientos y catálogos. |
| Cuentas por pagar | Generación desde factura registrada, aplicación/reversión de asiento ficticio, saldos e idempotencia, anulación según estado; aislamiento A/B. |

La prueba en preparación usa Playwright, el servidor real del runner y MySQL descartable. Habilita empresas A y B y una identidad lectora sin permiso de escritura en ese entorno. Verifica una fila conocida, empresa vacía separada, permiso de lectura y rechazo sin autenticación, sin imprimir filas. Las operaciones de referencia, la cobertura de cada permiso y los datos de ambas empresas deben revisarse antes de publicar la corrida de cierre. No simula éxitos ni permite cambiar el contexto de una instalación en servicio.

## Propiedad de Centros de costo

El modelo actual no acredita propiedad explícita para Departamento, Proyecto o Unidad de negocio, que no tienen sucursal. El control de sucursal debe respetarse, pero no puede asignar empresa a los otros tipos. El diseño requiere un propietario empresarial aplicado desde el contexto autenticado, consistencia con la sucursal cuando aplique y unicidad de código activo por empresa. El inventario y mapeo de registros históricos deben hacerse por separado con evidencia verificable; nunca asignar al azar ni exponer registros sin propietario válido. Una prueba sobre datos sintéticos no autoriza cambios de esquema o datos en un entorno servido.

## Reconciliación de evidencia — 2026-12-01

En `b0104b60d2c786a5e990e1e942506792b73774bb`, [Chromium 46641192018](https://github.com/solqaryn/Solqaryn/actions/runs/46641192018) registró 78/79 en cada uno de los cuatro grupos (312/316). Jobs: 142620470532, 142620471016, 142620471067 y 142620471147. El único escenario fallido en cada grupo fue el cierre real 4+8, exclusivamente en el conteo de Centros de costo para la empresa B, que debía estar vacía. Los 48/48 escenarios dirigidos de listados (12 rutas x 4 grupos) pasaron; las otras 11 rutas del cierre completaron las comprobaciones ejercidas (44/48 comprobaciones por ruta/grupo). [CI 46641191869](https://github.com/solqaryn/Solqaryn/actions/runs/46641191869), [certificación viva 46641191897](https://github.com/solqaryn/Solqaryn/actions/runs/46641191897), [MySQL 46641192066](https://github.com/solqaryn/Solqaryn/actions/runs/46641192066) y [Oracle 46641191833](https://github.com/solqaryn/Solqaryn/actions/runs/46641191833) concluyeron SUCCESS sobre ese SHA.

**Lote 4:** tres rutas acreditadas en el alcance efectivamente ejercitado; Centros de costo bloquea el cierre. **Lote 8:** ocho listados y las comprobaciones reales ejercitadas acreditados sobre ese SHA, sin extender el resultado a todas las transiciones, permisos o catálogos de la tabla anterior. No se declara certificación integral.

## Corrección V10 (código; validación pendiente)

Se incorpora EmpresaId nullable para preservar históricos sin propietario probado, filtro de lectura por autoridad empresarial privada, propietario inmutable desde el contexto autenticado, escritura fail-closed y verificación de sucursal. Se conserva el borrado lógico y se cambia la unicidad normalizada de código a empresa. La FK física compuesta exige coincidencia de empresa y sucursal; la migración sólo deriva propietario de una relación estructural de sucursal existente. Departamento, Proyecto y Unidad de negocio históricos sin evidencia quedan en cuarentena, sin reasignación arbitraria. Snapshot y bootstrap nuevo se actualizan. Se añaden pruebas InMemory, MySQL y Playwright para los cuatro tipos. Esta evidencia requiere CI del nuevo SHA; no se ha aplicado V10 a una base servida.

Antes de cualquier aplicación: identificar y preservar registros legacy, verificar backup, ensayar exactamente V10 sobre copia restaurada, comprobar integridad, permisos y conteos antes/después y obtener autorización explícita sobre el SHA. No desplegar backend incompatible con el esquema V9; no se altera DEV ni MAIN.

## Revisión de la corrida correctiva 72bca517

- [Barrido 46651161847](https://github.com/solqaryn/Solqaryn/actions/runs/46651161847): grupos 320–390, 768–1440 y 1920–2560 con 79/79 cada uno, incluido cierre 4+8 (3/3 ejecutados); grupo 412–480 no ejecutó pruebas por descarga APT de Chromium, job 142655413756. Se relanzó únicamente ese job sobre el mismo SHA. No se atribuye el fallo a la aplicación.
- [MySQL A/B 46651162022](https://github.com/solqaryn/Solqaryn/actions/runs/46651162022), [CI 46651161808](https://github.com/solqaryn/Solqaryn/actions/runs/46651161808), [Oracle 46651161794](https://github.com/solqaryn/Solqaryn/actions/runs/46651161794) y [certificación viva 46651161834](https://github.com/solqaryn/Solqaryn/actions/runs/46651161834): SUCCESS. La prueba V8 de galería [46651161795](https://github.com/solqaryn/Solqaryn/actions/runs/46651161795) registró 41/42; su fixture pre-V8 no desmontaba la FK V10 dependiente del índice de sucursales. Corrección exclusivamente en el fixture descartable, restauración y verificación V8/V10 y prueba de rechazo físico cruzado. Pendiente CI causal del ajuste; no hay cambios en archivos de aplicación o migraciones respecto a 72bca517. Los pendientes de alcance integral, ensayo de respaldo y aplicación autorizada de V10 se conservan.
