# QA-UI-01 — Certificado local de selectores de variantes de Solicitudes y Órdenes de compra

Fecha: 2026-12-02 Honduras. SOLQARYN / solqaryn/Solqaryn / qa / QA_MANUAL_OWNER / PROJECT_SCOPE_LOCK=STRICT.

**CERTIFICADO el alcance exacto de las ocho pruebas unitarias nuevas, once regresiones y cuatro escenarios E2E locales de selección de variantes.** No equivale a certificar integralmente ninguna ruta.

## Evidencia causal

- [Run 46928534844](https://github.com/solqaryn/Solqaryn/actions/runs/46928534844), SHA `9c9f895d65a56defc6a27d6abe1cd5db0d29e1aa`, intento 1: el [job 143630411920](https://github.com/solqaryn/Solqaryn/actions/runs/46928534844/job/143630411920) registra dos archivos de pruebas aprobados, 8/8 y 11/11, total 19/19. El paso posterior E2E falló por contrato HTTP, no por unitarias.
- [Run 46931658184](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184), SHA `e4e66230e13da0253a19bffc6cc6f3ebbda5376f`, intento 1 SUCCESS.
- [Plan 143641643467](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184/job/143641643467): Scope Lock, identidad, recuperación causal y conservación de las 19 unitarias y 20 casos de catálogos PASS.
- [Navegador 143641867851](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184/job/143641867851): API y MySQL descartable, compilación Angular, cuatro casos PASS; QA_PURCHASE_UNIT_EVIDENCE=REUSED; QA_PURCHASE_VARIANTS_BROWSER=PASS cases=4.
- [Cierre 143643776959](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184/job/143643776959): QA_REQUIRED_CLOSURE=PASS.
- [JUnit 15634478495](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184/artifacts/15634478495), SHA256 `fb114a0f18b975874ac9eb93211667394fcb7e0cf421b69a5f20bae42d1f53a3`, 424 bytes: ZIP descargado y hash recalculado, XML leído, cuatro nombres exactos, cero failure/error/skipped. No se repitieron las pruebas verdes.

| Alcance | Resultado |
| --- | --- |
| Ocho unitarias de selección | 8/8 PASS, equivalencia |
| Regresión afectada de Solicitudes de compra | 11/11 PASS, equivalencia |
| Selector de ambos formularios a 320 px | PASS |
| Selector de ambos formularios a 412 px | PASS |
| Selector de ambos formularios a 768 px | PASS |
| Selector de ambos formularios a 1920 px | PASS |

Las unitarias acreditan cancelación de respuestas antiguas, identidad de línea y eliminación, filtrado por producto, rechazo de envoltorio, recuperación, fallos de transporte, catálogo vacío válido, payload y bloqueo ante fallos. Los casos Chromium acreditan dos productos y variantes comerciales persistidos con las cuatro dimensiones, lectura propia autenticada, denegación ajena HTTP 400 con envoltorio genérico idéntico a producto inexistente, anónimo 401, selección, cambio, eliminación de fila, conservación de variante de la otra fila y cancelación sin mutación de documentos comerciales. Los cuatro anchos son representantes; no se atribuyen los 16 anchos a la prueba local. Los fixtures son exclusivamente desechables.

## Equivalencia y límites

El changeset de recuperación no cambia frontend, backend, unitarias, dependencias, esquema ni controles. [Vercel personal SOLQARYN QA READY](https://vercel.com/solqaryn-platform/solqaryn_qa/A2KGp5nbUf91rbKka9rUbfXhYWGa), proyecto QA y SHA exacto `e4e66230e13da0253a19bffc6cc6f3ebbda5376f` comprobados. Falta evidencia funcional LIVE de los formularios y equivalencia por capa del backend efectivo. La siguiente tanda preparada usa únicamente endpoints QA canónicos, IAM temporal A/B y revocación independiente; verifica catálogos vacíos auténticos, selectores, eliminación de línea, guardado inválido, cancelación, perfil lector y 16 resoluciones sin escrituras de negocio. No se atribuye población de productos o persistencia comercial LIVE al ensayo vacío. No se aplica migración. No se consulta otro workspace ni se realiza despliegue manual. No se inicia QA-UI-02.

Quedan pendientes operaciones y dependencias residuales de la matriz, incluidas edición y persistencia comerciales donde corresponda, reconciliación de los demás consumidores y titularidad de Plan de cuentas. Recuento integral: 0/54 y 0/150. Ver matriz oficial y continuidad. Rollback del nuevo arnés por revert; se conserva evidencia local aprobada.
