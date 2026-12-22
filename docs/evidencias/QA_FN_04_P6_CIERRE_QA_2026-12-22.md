# QA-FN-04 P6 — Rentabilidad de ventas

**Punto 6 certificado en QA dentro del alcance comprobado.**

Alcance: rentabilidad absoluta del contrato [N5.4](../CERTIFICACION_N5_4_RENTABILIDAD.md); no cierra QA-FN-04 ni inicia el siguiente punto.

## Causa y corrección

- [Reproducción FIFO](https://github.com/solqaryn/Solqaryn/actions/runs/51088894214/job/157753363293): venta L1,920, costo de salida L1,280 y utilidad L640; por producto y categoría el costo se mostraba como L1,280.04 por multiplicar un unitario ya redondeado.
- El [candidato](https://github.com/solqaryn/Solqaryn/commit/56adf296b7a44c84c39b23bc5dd9e8703f67db5d) recupera el costo histórico distribuido de cada línea a partir del subtotal y la utilidad bruta persistida. No cambia las asignaciones de Kardex, el costo unitario mostrado, los documentos, el esquema ni sus saldos.
- «Hasta» incluye todo el día elegido en el calendario de Rentabilidad. El navegador envía el comienzo UTC del siguiente día; la API conserva el límite superior exclusivo y no cambia otros reportes.

## Evidencia aislada

| Control | Resultado |
|---|---|
| Costos y agrupaciones | FIFO L1,280, Promedio L1,440 y Estándar L1,320. Vendedor, cliente, producto y categoría conciliados con la misma venta, factura y Kardex; subtotales, utilidad cero y negativa, exclusión de borrador/anulación, filtros y aislamiento comprobados. [Pruebas y regresión](https://github.com/solqaryn/Solqaryn/actions/runs/51090493610). El resultado global inicial quedó rojo por un selector de prueba en Chromium; no se atribuye verde global a esta corrida. |
| Filtro de día y relectura en navegador | [Chromium dirigido](https://github.com/solqaryn/Solqaryn/actions/runs/51092748801/job/157767150861) sobre el mismo conjunto de datos en MySQL aislado. Mismo día, límite UTC correcto y celdas de venta, costo y utilidad conciliadas con API y SQL. |
| Factura, devolución y nota de crédito | [Cruce de los mismos documentos](https://github.com/solqaryn/Solqaryn/actions/runs/51092748801/job/157767151102): factura HNL L333.65 (subtotal L300.15, descuento L10.02 e impuesto L43.52), devolución física y crédito aplicado a CxC. El reporte de **ventas confirmadas** conserva venta y costo originales: no realiza neteo implícito de devoluciones ni créditos. Los agrupados de línea no prorratean la cabecera. |
| Cierre obligatorio | [CI coordinado final](https://github.com/solqaryn/Solqaryn/actions/runs/51092748801), éxito. Se reutilizó la evidencia causal aprobada y no se relanzaron los barridos ajenos a Rentabilidad. |

## QA desplegado

Render QA [dep-dcl9c4egekts73crm880](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dcl9c4egekts73crm880) y Vercel personal QA `dpl_Cat35xf9LeTvu6w4tioLKqawq238`, dominio [solqarynqa-nu.vercel.app](https://solqarynqa-nu.vercel.app), con el mismo SHA `42373a26a3889218e97e9f1868166917f48da4c0`. Las diferencias con el candidato de aplicación son únicamente cuatro archivos de pruebas y coordinación. No se aplicó DDL ni se modificó producción.

Se autenticó un lector temporal con solo `VENTAS.VER` en la empresa sintética 195. Las cuatro agrupaciones respondieron por el dominio QA sin devolver ventas ajenas al lector; el contexto 196 se rechazó con 403, el acceso anónimo con 401 y el rango inválido con 400. El cotejo de solo lectura en Hostinger cruzó 15 ventas sintéticas confirmadas con sus líneas, sin diferencia entre costo histórico y utilidad persistida. Es una comprobación SQL separada de la lectura autenticada, no una prueba positiva con esas 15 ventas en el navegador LIVE. El navegador con resultados positivos se validó en MySQL aislado, con el mismo árbol aplicativo. Esquema sin variación (147 tablas, 127 migraciones y 35 triggers); acceso temporal revocado y cantidades de documentos intactas. Marcadores LIVE `QA_FN04_P6_LIVE_IDENTIDAD_FILTRO_Y_AISLAMIENTO=PASS`, `QA_FN04_P6_LIVE_REVOCACION=PASS`, `EXIT=0`.

## Límites contractuales

No hay exportación nativa de Rentabilidad en la interfaz ni en los cuatro endpoints de N5.4. No se acredita una descarga inexistente ni se añade CSV/PDF por inferencia. El margen comercial no equivale a utilidad contable. No se certifican porcentaje de margen, prorrateo de cabecera por línea, rentabilidad por centro, conversión de moneda ni cambios en el tratamiento contable/fiscal de los documentos.
