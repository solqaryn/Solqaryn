# QA — Certificación integral de galerías de almacenes, ubicaciones y proveedores (10–12)

Fecha: 29 de noviembre de 2026 (Honduras; evidencias UTC del 30 de noviembre). Repositorio `solqaryn/Solqaryn`, rama `qa`, modo `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`. Skill instalada y canónica QA coincidentes. **Estado: CERTIFICADO (10, 11 y 12)** en el alcance ensayado.

## Evidencia causal

- Migración Oracle EF `20261129200500_QaRegistroGaleriaV9`: [46342084051](https://github.com/solqaryn/Solqaryn/actions/runs/46342084051) SUCCESS; 142 tablas, 118 migraciones, nueve triggers, IAM y datos históricos preservados; respaldo cifrado 15343100313. Véase [certificación física](./QA_GALERIAS_REGISTROS_V9_APLICACION_CERTIFICACION_2026-11-29.md). No repetir DDL.
- Backend causal `6e7930ada1815a6d863cade7a5b5519743da5748`: CI 46343100265, persistencia 46343100321, Oracle read-only 46343100215, barrido 46343100348 y viva 46343100226, todos SUCCESS. Frontend causal `adc4374274512f25bd9b2989a72a114837fb6a9f`: 46344543563 y 46344543491 SUCCESS. Barrido correctivo 46345666201 SUCCESS.
- Operaciones reales API/Cloudinary A/B: almacenes `QA_V9_API_ALMACENES_AB=PASS` en 46344764827/job 141604388744; ubicaciones y proveedores `QA_V9_API_UBICACIONES_ALMACEN_AB=PASS`, `QA_V9_API_PROVEEDORES_AB=PASS` y `QA_V9_API_REMAINING_TYPES_AND_NEW_FIXTURES=PASS` en 46346064398/job 141608514716. Ambos runs tuvieron conclusión global FAILURE por incidencias de transporte/reconciliación; se acreditan sólo sus marcadores funcionales exactos. Reconciliación posterior [46347250364](https://github.com/solqaryn/Solqaryn/actions/runs/46347250364) SUCCESS: retirada de cuatro fotos, ocho registros cerrados, revocación de autoridades y readback independiente `QA_V9_COMPLETE_HISTORICAL_RECONCILIATION=PASS`.
- Render personal QA, servicio `srv-dc3390c0916s73fi7q30`: deploy `dep-dc6ecb6i0phs738n0f7g` LIVE, SHA `6e7930ada1815a6d863cade7a5b5519743da5748`, verificado nuevamente por conector al cierre. Vercel personal `solqaryn_qa`, alias `solqarynqa-nu.vercel.app`, deployment `dpl_HY4124VdtSsMBAfKmqpZPvfsjiWw` READY, rama qa y SHA `f8afe18188e989475ab51e4864dfe50f74985d87` verificados. El gate causal de la prueba viva acredita equivalencia del backend y frontend respecto a los árboles previamente certificados. No confundir el target production del proyecto Vercel QA con MAIN/PROD.

## Prueba funcional visual y persistencia

[Run 46351226823](https://github.com/solqaryn/Solqaryn/actions/runs/46351226823), job 141624980197, SHA `f8afe18188e989475ab51e4864dfe50f74985d87`: SUCCESS, 12/12 pasos aprobados. Logs revisados directamente. Scope Lock, equivalencia, autoprueba de auditoría, readiness Render/proxy, listados y login auténtico: PASS.

| Punto | Registro | Escritorio A (1280 × 900) | Móvil B (390 × 844) | Estado |
|---:|---|---|---|---|
| 10 | Almacenes | CERTIFICATE y PERSISTED PASS | CERTIFICATE y PERSISTED PASS | CERTIFICADO |
| 11 | Ubicaciones de almacén | CERTIFICATE y PERSISTED PASS | CERTIFICATE y PERSISTED PASS | CERTIFICADO |
| 12 | Proveedores | CERTIFICATE y PERSISTED PASS | CERTIFICATE y PERSISTED PASS | CERTIFICADO |

Cada escenario acreditó LIST_ROW, PRIVATE_BLOBS_LAYOUT, SAVE_REAL, RELOAD_LAYOUT, READONLY_DETAIL, CERTIFICATE y PERSISTED. Se utilizaron controles reales de los listados y del editor institucional; dos fotografías privadas por escenario, validación de identidad empresarial, cabeceras completas, bytes de las respuestas autenticadas frente a blobs renderizados mediante SHA-256, dimensiones, cambio de portada y orden, guardado y recarga, consulta sin edición y persistencia posterior mediante API y readback SQL. Se comprobaron ausencia de escrituras CRUD ajenas y de solicitudes de galería a orígenes externos; las imágenes institucionales ajenas se distinguen por su URL renderizada exacta. La prueba de navegador complementa los límites, permisos, concurrencia, aislamiento y operaciones del gate de API y CI previamente acreditados.

Marcadores finales: `QA_V9_UI_SIX_REAL_SCENARIOS=PASS`, `QA_V9_PRIOR_FIXTURES_UNRESOLVED=0`, `QA_V9_PRIOR_FIXTURES_RECONCILED=PASS`, ocho bajas lógicas de fixtures del último intento, retirada de fotos y readback sin pendientes, `QA_V9_API_FIXTURES_REVOKED=PASS` y `QA_V9_UI_LIVE_CERTIFICATE=PASS`.

Artefacto visual [15346835995](https://github.com/solqaryn/Solqaryn/actions/runs/46351226823/artifacts/15346835995), `qa-v9-galerias-10-12-visual`, SHA-256 `6ee00a9d9153f5ab7a29b22676efa7918e39cf56fee5ccf4e3ec3471e2fe6a9c`, 221403 bytes, vigente al cierre; expiración 2026-12-14T04:11:54Z. Capturas generadas por Chromium; no se afirma inspección manual de las imágenes. La limpieza se acredita mediante API/adaptador, estado y revocación; no se afirma borrado físico de filas ni inspección administrativa independiente de todos los objetos CDN.

## Cierre y alcance

Los puntos 10, 11 y 12 quedan cerrados en QA: reglas y pruebas, almacenamiento privado, persistencia, integración API/UI, ensayo y aplicación V9, seguridad, aislamiento A/B, operación desplegada y documentación. Las etapas históricas y sus incidencias se conservan en [seguimiento 10–14](./QA_GALERIAS_REGISTROS_10_14_2026-11-29.md). Los puntos 13 y 14 mantienen su estado previo; no se inicia trabajo nuevo ni se reabre QA-FN-05. Cambios de cierre exclusivamente documentales, sin modificar aplicación, workflows, migraciones, datos, permisos, servicios, skills, automatizaciones, DEV ni MAIN. Rollback documental por revert ordinario en qa; para una incidencia operativa futura, evaluar flag QA y recuperación supervisada, nunca Down destructivo. SKREF-06 consultada en su origen y pin autorizado para redacción técnica.
