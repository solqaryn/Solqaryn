# Acta única de cierre — QA-FN-03 Inventario

**Cerrado en QA, dentro del alcance acordado, el 18 de diciembre de 2026.** La certificación reúne evidencia de operaciones reales de prueba, MySQL aislado y QA desplegado. No es una promoción a producción.

| Bloque | MySQL aislado | QA desplegado |
| --- | --- | --- |
| [P1 · Costeo efectivo](./QA_FN_03_P1_COSTEO_CIERRE_2026-12-18.md) | Valoración de entradas, salidas y reversión por método, persistencia y controles de concurrencia e idempotencia. | FIFO L1,280, Promedio L1,440 y Estándar L1,320. Costos y existencias conciliados con Kardex, reversión al costo original, sin cobros ni duplicados. 18/18 comprobaciones en navegador. |
| [P2 · Conteo → ajuste → Kardex](./QA_FN_03_P2_CONTEO_AJUSTE_KARDEX_CIERRE_2026-12-18.md) | [Prueba dirigida](https://github.com/solqaryn/Solqaryn/actions/runs/50317504794/job/155211355650): mismo conteo y mismo ajuste, con conciliación de saldos e idempotencia. | [Validación](https://github.com/solqaryn/Solqaryn/actions/runs/50318461528/job/155214678514): conteo 13 → ajuste 5 → movimiento 46. Borrador: 12; confirmación: 9. Un solo movimiento, con origen, y empresa ajena rechazada. |
| [P3 · Trazabilidad](./QA_FN_03_P3_TRAZABILIDAD_CIERRE_2026-12-18.md) | [Esquema y flujo A/B](https://github.com/solqaryn/Solqaryn/actions/runs/50329318789/job/155252487941): misma partida, lote y serie, saldos y reversión. | [Recepción y reserva](https://github.com/solqaryn/Solqaryn/actions/runs/50346114305/job/155311042414) y [factura, reversión y Kardex](https://github.com/solqaryn/Solqaryn/actions/runs/50346871161/job/155313659674) sobre el mismo pedido. Empresa B aislada e intacta; accesos de prueba revocados. |

## Evidencia anterior reutilizada, sin repetir pruebas

- Política de costeo: vigencia, historial, cambio y aislamiento A/B ([lote 37](./QA_LOTE37_COSTEO_FRONTEND_2026-12-14.md)).
- Existencias, movimientos y ajustes independientes: alta, relectura, origen, aplicación y restitución ([lotes 31–32](./QA_LOTES31_32_INVENTARIO_CANDIDATO_2026-12-13.md) y [ciclo físico](./QA_UI_01_LOTE_10_INVENTARIO_2026-12-08.md)).
- Transferencias: origen/destino, despacho, recepción y conciliación. Cancelación en tránsito y recepción con diferencias tienen cobertura de backend, no ejecución LIVE de esos dos casos ([lote 33](./QA_LOTE33_TRANSFERENCIAS_2026-12-14.md)).
- Conteo ciego, captura, aprobación y borrador sin cambio de stock ([lote 34](./QA_LOTE34_CONTEOS_2026-12-14.md)).
- Reservas, liberación, consumo, cancelación, expiración, identidad logística, Kardex, valorización, salud y reconciliación ([lotes 35, 36 y 39](./QA_LOTES35_40_CIERRE_LIVE_2026-12-14.md)).

## Cierre técnico y límites

El [CI coordinado](https://github.com/solqaryn/Solqaryn/actions/runs/50338092648) pasó backend, frontend, cuatro barridos y cierre obligatorio para el código desplegado en Render QA. La activación de P3 se limitó a dos empresas sintéticas; los datos de prueba se conservan como evidencia y sus accesos quedaron desactivados. La integración con Compras y Ventas se acredita mediante las operaciones y reversiones documentadas, no como certificación de todas sus variantes. No hubo cobros, emisión externa, nuevo despliegue de Vercel ni cambio de producción. La [matriz de conciliación](./QA_FN_03_CONCILIACION_DOCUMENTAL_2026-12-17.md) conserva el alcance y los antecedentes.
