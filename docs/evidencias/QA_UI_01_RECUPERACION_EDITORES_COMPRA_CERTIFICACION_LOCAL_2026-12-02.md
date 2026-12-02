# QA-UI-01 — Certificado local de recuperación de editores de compra

Fecha: 2026-12-02 (Honduras). SOLQARYN / qa / QA_MANUAL_OWNER / PROJECT_SCOPE_LOCK=STRICT.

**CERTIFICADO el alcance local de recuperación de carga, creación y edición persistidas de Solicitudes y Órdenes de compra.** No equivale a certificar integralmente las rutas ni a demostrar escritura comercial en QA desplegado.

## Evidencia causal

- SHA `c1002bc44e760a9796aca98783a3a18f7f79e1e4`, [ejecución 46947797112](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112), intento 1 SUCCESS.
- [Plan 143700757577](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112/job/143700757577): Scope Lock PASS; QA_PURCHASE_EDITOR_CAUSAL=PASS; 19 archivos exactos.
- [Pruebas 143701325734](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112/job/143701325734): Scope Lock, build backend sin errores, bootstrap de MySQL descartable, build frontend, readiness y QA_PURCHASE_EDITOR_BROWSER=PASS.
- [Cierre 143705011569](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112/job/143705011569): QA_REQUIRED_CLOSURE=PASS. Tres trabajos requeridos SUCCESS y once no seleccionados SKIPPED conforme al plan.
- [Artefacto JUnit 15641403982](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112/artifacts/15641403982), 418 bytes, SHA256 `ad1f7c7a895bd93fdda06b76f557eb63e1d8aaf68babbb2247239391c9dcb0dd` registrado por el job. Gate JUnit de cuatro nombres exactos sin failure/error/skipped aprobado.

## Resultados

| Pruebas | Resultado |
| --- | --- |
| Recuperación de editores (unitarias nuevas) | 6/6 |
| Selección de variantes (regresión afectada) | 8/8 |
| Solicitudes de compra (regresión afectada) | 11/11 |
| Total unitarias | 25/25 |
| Chromium, ambos editores a 320/412/768/1920 px | 4/4 |

Se acredita para los dos editores el fallo HTTP 503 y rechazo HTTP 200 con success=false, recuperación de catálogos auténticos, variante vigente, preservación de formulario, rechazo de guardado sin escritura, alta y edición mediante API y MySQL real descartable, lectura posterior de documento/líneas/cantidades/precios, identidad de documento, clave idempotente estable de la orden y rechazo de consulta del documento por otra empresa. Se conserva evidencia de 46934000493 para el SHA anterior, sin atribuirla al frontend modificado.

## Equivalencia y continuidad

[Vercel QA](https://vercel.com/solqaryn-platform/solqaryn_qa/49MaF2ZGnWVrWUsCvqnsUZRDGSRD): READY, proyecto solqaryn_qa, rama qa y SHA causal verificados con la conexión personal autorizada y el espacio SOLQARYN. No sustituye una comprobación de identidad efectiva del alias ni de recuperación funcional LIVE. No se operó sobre el panel de Render. El delta backend y controles entre 058cca0fdda88932a968b9a488fe721901fec326 y el SHA causal no contiene cambios pertinentes; se exige comprobar de nuevo la identidad por capa antes y después del próximo ensayo LIVE.

La nueva tanda LIVE es de lectura comercial exclusivamente: respuesta 503 y rechazo de envelope de catálogos inyectados en navegador QA, comprobación del bloqueo y geometría a 16 anchos por editor, recuperación mediante consultas auténticas, detalle inexistente con 503 seguido de 404 real, parámetros inválidos, lector sin edición, aislamiento A/B y revocación independiente de las identidades temporales QA. No se crean ni modifican documentos de negocio desplegados. No repetir las suites locales aprobadas. La edición exitosa y persistencia sólo están acreditadas en MySQL descartable. Quedan pendientes la nueva evidencia LIVE y operaciones comerciales residuales. Recuento integral 0/54 y 0/150; no iniciar QA-UI-02.
