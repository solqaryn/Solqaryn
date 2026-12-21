# QA-FN-02 — Acta única de certificación en QA
**Resultado técnico: certificado en QA para el alcance interno acordado.** Corte: 20 de diciembre de 2026, Tegucigalpa (UTC−06). Consulte la [matriz de 182 controles](QA_FN_02_MATRIZ_CIERRE_2026-12-20.md). Producción, main y dev no se modificaron.

## Cadena de evidencia y alcance
- Candidato exacto de aplicación: `e3225076b26cf67364ccebdbdce734164b73315f`. [CI integral](https://github.com/solqaryn/Solqaryn/actions/runs/50690168713) con backend, frontend, cuatro barridos y [cierre obligatorio](https://github.com/solqaryn/Solqaryn/actions/runs/50690168713/job/156425751101).
- **QA desplegado:** Render QA `dep-dck63gafngtc73fqd9og` y Vercel personal de QA `dpl_B3zc9ben51aZn9to7Z4xyEHj2VuW` sirvieron el mismo candidato. La prueba del expediente verificó los mismos documentos por API y MySQL; el [navegador](https://github.com/solqaryn/Solqaryn/actions/runs/50695410368/job/156431936280) volvió a leerlos con acceso autenticado. [Comprobación final de solo lectura](https://github.com/solqaryn/Solqaryn/actions/runs/50695719497/job/156432905664): CI y actas, identidad y disponibilidad, esquema y accesos temporales revocados. No se migró ni se volvió a desplegar para el cierre P8.
- **MySQL aislado:** [cinco controles residuales](https://github.com/solqaryn/Solqaryn/actions/runs/50700407862/job/156447714739), sobre el mismo código de aplicación: vencimiento y saldo de CxC; cobro rechazado en período bancario cerrado sin alterar CxC ni crear movimiento; pago de proveedor conciliado no reversible, con la aplicación vigente y CxP L120; débito pendiente que impide cerrar la conciliación; depósito de L25 que se empareja el mes siguiente con el mismo movimiento, sin duplicar. Los primeros intentos de esta prueba tuvieron fallos de preparación/relectura del arnés; no se presentan como verdes ni motivaron cambios de aplicación.
- **Evidencia reutilizada:** las actas de los pasos P1–P7 delimitan superficies, fechas y candidatos. Se reutilizan [Compras](QA_FN_01_ACTA_CIERRE_2026-12-19.md), [Inventario](QA_FN_03_ACTA_CIERRE_2026-12-18.md) y [cobros internos](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384) solo en los recorridos acreditados. No se confunden los 182 controles de la matriz con 182 pruebas LIVE.
- **Exclusiones:** sin dinero real, pasarela, reembolso externo, emisión fiscal, envío real, proveedor bancario real ni pruebas de conversión de divisas. No se infiere conciliación automática, asiento automático o arrastre automático de depósitos. Se acredita el registro que exige cada contrato (auxiliar, Kardex, movimiento o asiento explícito) y los recorridos internos. Los permisos y conciliaciones se acreditan según la superficie descrita por cada fuente, no como auditoría universal. Se preservó el historial sintético y se desactivó el banco ficticio al finalizar P5.

| Paso | Alcance | Evidencia |
|---|---|---|
| P1 | Venta, factura, cobro y navegación | [Acta](QA_FN_02_P1_CIERRE_QA_2026-12-19.md) |
| P2 | Devolución física y Cuarentena | [Acta](QA_FN_02_P2_CIERRE_QA_2026-12-19.md) |
| P3 | Nota de crédito y CxC | [Acta](QA_FN_02_P3_CIERRE_QA_2026-12-19.md) |
| P4 | Anulaciones y dependencias | [Acta](QA_FN_02_P4_CIERRE_QA_2026-12-20.md) |
| P5 | Tesorería y conciliación | [Acta](QA_FN_02_P5_CIERRE_QA_2026-12-20.md) |
| P6 | Contabilidad y movimientos reales | [Acta](QA_FN_02_P6_CIERRE_QA_2026-12-20.md) |
| P7 | Expediente integral con los mismos documentos | [Acta](QA_FN_02_P7_CIERRE_QA_2026-12-20.md) |

## Fila 7 para la matriz general
La fila original llegó como texto. No se identificó un archivo canónico de la matriz general funcional para una actualización in situ; la matriz de UI no es su sustituto. Esta es la fila actualizada para trasladar a esa fuente, sin atribuirle una escritura externa no realizada.

| N.º | Código | Estado | Alcance certificado | Dependencias |
|---:|---|---|---|---|
| 7 | QA-FN-02 | 🟢 Certificado en QA (alcance interno) | Ventas, facturas, cobros, anulaciones, devoluciones, notas de crédito, CxC, CxP, caja, bancos, conciliación y controles contables aplicables. | Administración, inventario y compras en los cruces acreditados. |

La [matriz anterior de conciliación](QA_FN_02_MATRIZ_CONCILIACION_P8_2026-12-20.md) queda como historia del trabajo; este documento y su matriz de cierre son la referencia actual de QA-FN-02.
