# QA-UI-01 — Lote 62: Detalle de factura y pagos

Fecha: 2026-12-16, Honduras. Entorno y rama: QA. **En validación: matriz 148/150; se mantienen pendientes `/facturas/1` y `/facturas/1/pagos`.** No equivale a una certificación integral.

| Superficie | Evidencia aprobada | Límite |
| --- | --- | --- |
| Detalle y PDF | [Factura aislada](https://github.com/solqaryn/Solqaryn/actions/runs/49885928761/job/153734250363): detalle poblado, siete PDF, 32 comprobaciones responsive, permisos, titularidad y preservación de la factura. | PDF aislado no certifica impresión física, entrega externa ni emisión fiscal real. |
| Cobro interno | [Cobro manual aislado](https://github.com/solqaryn/Solqaryn/actions/runs/49885928761/job/153734250497): cobro parcial, recuperación con la misma clave sin duplicados, cobro total, anulación, proyección y guardas; 16 resoluciones. | Sin cobros en el entorno compartido de QA. |
| Historial y pagos en línea | [Reintento aislado](https://github.com/solqaryn/Solqaryn/actions/runs/49887127245/job/153738322599): tres estados persistidos, cuatro filtros, reintentos, aislamiento y rechazo seguro sin proveedor; 16 resoluciones. [Cierre aislado](https://github.com/solqaryn/Solqaryn/actions/runs/49887127245/job/153740857998): cuatro casos, tres suites, dos reutilizadas, sin omitidos. | Se usaron datos sintéticos. No se inició un pago con proveedor externo, ni se registró uno en el runtime. |
| QA desplegado | [Sólo lectura](https://github.com/solqaryn/Solqaryn/actions/runs/49883534067/job/153725256737): identidad de QA, consulta autenticada, siete formatos disponibles y ausencia real en ambas rutas, en 16 anchos. Marcador `QA62_LIVE_PREFLIGHT_READ_ONLY=PASS`. | `populated=NOT_AVAILABLE`. Falta la factura sintética con líneas y pagos en el tenant autorizado, incluida relectura del saldo. No se enviaron correos, no se generaron enlaces y no se pidió un PDF que registre auditoría en la base compartida. |

## Evidencia conservada

Los siguientes SHA-256 son los declarados por GitHub para los artefactos; no se presentan como un recálculo del ZIP:

- qa62-payment-form-49885928761: GitHub 17041012213, `sha256:6ee31ff853e9918d928e431ad77e71a9d4ddbb833f5f0e99b69ec789050e28d5`, vence 2026-12-30T19:37:46Z.
- qa62-invoice-view-49885928761: GitHub 17040554207, `sha256:8adaaea09b58842f50ca2bc4b3c56ebf58f174cd83ed863fc725a70837ee1963`, vence 2026-12-30T19:38:40Z.
- qa62-payment-online-49887127245: GitHub 17040848435, `sha256:83685cff4010d0c7f213ffd43bac46f298fdc37a59132acb4c74f8c14973bfd1`, vence 2026-12-30T19:43:36Z.
- qa-lote62-factura-pagos-lectura: GitHub 17038393094, `sha256:bb729c761be19f0bd1c6092eef0a0a5572038b1c7be6ab66f4488a18ed68f2ec`, vence 2026-12-30T19:24:29Z.

La corrección del reintento distingue el aviso de inicio de pago del error de consulta del historial sin cambiar la aplicación ni debilitar aserciones. No se tocó producción, IAM, configuración de proveedores ni esquema. Para certificar, cerrar la evidencia poblada y acreditar las operaciones externas en sandbox autorizado o conseguir una delimitación expresa del alcance. La aceptación previa de simulación en QA-FN-05 no cambia por sí sola la matriz QA-UI-01.
