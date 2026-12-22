# QA-FN-05 — Certificación definitiva del recorrido checkout, pedido, factura y cobro ERP

**Estado: CERTIFICADO Y CERRADO (7/7 etapas).** Fecha 2026-11-29. Alcance manual autorizado por el propietario: exclusivamente solqaryn/Solqaryn, rama qa, empresa pública QA 1, una operación comercial sintética, sin cargos externos. Esta acta acredita solo el recorrido checkout–pedido–factura–cobro. El cierre posterior del bloque en su alcance autorizado se documenta en el [certificado definitivo de QA-FN-05 del 29 de noviembre de 2026](./QA_FN_05_CERTIFICACION_DEFINITIVA_2026-11-29.md).

## Evidencia causal

- SHA de prueba integral: `47c8db86c1f6f86cd2e7751de8a5af86fc90fd78`.
- [GitHub Actions 46261570384](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384), intento 1, completed/success, job [141342224036](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384/job/141342224036), 11/11 pasos SUCCESS, cero fallidos u omitidos.
- Marcador final emitido 2026-11-29T12:27:14.9014996Z (06:27:14 Honduras): `QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS`.
- Scope Lock, gobierno canónico QA e identidad del stack comprobados. Gates técnicos previos 46258127485, 46258127555, 46258127450, 46258127605, todos SUCCESS sobre 34c778a85b39bd884b5c202f0dbb5b3bf0cab2a3. Integración MySQL descartable aprobada. Comparación de cambios: sin modificación de fuentes backend, frontend, infraestructura, scripts de gobierno o skills respecto a evidencia funcional previa.
- Preflight Aiven QA: historial EF 116, V6 y V7 presentes una vez; 33 tablas y 212 columnas comprobadas. 113 sentencias preparadas sin ejecutar, dos comprobaciones de esquema/contrato y recuperación del borrador previas a escrituras. Sin migración adicional.
- Render personal QA LIVE, servicio srv-dc3390c0916s73fi7q30, despliegue dep-dc5r9hd6e07s73br1e20, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a. Vercel personal QA READY, proyecto solqaryn_qa, despliegue dpl_TijW9sskx33Gw4ddqdfpfPv52Z8Q, SHA 47c8db86c1f6f86cd2e7751de8a5af86fc90fd78, alias solqarynqa-nu.vercel.app. Metadata revalidada después del éxito; comparación Git sin diferencias funcionales. Readiness Render y proxy QA aprobadas en la ejecución real.

## Operación comercial única

| Concepto | Resultado |
|---|---|
| Empresa | 1 |
| Pedido público original | 6 |
| Venta vinculada | 8 |
| Factura vinculada | 8, referencia PED-6 |
| Productos, dos unidades | HNL 200.00 |
| Descuento | HNL 20.00 |
| Neto productos | HNL 180.00 |
| Impuesto adicional | HNL 27.00 |
| Impuesto incluido, no se suma nuevamente | HNL 18.18 |
| Envío | HNL 37.25 |
| Total de pedido y factura | HNL 244.25 |
| Cobro parcial | HNL 100.00, pago 11 |
| Cobro final | HNL 144.25 |
| Pagado / pendiente | HNL 244.25 / HNL 0.00 |
| Existencias físicas | 8 a 6, reserva final 0 |
| Cobros activos / auditorías de cobro | 2 / 2 |

## Controles funcionales acreditados

1. Run original 46259230051/job 141334832339: cotización fiscal pública real, precio del servidor, rechazo de manipulación, producto ajeno y clave incorrecta, pedido creado por API pública, replay, recibo, persistencia del pedido 6, una línea y stock intacto, lectura ERP e aislamiento A/B. El error posterior de script no anuló esa evidencia; revocación aprobada. La prueba se reanudó exactamente sobre ese pedido y método de pago, sin crear otro checkout.
2. Run final: readback de identidad, snapshot, línea, existencias, catálogos, revocación previa y ausencia de venta/factura/pagos; solo restauración de fixtures sintéticos propios. Autenticación real A/B, rechazo anónimo y suplantación de empresa. Confirmación y reserva, facturación prematura y total alterado rechazados.
3. Facturación desde Chromium sobre la interfaz desplegada; replay devuelve la misma venta y factura. La tasa sintética vigente se cambió de 15 a 20 después de aceptar el pedido; la factura conserva tasas históricas 15 y 10, descuento, impuesto incluido/adicional y envío. Readback: una factura, una venta, una reserva consumida, una salida de dos unidades, stock 6 y movimiento financiero vinculado. Auditoría de conversión y emisión.
4. Cobro parcial real por navegador: pérdida simulada de la respuesta de una petición que sí llegó al backend, recuperación de la misma operación y un solo pago de 100 (ID 11), saldo 144.25. Denegación de cobro ajeno y suplantación; sin cambio financiero por solicitudes rechazadas.
5. Dos solicitudes simultáneas del cobro final con la misma clave, una vía proxy y otra Render: solapamiento acreditado, HTTP 200/200, un único pago adicional. Replay y recuperación aprobados; conflicto de contenido y sobrepago rechazados. Factura y venta pagadas, movimiento financiero pagado, dos huellas/identidades persistentes, dos pagos activos y dos auditorías; saldo cero. Ningún documento comercial de B.
6. Revocación de actores temporales, membresías y permisos, desactivación de catálogos sintéticos identificados en empresa 1 y empresa B sintética inactiva. Conservación de documentos, movimientos y auditoría autorizados. Readback SQL independiente dentro del mismo job, posterior a la revocación, acredita que la cadena permanece íntegra y pagada.

## Historial correctivo

46257850827/46257850744/46257850754: higiene Scope Lock corregida; 46259230051: colisión de nombre Python después de persistir pedido; 46259760794: columna inexistente en consulta de recuperación; 46260611922: opción ausente para descarga de logs; 46261153015: PREPARE de DML incompatible con sesión READ ONLY. Cada fallo se conserva en la evidencia. El intento final demuestra correcciones efectivas, no omisión de aserciones. El preflight de datos y el compilador con protocolo cerrado se ejecutaron con éxito. No se repite la operación aprobada.

## Cierre de etapas

| Etapa | Estado |
|---|---|
| 1. Análisis técnico | CERTIFICADA |
| 2. Diseño funcional y transaccional | CERTIFICADA |
| 3. Desarrollo de pruebas integrales | CERTIFICADA |
| 4. Integración técnica MySQL | CERTIFICADA |
| 5. Preflight desplegado | CERTIFICADA |
| 6. Prueba integral real desplegada | CERTIFICADA |
| 7. Cierre documental definitivo | CERTIFICADA |

Sin bloqueos dentro del alcance certificado. Advertencia no bloqueante: runtime Node.js 20 declarado por actions/checkout@v4 y actions/setup-node@v4, ejecutados por el runner con Node.js 24; no se amplía este changeset a mantenimiento de workflows ajenos. La compra pública se acreditó por API real, la conversión y recuperación de cobro por navegador real; no se afirma un recorrido íntegramente visual del checkout público. No se certifican pasarelas externas, cargos bancarios reales, entrega física, envío de comunicaciones externas ni cumplimiento fiscal legal. Los documentos son sintéticos autorizados, no una operación de cliente real. No se realiza nueva escritura comercial en este cierre. No se modifica DEV, MAIN, configuración de plataformas, skills, automatizaciones, esquema ni código de aplicación.

[Plan de trabajo y trazabilidad histórica](./QA_FN_05_CHECKOUT_ERP_INTEGRAL_PLAN_2026-11-29.md)
