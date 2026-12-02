# QA-UI-01 — Certificado LIVE de selectores de Solicitudes y Órdenes de compra

Fecha: 2026-12-02 (Honduras). SOLQARYN / solqaryn/Solqaryn / qa / QA_MANUAL_OWNER / PROJECT_SCOPE_LOCK=STRICT.

**CERTIFICADO el alcance LIVE exacto de los estados vacíos y operaciones no mutantes de los dos formularios, incluidos RBAC y aislamiento A/B.** No equivale a certificar integralmente ninguna ruta ni a acreditar persistencia comercial LIVE.

## Evidencia causal

- SHA `43ae183b908a080b313a7f197440e7d75c1f2409`, [run 46934000493](https://github.com/solqaryn/Solqaryn/actions/runs/46934000493), intento 1 SUCCESS.
- [Plan 143650473420](https://github.com/solqaryn/Solqaryn/actions/runs/46934000493/job/143650473420): Scope Lock, QA_PURCHASE_LIVE_IDENTITY_SELF_TEST y QA_PURCHASE_LIVE_CAUSAL PASS; 19 unitarias y 4 E2E locales conservados de 46928534844 y 46931658184, respectivamente.
- [LIVE 143650587853](https://github.com/solqaryn/Solqaryn/actions/runs/46934000493/job/143650587853): Scope Lock y readiness PASS. Identidad final por capa: backend `058cca0fdda88932a968b9a488fe721901fec326`, frontend `43ae183b908a080b313a7f197440e7d75c1f2409`. Equivalencia comprobada mediante ancestro y diff de capas/controles. Vercel QA [estado SUCCESS](https://vercel.com/solqaryn-platform/solqaryn_qa/CgyNydoFp1ycHRAE6sYAEHydgMBF) sobre el SHA causal. No se infiere igualdad de SHA entre capas.
- [Cierre 143651265364](https://github.com/solqaryn/Solqaryn/actions/runs/46934000493/job/143651265364): QA_PURCHASE_LIVE_CLOSURE=PASS.

## Resultados individuales

| Ancho (px) | Solicitudes | Órdenes |
| --- | --- | --- |
| 320 | PASS | PASS |
| 360 | PASS | PASS |
| 375 | PASS | PASS |
| 390 | PASS | PASS |
| 412 | PASS | PASS |
| 414 | PASS | PASS |
| 430 | PASS | PASS |
| 480 | PASS | PASS |
| 768 | PASS | PASS |
| 1024 | PASS | PASS |
| 1280 | PASS | PASS |
| 1440 | PASS | PASS |
| 1920 | PASS | PASS |
| 2048 | PASS | PASS |
| 2400 | PASS | PASS |
| 2560 | PASS | PASS |

Los 32 marcadores individuales del job LIVE están aprobados, además de los cinco marcadores de login A, login B, lector, guardado inválido y ausencia de escrituras. Se acreditan catálogos vacíos auténticos, añadir/retirar líneas y selector de variante deshabilitado sin producto, geometría de la línea, cancelación y guardado inválido. Las 16 comprobaciones de lecturas propias antes/después y las 12 de contexto ajeno/anónimo están aprobadas en Productos, Proveedores, Solicitudes y Órdenes; tenant ajeno 403, anónimo 401. Revocación QA_UI01_REVOKE=PASS tanto en el finally como en su paso independiente. QA_PURCHASE_SELECTORS_LIVE=PASS. No se crearon documentos comerciales ni se aplicó DDL.

## Continuidad

Se conservan los 20 casos de catálogos, el certificado local de selectores y la cobertura LIVE indicada. La nueva revisión encuentra que fallos en catálogos pueden convertirse en listas vacías y que el reintento del detalle de Solicitudes puede perder la intención de edición. Se prepara corrección dirigida, alta y edición persistidas en MySQL descartable y regresión de los dos consumidores afectados; la evidencia anterior sólo acredita su SHA y alcance. No se atribuye certificación de los cambios nuevos antes de CI ni equivalencia LIVE del nuevo frontend. Recuento integral 0/54 y 0/150; no iniciar QA-UI-02. Exclusivamente QA.
