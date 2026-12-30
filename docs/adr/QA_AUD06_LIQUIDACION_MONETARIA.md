# AUD-06 — Contrato inicial de liquidación monetaria interna (candidato, no certificado)

## Alcance y diagnóstico

Matriz V100 67/83, AUD-06 FIFO. Los 182 IDs originales de QA-FN-02 coinciden exactamente con los 182 IDs del [cruce histórico](../evidencias/QA_FN_02_MATRIZ_CIERRE_2026-12-20.md). El histórico acreditó HNL, operaciones internas, conciliación manual y protección de períodos; P8.15 no acreditó FX, P8.05 requería confirmar alcance LIVE banco a banco, P9.07/08 fueron aislados. No se repiten flujos acreditados sin cambio causal. INT-05 externo sigue diferido. No realizar movimientos en instituciones reales.

- GEO-05 normaliza monedero base y especificación; `CuentaBancariaService` y `AppDbContext.Moneda` exigen una sola moneda base en cada nueva cuenta.
- GEO-06 tiene catálogo y cotizador dirigido vigente, pero sólo vista previa. `OperacionBancariaService` exige la misma moneda y utiliza el mismo monto en las dos patas; `MovimientoFinancieroRepository` exige cuenta con moneda de factura/obligación. El ledger general suma `Monto`; no se deben mezclar monedas nativas allí.
- La nueva solicitud exige USD/HNL/GTQ en ambas direcciones entre documento y pago; ningún valor normativo se introduce aquí.

## Contrato de dominio y frontera pendiente

`LiquidacionMonetariaOperacion` reutiliza `ConversionMonetariaSnapshot`, exige dirección y versión esperada, importe destino confirmado y base autorizada. Mantiene importe contable en base y permite consultar ambas patas sin sumar monedas. Documento (cobro/pago) origina en su unidad acreditada; transferencia admite cualquiera de las dos direcciones cuando incluye base. En esta primera etapa no se permite una operación entre dos monedas ajenas a la base sin modelo de equivalencias acreditado. La aplicación debe revalidar estado, cuenta, tenant, RBAC, período, referencia y tasa bajo transacción; este objeto no es autorización.

Pendiente de integración: autorización de cuenta secundaria usando los catálogos y FK existentes, no modificar la regla monetaria global ni reasignar históricas; persistencia aditiva de snapshot de operación y unidades nativas en vínculo a movimiento/pago, mantener la base como `Monto` contable, consultas bancarias en moneda de cuenta y conciliación exacta, sin mezclarlas en totales; medio de pago autorizado, importes parciales/protección de saldo, transferencia atomicidad, replay y reversiones por snapshot original sin recotizar. No crear un segundo ledger ni un proveedor FX automático. La versión debe ser resoluble por el servidor, publicada y vigente; para QA aislado usar cifras sintéticas marcadas como no normativas, no alterar tasas globales de uso normal ni tocar producción.

Validar MySQL descartable A/B, controles negativos, vistas de navegador y cierre de cuentas de prueba; si requiere DDL, respaldo cifrado/ensayo exacto antes de cualquier migración QA. Este candidato no modifica datos, no conecta servicios ni certifica AUD-06.


## Integración de candidato y condiciones de cierre (30 dic 2026)

El candidato integrado usa la raíz `LiquidacionMonetariaRegistro` y las patas ya existentes del ledger; las tres columnas aditivas nullable resguardan los históricos. `Monto` permanece contable, `MontoCuenta` es la cantidad en la cuenta y `LiquidacionMonetariaId` vincula la identidad. La cuenta secundaria queda acreditada por su especificación actual y base al alta. No se permite dos cuentas ajenas a la base. La autorización empresarial y permisos efectivos son obligatorios. Los locks del tenant/cuenta, versión, claves y saldo se leen en la misma transacción y la reversión no usa una tasa nueva. El recibo reconstruye desde la identidad exacta del pago; la conciliación emplea la pata nativa, no monto contable.

Las pruebas dirigidas de cuatro direcciones fueron en MySQL descartable (documentos 52690249344, concurrencia bancaria 52690822547). No hay tasas publicadas para esos pares en QA compartida: ninguna tasa sintética se activa globalmente; un flujo LIVE positivo necesita fuente acreditada o fixture auténticamente aislado, y se verifica el rechazo en ausencia de tasa. La prueba de esquema, respaldo cifrado, restauración, DDL del proveedor y runtime exacto serán independientes de este candidato. La matriz permanece V100 67/83 hasta cerrar evidencia completa y limpieza. No compras, redes bancarias reales, producción, DNS ni otros entornos.

## Control de privilegio técnico y ensayo exacto

El catálogo global se consulta con lectura actual compartida FOR SHARE, la raíz inmutable también; los candados exclusivos de empresa, cuenta y saldo se conservan. El usuario técnico QA no requiere UPDATE/DELETE del catálogo ni de la raíz. El ensayo aislado oficial verificó SQL exacto d66ac54bbfc129c38bbe5612eab333c1e788dbf0ab026c1dae16932be92681e1, 208/163/189, 206 huellas históricas, 13 FKs restrictivas nuevas, cero huérfanos y vuelta a esquema previo. Corrección de privilegios aprobada 3/3 con credencial limitada en MySQL desechable, 52694088155/163077576576, compilación estricta 0 errores y advertencias, DDL idéntico. La corrección no altera el DDL; el corte posterior se evidencia aparte.

## Migración real de QA controlada

Migración QA real bajo mantenimiento aprobada: SQL d66ac54bbfc129c38bbe5612eab333c1e788dbf0ab026c1dae16932be92681e1, respaldo cifrado 0003ff17453a69a32f0afb26699c42cb8bfcdc845ba2bf6df9c72eb964631d96, resultado 14229377c28bcdbd5e0629d40278e967c041012b398e6f7dd5cb6806db06d2fe. 17/17 DDL; 208 tablas, 163 migraciones, 189 triggers, 206 huellas históricas intactas y 711 FKs sin huérfanos. Permisos mínimos comprobados, raíz vacía. Aún bajo mantenimiento; despliegue y autenticación LIVE pendientes. No se modifica una tasa publicada ni se ejecutan pagos reales. Se conserva V100 hasta el cierre autenticado.

## Corrección causal en alta secundaria (30 dic 2026)

QA real run 52699954488/job 163096661195: tres accesos auténticos y lectura de cuentas; HTTP 500 en alta secundaria a 07:08 UTC porque `VerificarCuentaSecundariaAsync` bloqueó MonedaEspecificaciones con FOR UPDATE pese a SELECT-only. Las dos lecturas de MonedaEspecificaciones/Monedas quedan FOR SHARE, impiden cambios concurrentes de catálogo y conservan candado exclusivo de configuración, revisión y ámbito. Prohibido elevar los permisos para pasar la prueba. La prueba causal crea cuentas base y secundaria con el usuario restringido, antes de transferir. Limpieza comprobada: tres actores revocados, dos empresas archivadas, dos cuentas de prueba inactivas (historial preservado), cero movimientos/liquidaciones/conciliaciones, temporizador y secreto eliminados. No DDL, tasas globales, pagos reales ni cambios fuera de QA. V100 permanece hasta certificación.

Validación causal de la corrección: MySQL desechable 1/1, compilación estricta sin fallos, [run 52701120391](https://github.com/solqaryn/Solqaryn/actions/runs/52701120391), job 163100504188; digest de evidencia 180372fe9f20c15552c12966997d4dd3ec153bea4a540486215c1c118e3716a8. Despliegue exacto QA y prueba autenticada final pendientes.
