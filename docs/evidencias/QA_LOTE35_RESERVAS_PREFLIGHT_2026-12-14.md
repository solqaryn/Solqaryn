# Lote 35 — Preflight de reservas (histórico)

**Lectura vigente para QA-FN-03 (17 de diciembre de 2026, Honduras).** Reservas del lote 35 cerradas: [49363499324](https://github.com/solqaryn/Solqaryn/actions/runs/49363499324/job/151916815155) contiene `QA_CIERRE_LOTE35=PASS` y 13/13 conciliaciones. El resultado global de esa corrida fue FAILURE por otros lotes; [49375501138](https://github.com/solqaryn/Solqaryn/actions/runs/49375501138/job/151959655338) reutilizó y confirmó la evidencia de reservas. Ver [acta coordinada](./QA_LOTES35_40_CIERRE_LIVE_2026-12-14.md).

Ver la [conciliación documental de QA-FN-03](./QA_FN_03_CONCILIACION_DOCUMENTAL_2026-12-17.md) para distinguir cierres, límites y pendientes. Este archivo conserva evidencia de preparación o recuperación, no reemplaza el cierre posterior. Los estados y conteos de la cronología corresponden a la fecha de cada ejecución.

- CI causal: [49310126847](https://github.com/solqaryn/Solqaryn/actions/runs/49310126847), SHA f4d3b4d17657c3318622b6f452047132373d4be4, SUCCESS; no se repite.
- Lote 36 publicado por avance directo: b45f5ecf02688ed38375ab3c2880a8790a40b41f, [49318135287](https://github.com/solqaryn/Solqaryn/actions/runs/49318135287), Scope Lock, higiene y smoke SUCCESS; otras pruebas en ejecucion al registrar esta evidencia.
- Verificador fisico: trece consultas SELECT parametrizadas exclusivamente por IDs sinteticos validados, motivo codificado en HEX, estados finales consumida/liberada/cancelada/expirada, lineas, stock y aislamiento. 13/13 unitarias locales PASS; las trece consultas evaluadas en un esquema sintetico SQLite, no MySQL QA. Se conserva la distincion entre consumo de reserva y movimiento fisico.
- Workflow independiente de preflight: identidad QA, TLS, esquema V12, 13 EXPLAIN, sin operaciones DML/DDL, sin crear cuentas ni tocar empresas existentes. Evidencia JSON sin datos de empresas. Pendiente resultado de GitHub y ejecucion LIVE positiva autenticada con conciliacion y revocacion.
- No se certifica lote 35 ni 36. Matriz vigente 92/150, 58 pendientes, 54/54 prioritarias. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.
