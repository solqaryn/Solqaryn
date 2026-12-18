# QA-FN-01 · Punto 3 · Expediente y compra directa

**18 de diciembre de 2026. Aprobado en API/MySQL aislados en el alcance indicado. Pendiente de verificación sobre el candidato conjunto desplegado en QA.**

## Expediente de compra

[Corrida 50366186396, job 155380825318](https://github.com/solqaryn/Solqaryn/actions/runs/50366186396/job/155380825318), arnés `3f060a6de25dd670e3e669612f756b8667b7365c`, recepción del candidato P2 `905538f6185b681ab65cf4a9e929f0d5bf050fd2`, aplicado solo en el runner.

- Solicitud enviada y aprobada con historial de decisión. El vínculo de orden se registra explícitamente: la aprobación no crea otra orden. Una orden contra solicitud no aprobada es rechazada. Cancelar solicitud, rechazar orden y cerrar orden no son acciones independientes del contrato vigente; no se crearon transiciones nuevas.
- En la misma orden de 10 unidades, una recepción física de 6 dejó 4 aceptadas, 1 dañada, 1 sobrante y 2 faltantes; el saldo pendiente fue 6. Se rechazó aceptar 7 más y se conservó ese saldo. La segunda recepción aceptó 6 y cerró el saldo a cero. Los dos lotes quedaron conciliados con existencias y con dos orígenes exactos en Kardex. El borrador excedido no generó movimiento.
- Factura registrada con orden y proveedor correctos. Se rechazaron proveedor incongruente y cantidad sin respaldo. En el expediente coincidente cuadró HNL: importe bruto L1,001.25, descuento L10.25, impuesto L148.65 y total L1,139.65. La segunda cadena detectó diferencias de cantidad (10 ordenadas, 8 recibidas y 8 facturadas), precio, descuento, impuesto y moneda (HNL vs USD). El contrato contrasta moneda, no convierte con tipo de cambio; no se certifica una conversión que no existe.
- La segunda empresa no pudo leer solicitud, orden, recepción, factura ni conciliación del expediente. Marcadores: `QA_FN01_P3_EXPEDIENTE_COINCIDE=PASS` y `QA_FN01_P3_EXPEDIENTE_DIFIERE=PASS`.

## Compra directa

- [Controles base 50366953622, job 155383469680](https://github.com/solqaryn/Solqaryn/actions/runs/50366953622/job/155383469680): dos páginas sin repetir ni omitir, segunda empresa sin datos ajenos, borrado lógico acreditado en MySQL y relectura 404, comparación del cálculo y lo guardado, persistencia de método de pago sin pago, almacén y ubicación. Se verificó el listado inicial de anexos y pasaron 21 pruebas dirigidas con transporte controlado. No acredita carga ni descarga contra Cloudinary real.
- Esa corrida quedó roja por la precisión: dos unidades a L10.125 totalizaron L20.25, pero al releer quedaron L10.13 por unidad, que multiplicado da L20.26. El candidato `90dfdbf62527dd5dba270eb5019c9409cb40f797` valida la precisión existente de dos decimales antes de calcular, crear o editar. No redondea en silencio, no requiere otra migración ni reprocesa históricos.
- [Regresión 50367571263, job 155385620929](https://github.com/solqaryn/Solqaryn/actions/runs/50367571263/job/155385620929): 2 × L10.13 = L20.26 tras releer; rechazó L10.125 y L0.004 en las tres operaciones. El borrador previo no cambió y no nacieron nuevos documentos. Marcador real: `QA_FN01_P3_COMPRA_DIRECTA_PRECISION=PASS`. La primera corrida de compra directa, 50366418827, fue un problema del fixture (nombre de proveedor obligatorio), no un resultado funcional.
- Se reutiliza alta y edición acreditadas en el lote 50, así como [costeo y operación directa en QA-FN-03 P1](QA_FN_03_P1_COSTEO_CIERRE_2026-12-18.md) y [recepción trazable en navegador de P2](QA_FN_01_P2_RECEPCION_TRAZABLE_AISLADA_2026-12-18.md).

El candidato de aplicación de P3 no está incorporado en `qa`. No hubo migración compartida, CI completo ni despliegue. El punto 4 y la verificación conjunta no quedan certificados por este registro.
