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
