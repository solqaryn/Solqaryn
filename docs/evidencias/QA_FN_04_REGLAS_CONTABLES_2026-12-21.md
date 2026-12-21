# QA-FN-04 — reglas contables: alcance y evidencia aislada

Estado: candidato probado en MySQL descartable. Se requiere CI del commit integrado y verificación desplegada; no es acta final de QA-FN-04.

| Operación | Base y regla en el escritor QA |
| --- | --- |
| Asiento nuevo (incluido contraasiento) | Período abierto de la empresa. Fecha contable distinta de la fecha documental cuando corresponda. Sin reapertura implícita. |
| Reintento idéntico | Devuelve el asiento anterior sin registro nuevo, aunque el período después se cierre. |
| Venta | Venta confirmada con una factura vigente inequívoca; monto del documento persistido, no saldo pendiente. La validación no define una nueva distribución fiscal de cuentas. |
| CostoVenta | Costo persistido de la venta confirmada, separado del ingreso. |
| Compra | Total persistido de compra directa confirmada, distinto de la obligación de factura de proveedor. |
| Devoluciones, movimientos y ajustes | Se mantiene la validación actual del origen; no se agrega base monetaria por inferencia. |
| Notas de crédito, cobro, pago, caja y banco | Conservan su contrato en auxiliares o Tesorería. No se crean asientos por inferencia. |
| Centros de costo | Se conserva el alcance del catálogo. No se añade imputación a partidas sin contrato. |

Prueba dirigida: [50870043663/job 157014203701](https://github.com/solqaryn/Solqaryn/actions/runs/50870043663/job/157014203701), workflow en `b06cbdcfddd467f8fa7253b259e8d35e29c8c416`. Compilación, paridad Oracle, MySQL aislado, rechazo de alta sin período y en cerrado, reintento idéntico, importes falsos rechazados antes de publicar, compra, venta/costo, aislamiento A/B y conciliación de diario/mayor/balance y CxC. Marcador ejecutado `QA_FN04_REGLAS=PASS`. Las dos corridas anteriores fallaron por formato del workflow o nombre de variable del guion; no certificaban el cierre.

Sin DDL, cambios de datos históricos, cobros, automatismos ni despliegue en esta evidencia. Permisos y aislamiento existentes se conservan. Rollback por revert del changeset; sin reversión de esquema. No acredita deduplicación entre distintos números de asiento que apunten al mismo documento.
