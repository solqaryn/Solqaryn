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

## Reintegración después de recuperar QA en Hostinger

La entrega repone el escritor exacto de `ad7a197efc8ce88cf1811eb105858ce53ff75e0d` (sin cambios de lógica respecto de ese candidato), cuya regresión integrada pasó en [50871297844/job 157018543727](https://github.com/solqaryn/Solqaryn/actions/runs/50871297844/job/157018543727). La reposición no modifica los guardas del túnel ni requiere DDL; el CI y la validación desplegada se acreditarán separadamente para la nueva revisión.

### Contrato operativo que no cambia

| Flujo | Autoridad / registro exigible en esta entrega |
| --- | --- |
| Manual sin origen | Monto ingresado, partida doble, cuentas habilitadas y período abierto; el original no se reemplaza. |
| Venta y costo de venta | Asientos explícitos distintos; el total de la factura vigente limita el total balanceado del asiento de venta, no su saldo por cobrar. No se reclasifican impuestos como ingresos. El asiento de costo usa el costo persistido de la salida. |
| Compra directa | Asiento explícito con el total persistido y la compra confirmada. Recepción conserva Kardex; factura de proveedor conserva CxP, sin generar un asiento adicional por inferencia. |
| Devoluciones y ajustes | Kardex y reversión según la operación física. Para los orígenes que ya se reconocen se mantiene la validación de pertenencia; queda pendiente definir una base contable si el contrato la exige. |
| Notas de crédito, cobros y pagos | Aplicación o reversión en CxC/CxP; caja o banco según el medio cuando corresponda. No se añade un evento contable nuevo. |
| Caja, bancos y transferencias | Tesorería y conciliación conservan la autoridad del movimiento. Un traslado interno no es ingreso comercial. |
| Centro de costo | Catálogo y vínculo con sucursal cuando aplica; sin imputación a partidas, repartos ni informes nuevos. |

La fecha contable es explícita y puede diferir de la fecha del documento; no se habilitan reaperturas ni asientos retroactivos en períodos cerrados. La reversión comercial no genera contraasientos automáticamente. Las reglas nuevas no reescriben asientos, períodos ni documentos del histórico.
