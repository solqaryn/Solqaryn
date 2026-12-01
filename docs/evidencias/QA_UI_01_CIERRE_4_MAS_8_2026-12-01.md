# QA-UI-01: cierre coordinado de cuatro y ocho rutas

**Estado: preparación, no certificado.** Rama `qa` exclusivamente. Las verificaciones previas de recuperación de listados no sustituyen las operaciones ni el aislamiento.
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
