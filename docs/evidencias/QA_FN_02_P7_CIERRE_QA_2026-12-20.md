# QA-FN-02 P7 — Expediente comercial integral (P4.01–P4.12)

**P7 certificado en QA dentro del alcance documentado, 20 de diciembre de 2026.** Rama QA, sin operaciones reales ni producción. Candidato exacto `e3225076b26cf67364ccebdbdce734164b73315f`.

## Identidad y reconciliación del expediente

| Control | Evidencia aislada | QA desplegado |
|---|---|---|
| Cotización → pedido → reserva | La cotización aceptada originó un solo pedido; la reserva consumió disponibilidad de la misma partida de origen. Sin identificador o con el de otra empresa, se rechazó. | QA desplegado 50693923312 confirmó las lecturas y la reserva. |
| Preparación → despacho → venta/factura | Facturar antes de completar la preparación se bloqueó. Despachar antes de empacar pasó de 500 a rechazo 400 sin cambio de estado ni inventario. El picking, empaque y despacho usaron la reserva vinculada; la salida y factura se registraron al facturar una sola vez. | QA desplegado reprodujo el rechazo 400, despacho correcto y vínculo al mismo documento. |
| Factura → cobro | L40 parcial en la misma factura, costo de salida L100, saldo leído y un solo pago al reintentar. El caso directo usó cobro total, sin repetir el paquete anterior de cobros. | QA desplegado 50694305905 aprobó el cruce, incluidos referencia y recuperación por el mismo pago. |
| Devolución → crédito → reversión | La factura parcialmente pagada aceptó la devolución física sin reembolso. Misma serie, ubicación, costo y una unidad apta disponible; se concilió el saldo público de partida con existencias y Kardex. La nota vinculó devolución y factura; aplicaciones en dos tramos hasta saldo cero, revertidas sin duplicar; se conservaron los documentos. No se permitió cascada de anulación sobre pedido despachado. | QA desplegado 50694305905: misma serie y documento reencontrados, saldo completamente cubierto y restituido, reversión única y bloqueo de cascada. |
| Contraste venta directa | Regla fiscal limitada al producto, precio del catálogo L100.05 × 3 = L300.15, descuento L10.02, impuesto L43.52: factura HNL L333.65. La solicitud intentó un precio distinto sin desplazar al del catálogo. Pago total y devoluciones 1 + 2, costo original y exceso acumulado rechazado. | QA desplegado 50694305905 aprobó importes, cobro y reingresos. |
| Anulación elegible | Mismo pedido de otro escenario, sin despacho ni cobros: saldo final cero, stock restaurado una vez y sin egreso implícito. | QA desplegado 50694305905, stock restaurado, saldo cero y reintento sin duplicado. |
| Cuarentena | Escenario independiente: una serie dañada en cuarentena, físico/reservado/disponible vendible 0/0/0, reserva ordinaria denegada y reversión única; no cambió el expediente apto. | Evidencia aislada del candidato y alcance rehabilitado de P2. |
| Seguridad y límites | A/B denegado sobre partida, documentos y escritura. Conservación de historial, resultados sintéticos, sin pasarela, reembolso externo ni factura fiscal real. Moneda operativa HNL; no se inventó conversión. | El propietario sintético leyó el retorno; el contexto sin membresía en B recibió 403. Revocaciones aprobadas. |

## Fuentes
- [Recorrido de cobros anterior](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384), reutilizado en alcance. Cruces nuevos probados sobre el mismo documento, no reauditoría de todas las formas de cobro.
- [Cadenas ejecutadas](https://github.com/solqaryn/Solqaryn/actions/runs/50689504946/job/156413236748): marcadores de expediente principal, directa fiscal y anulación elegible aprobados. Job global rojo por tipo de almacén mal configurado en el fixture de cuarentena.
- [Cuarentena en el candidato publicado](https://github.com/solqaryn/Solqaryn/actions/runs/50690168474/job/156415353629), verde. [Auditoría de esquema en lectura](https://github.com/solqaryn/Solqaryn/actions/runs/50690168506/job/156415354031), verde, historial 127.
- [CI coordinado](https://github.com/solqaryn/Solqaryn/actions/runs/50690168713), verde, incluidos los cuatro barridos.

- [Expediente en QA desplegado](https://github.com/solqaryn/Solqaryn/actions/runs/50694305905/job/156428439064): marcadores comprobados de expediente principal, directa fiscal y anulación elegible; revocaciones aprobadas. El job global no estaba verde por una expectativa incorrecta en navegador. No se atribuye al job la comprobación visual que falta.
- Render QA `dep-dck63gafngtc73fqd9og` y Vercel personal en vista previa `dpl_B3zc9ben51aZn9to7Z4xyEHj2VuW` sirven el mismo candidato exacto en el dominio exclusivo de QA. Costeo, trazabilidad y devolución quedaron limitados a las empresas sintéticas autorizadas. Sin migración y sin producción.
- [Navegador y relectura final](https://github.com/solqaryn/Solqaryn/actions/runs/50695410368/job/156431936280): las mismas cotización, pedido, preparación, factura, pagos, devolución y nota, más el contraste fiscal de la directa. El navegador no repitió cobros ni mutaciones comerciales. Se usó únicamente el propietario sintético verificado y se revocó al terminar, con comprobación independiente.
- **Siguiente:** P8 (certificación integral y matriz). Esta acta cierra P7; no cambia por sí sola la fila global de QA-FN-02.
