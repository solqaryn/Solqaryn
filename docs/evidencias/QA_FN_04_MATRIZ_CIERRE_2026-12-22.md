# QA-FN-04 — Matriz de evidencia de la fila 8

**QA: cierre técnico del alcance acordado; no implica cierre de requisitos no entregados.** Véase el [acta](QA_FN_04_ACTA_CIERRE_2026-12-22.md). Esta matriz no modifica una matriz general externa.

**Lectura:** A = MySQL aislado (API y navegador cuando se especifica); QA = QA desplegado; R = evidencia histórica reutilizada; D = contrato, código o documentación; C = condicionado a un contrato o evidencia específica; F = fuera del alcance vigente. Un sufijo «limitado» no se convierte en acreditación integral del control.

Incluye los **129 controles legibles** de la lista original (P1.01–P10.05), trazados a los seis pasos técnicos. Son filas de cobertura documental, no 129 pruebas nuevas ni 129 aprobaciones. **P10.06 sólo trae identificador. Su texto y las filas posteriores no se recibieron ni se evaluaron.**

## P1

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P1.01 | Titularidad empresarial de cuentas | A+R | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Ámbito y clave de cuenta por empresa; sin reatribución. |
| P1.02 | Titularidad empresarial de períodos | A+R | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Mismo rango admitido en ambas empresas. |
| P1.03 | Titularidad empresarial de asientos y partidas | A+QA+R | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Números por empresa, referencias y consultas aisladas; partida del mismo asiento. |
| P1.04 | Titularidad de configuraciones contables | A+R | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Mismo evento independiente; relación por empresa. |
| P1.05 | Restricciones de unicidad antes globales | A+R | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Las cuatro pruebas ya no reproducen la limitación anterior. |
| P1.06 | Independencia de códigos de cuenta | A | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) | Igual código A/B, duplicado local rechazado. |
| P1.07 | Independencia de períodos | A | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) | Igual rango A/B, duplicado local rechazado. |
| P1.08 | Independencia de numeración de asientos | A | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) | Igual número A/B, duplicado local rechazado. |
| P1.09 | Preservación de histórico | R+QA | [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Histórico previo conservado; reversiones agregan un vínculo, no sustituyen. |
| P1.10 | Dependencias físicas y referenciales | A+R | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Relaciones verificadas; no hizo falta reejecutar V11. |
| P1.11 | Aislamiento A/B en operaciones e informes | A+QA | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Referencias cruzadas denegadas y datos ajenos no aparecen en diario, mayor, comprobación o casos probados. |

## P2

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P2.01 | Cuentas y configuración por evento | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Configuraciones activas separadas y referencias de cuenta protegidas. |
| P2.02 | Cuentas habilitadas para movimientos | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Se rechaza cuenta inactiva, no imputable o ajena. |
| P2.03 | Protección de cuenta con asientos | A+QA | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Reclasificación con partidas da 409; libre se puede reclasificar. |
| P2.04 | Protección de cuenta usada en configuración | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Configuración contable activa bloquea reclasificación. |
| P2.05 | Jerarquía padre e hijas | A+R | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) | Jerarquía válida y titularidad; no se volvió a probar el alta administrativa completa. |
| P2.06 | Cuenta inactiva en nuevas operaciones | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Se rechaza la imputación nueva. |
| P2.07 | Historial de cuentas desactivadas | A+QA | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | No desaparecen líneas históricas; L23 permanece en QA. |
| P2.08 | Naturaleza deudora y acreedora | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Naturaleza y saldo conciliados en los casos de activos e ingresos y en los libros del expediente. |
| P2.09 | Clasificación y estados financieros | A+QA | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Se preserva clasificación histórica; no se cambian partidas previas. |
| P2.10 | Configuración contable independiente por empresa | A | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Mismo evento A/B, sin compartir sus cuentas. |

## P3

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P3.01 | Períodos y operaciones comerciales contabilizables | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Asiento explícito sobre orígenes admitidos requiere período abierto. |
| P3.02 | Contabilización en período abierto | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Compra, venta y costo comprobados; reversión en período permitido. |
| P3.03 | Rechazo en período cerrado | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | 409 al nuevo; reintento ya persistido no crea asiento. |
| P3.04 | Operación sin período | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) | 409 sin alta nueva. |
| P3.05 | Retroactividad y autorización | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Fecha retroactiva en período abierto; denegada después del cierre. No se certifica permiso específico adicional para retroactividad. |
| P3.06 | Fecha documental y fecha contable | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Compra conserva origen y asiento usa otra fecha válida. |
| P3.07 | Carrera entre cierre y contabilización | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Cuatro carreras cotejadas con persistencia; altas tardías rechazadas. |
| P3.08 | Reversión en período cerrado | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Nueva reversión no autorizada; mismo reintento de reversión persistida es lectura idempotente. |
| P3.09 | Reapertura o ajuste posterior | C | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | No se introdujo ni se certifica reapertura. |
| P3.10 | Saldos de cierre y apertura | A, limitado | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Apertura previa y resultado no capitalizado conciliados; no se certifica asiento automático de cierre o apertura. |

## P4

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P4.01 | Vínculo del centro a operaciones aplicables | A+C | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Vínculo administrativo con sucursal; uso en operaciones o partidas no definido. |
| P4.02 | Sucursal y unidad organizativa | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Sucursal propia verificada; unidad de negocio es categoría, sin vínculo estructural adicional. |
| P4.03 | Imputación a asiento o partida | C | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | No exigida en contrato vigente; no implementada aquí. |
| P4.04 | Distribución de ingresos y gastos | C | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Sin motor de distribución contratado o probado. |
| P4.05 | Validación de centro activo | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Filtros y baja administrativa; no se presume validación en una imputación inexistente. |
| P4.06 | Centro con movimientos históricos | A+C | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Se conserva vínculo e historial administrativo; no hay partidas imputadas acreditadas. |
| P4.07 | Imputaciones al desactivar | C | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Conservación del historial administrativo sí; no se certifican imputaciones no implementadas. |
| P4.08 | Referencias al eliminar centros usados | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Baja lógica conserva vínculo; no eliminación física. |
| P4.09 | Reportes por centro | C | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Sin informe nuevo o contrato exigible verificado. |
| P4.10 | Rentabilidad por centro | C | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | N5.4 no ofrece esta agrupación. |
| P4.11 | Importes distribuidos frente a origen | C | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | No aplica sin distribución contratada. |
| P4.12 | Aislamiento de imputaciones y reportes | A+C | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | A/B de catálogo y sucursal probado; no se extiende a imputaciones ni informes por centro. |

## P5

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P5.01 | Inventario de tipos de eventos contables | D | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Matriz por flujo y autoridad; distingue origen conocido de asiento exigible. |
| P5.02 | Eventos que requieren contabilización | D | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) | Quedan explícitos compra, venta y costo en esta entrega; otros requieren contrato, no inferencia. |
| P5.03 | Configuración contable por evento | A | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Configuración A/B y cuentas activas protegidas. |
| P5.04 | Documento de origen existente y autorizado | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Compra, venta, costo y referencias propias; acceso cruzado denegado. |
| P5.05 | Estado elegible del documento | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Compra confirmada y venta/factura vigente; no recontabilizar la anulada. |
| P5.06 | Contabilización de ventas | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Explícita con importe del documento vigente, no del saldo CxC. |
| P5.07 | Contabilización del costo de venta | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Asiento separado, costo de salida persistido. |
| P5.08 | Contabilización de compras | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Explícita para compra directa; CxP de factura proveedor conserva su autoridad distinta. |
| P5.09 | Devoluciones de clientes | R+C | [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) · [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) | Documento, stock, Kardex y crédito según el caso; sin asiento automático inferido. |
| P5.10 | Devoluciones a proveedores | R+C | [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) · [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) | Inventario/Kardex y el flujo proveedor conforme al contrato; falta base contable si se exige. |
| P5.11 | Notas de crédito | A+R+C | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Origen y aplicación/reversión en auxiliares; no automatismo contable. |
| P5.12 | Cobros | A+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Misma factura, CxC y caja cuando corresponde; no asiento implícito. |
| P5.13 | Pagos | A+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Misma obligación, CxP y caja cuando corresponde; no asiento implícito. |
| P5.14 | Movimientos de caja | A+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Conciliados con su fuente de Tesorería; no se confunden con el mayor. |
| P5.15 | Movimientos bancarios | A+QA+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Tesorería y flujo en su alcance; sin asiento automático acreditado. |
| P5.16 | Transferencias | A+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Traslado interno Caja→Banco neutro en flujo consolidado; Banco→Banco no repetido como prueba contable. |
| P5.17 | Ajustes de inventario | R+C | [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) · [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) | Kardex y costo en el flujo físico; no nueva contabilización por inferencia. |
| P5.18 | Importes contra fuente autorizada | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Total persistido de compra, venta/factura, y costo persistido. |
| P5.19 | Prevención de importes manipulados | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Importe discordante rechazado; no cubre una derivación universal. |
| P5.20 | Impuesto, descuento, moneda y redondeo | A+R | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | HNL, parte de ingreso y tributo conciliadas; no conversión ni emisión fiscal externa. |
| P5.21 | Prevención de asientos duplicados | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Uno por empresa, tipo y origen para compra, venta y costo; reintento con mismo ID. |
| P5.22 | Concurrencia y rollback | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Carreras de compra y de reversión; rollback en descartable, concurrencia de la reversión en QA. |
| P5.23 | Referencia al documento original | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Vínculo de origen comprobado; referencias históricas ambiguas no reasignadas. |

## P6

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P6.01 | Anulación de venta contabilizada | A+R | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Venta valorada anulada y contraasiento por separado; CxC y costo conciliados. |
| P6.02 | Anulación de compra contabilizada | R+C | [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Anulación comercial reutilizada; alta de compra y mecanismo genérico probados, no un recorrido específico LIVE de compra contabilizada más contraasiento. |
| P6.03 | Reversión de devoluciones | R+C | [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | Efecto físico y documentos según contrato; no asiento universal. |
| P6.04 | Reversión de notas de crédito | R+C | [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Restituye saldo de auxiliar; no contraasiento automático acreditado. |
| P6.05 | Reversión de cobros y pagos contabilizados | A+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Reversión en auxiliares/caja por mismo movimiento; no se presupone que exista asiento. |
| P6.06 | Reversión de ajustes y transferencias | A+R+C | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | Reversión física/Tesorería; Caja→Banco probado en aislado; no automatismo contable. |
| P6.07 | Preservar asiento original y referencia | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Original 8 intacto, contraasiento 9 con vínculo. |
| P6.08 | Prevenir doble contraasiento | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | Dos solicitudes mismo ID y otro intento distinto 409. |
| P6.09 | Proteger períodos cerrados | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) | No publicar nuevas partidas o reversión con período cerrado. |
| P6.10 | Saldo neto después de revertir | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Neto cero por cuenta del par; refleja el resultado del rango. |
| P6.11 | Orden de reversión de dependencias | A+R | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Según documento y saldo; reintento sin efecto duplicado. |
| P6.12 | Evitar cascadas contables no autorizadas | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | La reversión no muta factura, CxC, Kardex ni Tesorería por inferencia. |

## P7

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P7.01 | Diario y asientos publicados | A+QA | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Mismos IDs y suma por rango; par 8/9 comprobado en QA. |
| P7.02 | Mayor por cuenta | A+QA | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Saldo por cuenta conciliado con MySQL. |
| P7.03 | Balance de comprobación | A+QA | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Movimientos conciliados por cuenta en aislado y par de QA. |
| P7.04 | Igualdad Debe y Haber | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | L1,540 por lado en expediente y L39.50 del par en QA. |
| P7.05 | Balance General | A+QA+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | Acumulado con apertura previa; comprobación del par en LIVE. |
| P7.06 | Estado de Resultados | A+QA+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | Ingreso, costo, gasto y utilidad; par de prueba neto cero en LIVE. |
| P7.07 | Flujo de efectivo | A+QA, limitado | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Traslado activo y anulación en aislado; contraste API↔SQL LIVE de la empresa B, no todos los flujos. |
| P7.08 | Activo, pasivo y patrimonio | A+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | Verificados en el expediente; resultado sin capitalizar explicado, no cierre inventado. |
| P7.09 | Ingresos, costos y gastos | A+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | L320, L200 y L20 del expediente aislado. |
| P7.10 | Utilidad o pérdida | A+QA | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | L100 antes y −L220 tras reversión de ingreso en aislado; par desplegado neto cero. |
| P7.11 | Saldos inicial y final | A | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Apertura y resultado acumulado; no asientos automáticos de cierre. |
| P7.12 | Auxiliares CxC y CxP | A+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Mismos documentos y saldos antes/después, sin usarlos como mayor. |
| P7.13 | Caja y bancos frente a sus fuentes | A+QA+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Caja calculada y patas conciliadas en aislado; flujo LIVE contrastado con SQL. |
| P7.14 | Filtro por fecha y período | A+QA+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | Corte UTC de último microsegundo y Balance General acumulado diferenciados. |
| P7.15 | Reportes después de contraasientos | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Original/contraasiento preservados; movimiento y neto por cuenta verificados. |
| P7.16 | Precisión monetaria | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Precisión y redondeo en casos HNL, sin afirmar FX. |
| P7.17 | Independencia empresarial de informes | A+QA | [P1](https://github.com/solqaryn/Solqaryn/actions/runs/50863885521/job/156992652681) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Las referencias, cuentas y resultados de A no se mezclan con B. |

## P8

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P8.01 | Ingresos de ventas | A+QA, limitado | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Contrato de ventas confirmadas: total persistido por vendedor/cliente; LIVE comprueba origen SQL, no filas visibles de otro vendedor. |
| P8.02 | Costo original de mercancía vendida | A+QA, limitado | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | FIFO corregido L1,280; API/MySQL aislado con tres métodos y lectura SQL de 15 ventas QA. |
| P8.03 | Margen bruto | A+QA, limitado | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Utilidad absoluta conciliada; no se confunde con utilidad contable. |
| P8.04 | Porcentaje de rentabilidad | F | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [N54](../CERTIFICACION_N5_4_RENTABILIDAD.md) | No expuesto en N5.4; denominador no acordado. |
| P8.05 | Descuentos | A | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Cabecera en utilidad global; sin prorrateo en producto/categoría. |
| P8.06 | Impuestos según reporte | A | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Facturas con IVA incluido y regla fiscal por producto; diferencia entre total y subtotal. |
| P8.07 | Devoluciones | A+R | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Documento y Kardex separados; ventas confirmadas no se netean por inferencia. |
| P8.08 | Notas de crédito | A+R | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Factura y aplicación real en CxC; reporte no cambia por esa aplicación. |
| P8.09 | Operaciones anuladas | A | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Borradores y anuladas excluidos; reversión se concilia por su contrato. |
| P8.10 | Producto y variante | A | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Grupo producto/categoría; variante es filtro admitido, no una agrupación adicional. |
| P8.11 | Sucursal y centro de costo | A+C | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | Sucursal como criterio del detalle probado por API; sin agrupación por sucursal o centro ni afirmación de selector UI no ejercitado. |
| P8.12 | Rentabilidad por período | A+QA, limitado | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Rango de fechas del reporte, incluido el último día; no período contable como agrupación. |
| P8.13 | Costeo FIFO, Promedio y Estándar | A+R | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | L1,280, L1,440 y L1,320 de costo observado en cuatro agrupaciones. |
| P8.14 | Ceros y resultados negativos | A | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Utilidades cero y negativa incluidas. |
| P8.15 | Totales y subtotales | A | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Totales de cabecera y subtotal/costo/utilidad de línea; no sumas artificiales entre grupos distintos. |
| P8.16 | Correspondencia con exportaciones disponibles | F | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [N54](../CERTIFICACION_N5_4_RENTABILIDAD.md) | No hay exportación nativa de Rentabilidad para cotejar. |
| P8.17 | Prevención de exposición empresarial | A+QA | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Prueba A/B y lector sin ventas propias, otro contexto 403 y anónimo 401. |
| P8.18 | Regresión visual de superficies modificadas | A+R | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [L40](QA_LOTES35_40_CIERRE_LIVE_2026-12-14.md) | Chromium dirigido con celdas y fechas en entorno aislado; desbordamiento previo reutilizado, sin repetir todos los anchos. |

## P9

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P9.01 | Compra, inventario, obligación y contabilización | A+R | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | Compra directa/asiento y obligación proveedor son expedientes complementarios; no se afirma que sean el mismo documento. |
| P9.02 | Venta, factura, costo y contabilización | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Mismo origen por caso, factura y costo registrados explícitamente. |
| P9.03 | Cobro, CxC, Tesorería y registro | A+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Misma factura, cobro, caja y reversión; sin asiento implícito. |
| P9.04 | Pago, CxP, Tesorería y registro | A+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) | Misma obligación, aplicación, caja y reversión. |
| P9.05 | Devolución, inventario, crédito y registro | A+R | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | Vínculo mismo expediente según contrato; no asiento inferido. |
| P9.06 | Imputación a centros cuando corresponda | C | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) | No acreditada ni añadida en contrato vigente. |
| P9.07 | Asiento, Diario y Mayor | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Origen y partidas por cuenta, mismos IDs en el escenario. |
| P9.08 | Mayor, Balance y Estados | A+QA+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | Cotejo de saldos y acumulado, sin equiparar auxiliares. |
| P9.09 | Venta y costo en rentabilidad | A+QA, limitado | [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Cuatro agrupaciones en aislado; en LIVE identidad, permisos y MySQL sin datos ajenos al lector. |
| P9.10 | Anulación, reversión y actualización de informes | A+QA | [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) | Contraasiento preserva original; saldos e informes por rango actualizados. |
| P9.11 | Cotejo API, MySQL y navegador | A+QA+R | [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) | API+MySQL LIVE; navegador con escenarios positivos nuevos en aislado, alcance histórico LIVE separado. |

## P10 — controles recibidos

| ID | Control | Evidencia | Fuente | Resultado o límite |
|---|---|---|---|---|
| P10.01 | Conciliar contratos y documentación vigente | D | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [N54](../CERTIFICACION_N5_4_RENTABILIDAD.md) · [P7](QA_FN_04_ACTA_CIERRE_2026-12-22.md) | Contrato por flujo y equivalencia de SHA comprobados. |
| P10.02 | Recuperar certificaciones anteriores | R+D | [V11](QA_LOTE20_V11_APLICACION_2026-12-11.md) · [L40](QA_LOTES35_40_CIERRE_LIVE_2026-12-14.md) · [L47](QA_LOTE47_ESTADOS_FINANCIEROS_2026-12-15.md) · [FN01](QA_FN_01_ACTA_CIERRE_2026-12-19.md) · [FN02](QA_FN_02_ACTA_CIERRE_2026-12-20.md) · [FN03](QA_FN_03_ACTA_CIERRE_2026-12-18.md) | Se reutilizan por alcance; no equivalen a 129 pruebas nuevas en LIVE. |
| P10.03 | Reproducir antes de corregir | A | [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Reclasificación improcedente, duplicado de origen, traslado no neutro y redondeo FIFO reproducidos antes de publicar sus correcciones. |
| P10.04 | Analizar dependencias arquitectónicas | D+A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P5](QA_FN_04_P5_CIERRE_QA_2026-12-22.md) · [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Sin migración de cierre; autoridades preservadas y candidatos equivalentes. |
| P10.05 | RBAC por operación | A+QA | [P2](QA_FN_04_P2_CIERRE_QA_2026-12-22.md) · [P3](QA_FN_04_P3_CIERRE_QA_2026-12-22.md) · [P4](QA_FN_04_P4_CIERRE_QA_2026-12-22.md) · [P6](QA_FN_04_P6_CIERRE_QA_2026-12-22.md) | Permisos por acción de asientos y rentabilidad; lector y empresa ajena denegados donde aplica. No supone prueba de todos los permisos del ERP. |
