# Lote 35 — Candidato de reservas (histórico)

**Lectura vigente para QA-FN-03 (17 de diciembre de 2026, Honduras).** Reservas del lote 35 cerradas: [49363499324](https://github.com/solqaryn/Solqaryn/actions/runs/49363499324/job/151916815155) contiene `QA_CIERRE_LOTE35=PASS` y 13/13 conciliaciones. El resultado global de esa corrida fue FAILURE por otros lotes; [49375501138](https://github.com/solqaryn/Solqaryn/actions/runs/49375501138/job/151959655338) reutilizó y confirmó la evidencia de reservas. Ver [acta coordinada](./QA_LOTES35_40_CIERRE_LIVE_2026-12-14.md).

Ver la [conciliación documental de QA-FN-03](./QA_FN_03_CONCILIACION_DOCUMENTAL_2026-12-17.md) para distinguir cierres, límites y pendientes. Este archivo conserva evidencia de preparación o recuperación, no reemplaza el cierre posterior. Los estados y conteos de la cronología corresponden a la fecha de cada ejecución.

## 2026-12-14 Honduras — Lote 35 CANDIDATO publicado: reservas, relectura y contratos de prueba

- Tras certificar lote 34 en `cbf5707be608083c56b8b73206c8d7889660b57b` (92/150 rutas), se integra el candidato `223cb7964b497002fa3aa8359b95c135f68318b0` sin alterar ninguna de las 92 filas certificadas ni la evidencia previa. Alta/edición: prevención de reenvíos inciertos, venta vinculada inmutable, expiración UTC, claves físicas únicas y reconciliación de cantidades y alcance. Detalle: respuesta de transición y relectura independiente deben conservar identidad, estado, líneas y cantidades; una lectura vacía, obsoleta o alterada invalida la operación.
- Trece casos de regresión adicionales preparados (siete formulario, seis detalle); siete archivos E2E alineados con contrato de paginación totalCount, respuesta completa de borrador y persistencia de activación. Prueba de dos páginas utiliza 200 + 1 registros únicos. Responsive: ayudas dinámicas, mínimos de grid, acciones adaptables. No se cambian backend, APIs, esquema, roles, dependencias ni infraestructura.
- Se ejecuta CI coordinado existente para el nuevo SHA. Pendientes sus resultados, LIVE autenticado, conciliación física y revisión de evidencias; no se acredita lote 35 por publicar. Matriz vigente 92/150, 58 pendientes y 54/54 prioritarias. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

