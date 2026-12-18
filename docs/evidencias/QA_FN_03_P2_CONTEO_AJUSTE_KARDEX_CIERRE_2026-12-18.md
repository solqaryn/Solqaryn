# QA-FN-03 P2 — Cierre de conteo → ajuste confirmado → Kardex

**Certificado en QA dentro del alcance de este recorrido.** 18 de diciembre de 2026, Honduras. El bloque global QA-FN-03 sigue abierto por P3 y P4.

## Recorrido acreditado

| Control | Resultado |
| --- | --- |
| Conteo ciego, captura y aprobación | Existían 12 unidades. Se contaron 9, con diferencia de −3. |
| Ajuste borrador generado por ese conteo | Conservó saldo físico y disponible de 12, con reserva y tránsito en cero. El reintento devolvió el mismo ajuste. Kardex no cambió en borrador. |
| Confirmación del mismo ajuste | El saldo físico y disponible pasó de 12 a 9. El ajuste conserva sus valores anterior y nuevo; no se creó un ajuste independiente. |
| Origen y unicidad | MySQL y API de Kardex devolvieron un solo movimiento de 3 unidades con el ID del ajuste generado por el conteo. El reintento de confirmación fue rechazado sin duplicar ni volver a reducir el saldo. |
| Aislamiento | Una segunda empresa sintética legítima no pudo confirmar el ajuste de la primera (404 de alcance). No cambió el saldo al intentar la operación ajena. |

## Evidencias y entorno

- [Lote 34 anterior](./QA_LOTE34_CONTEOS_2026-12-14.md): conservado; acreditaba hasta el borrador.
- [MySQL descartable y API](https://github.com/solqaryn/Solqaryn/actions/runs/50317504794/job/155211355650): marcador `QA_FN03_P2=PASS stock=12-to-9 source=conteo-ajuste kdx=1 replay=no-writes mysql=ephemeral`.
- [QA desplegado, API y conciliación física MySQL](https://github.com/solqaryn/Solqaryn/actions/runs/50318461528/job/155214678514): empresa sintética A 187, conteo **13**, ajuste **5**, movimiento **46**. Marcadores `QA_FN03_P2_LIVE=PASS` y `QA_FN03_P2_LIVE_REVOCACION=PASS`. La segunda empresa y los accesos temporales se revocaron; se preservó el historial de la prueba.
- Backend QA `860501429c622b324772c925c4d1271fac85313e`, frontend QA `7ae3351f0c140b3ee77298866b35202ebf0b1aaa`. Se verificó identidad de ambas capas y no hubo cambios de aplicación, nuevo despliegue, pagos ni producción.
- El lote de ajuste independiente no se repitió. Esta acta no afirma una nueva prueba de interfaz de navegador; acredita la transición por API y los registros físicos exactos.
