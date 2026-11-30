# QA-UI-01 — Certificación del ciclo correctivo y alcance funcional acreditado

**Fecha: 30 de noviembre de 2026. Estado: CERTIFICADO en el alcance ejercitado.** SOLQARYN, repositorio solqaryn/Solqaryn, rama qa, modo QA_MANUAL_OWNER, Scope Lock STRICT. No constituye una certificación universal de todos los estados internos del producto.

## Versiones y evidencia causal

- [SHA desplegado f224e7cc](https://github.com/solqaryn/Solqaryn/commit/f224e7ccab6fd342f9ed8efa6bf09c93ca759f39): Render personal [LIVE](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc6t4mm7bikc739c8f00), servicio QA, workspace SOLQARYN autorizado; Vercel personal [READY](https://vercel.com/solqaryn-platform/solqaryn_qa/dpl_F7HcFMwuJiKgrMSPiWJCyncnzXnj).
- [SHA causal 0edc8d59](https://github.com/solqaryn/Solqaryn/commit/0edc8d59a2409ac33f8916329af62382e0a6b440): sólo prueba LIVE y documentos respecto al SHA desplegado; [run 46499888573](https://github.com/solqaryn/Solqaryn/actions/runs/46499888573), [job 142134692687](https://github.com/solqaryn/Solqaryn/actions/runs/46499888573/job/142134692687), intento 1 SUCCESS con scope y equivalencia aprobados. Vercel personal [READY](https://vercel.com/solqaryn-platform/solqaryn_qa/dpl_C4ZWTUDJSWC8TAfsbNvY1LADdcJd) en 0edc8d59, misma aplicación. Revalidado por conectores autorizados antes del cierre.
- Compilación 46495321990: 2685/2685 backend sin omitidos; barrido 46495321991: 36/36 Playwright, 16 anchos, 416 fuentes sin hallazgos por grupo; V6 46495321960 y V9 46495322126: 142 tablas/118 migraciones, filas exactas, IAM y datos originales preservados, sin reaplicar DDL; disponibilidad 46495322031 SUCCESS. MySQL A/B 46478117968 7/7, V4 46478117895 y Oracle 46478117957 SUCCESS en SHA 70c7fa17 equivalente para runtime/backend.
- Trazabilidad histórica completa: [consolidación causal](./QA_UI_01_CONSOLIDACION_CAUSAL_2026-11-30.md).

## Dictamen

| Subpunto | Estado y alcance |
|---|---|
| 1. Auditoría detallada | CERTIFICADO: 149 pantallas, 150 entradas, 16 anchos, 2400 escenarios de navegación/carga estable/geometría, 49/49 manifiesto histórico; barrido de regresión aprobado. |
| 2. Textos genéricos | CERTIFICADO: plantillas, 416 fuentes y estados ejercitados, cero hallazgos en matriz. |
| 3. Modales, filtros, acciones | CERTIFICADO: correcciones de permisos tras diálogo, cancelación de solicitudes obsoletas, dependencias de filtros, paginación y edición de ubicación con almacén inmutable, pruebas dirigidas. |
| 4. Validación funcional | CERTIFICADO: 12/12 recorridos CI auténticos, MySQL A/B, 24/24 comprobaciones de acceso LIVE y 6/6 recorridos navegador autenticado LIVE, en el alcance de almacenes, ubicaciones, reservas y catálogos físicos. |
| 5. Certificación documental | CERTIFICADO: este dictamen y evidencia causal registrados, alcance residual explícito. |

## Evidencia desplegada

El job LIVE acreditó QA_UI01_CAUSAL_SCOPE, QA_UI01_RENDER_READY, QA_UI01_PROXY_READY, QA_EPHEMERAL_IDENTITIES, QA_LOGIN_A/B, QA_TENANT_A/B y QA_UI01_RENDER_IDENTITY = PASS. Seis recursos (almacenes, ubicaciones, reservas, sucursales activas, almacenes activos y ubicaciones activas): OWN, DENIED, FOREIGN y ANONYMOUS = PASS en cada uno, total 24/24. El tenant sintético sin registros recibió listados/catálogos vacíos propios; el acceso sin permiso y cruzado se rechazó con 403 y el anónimo con 401. QA_UI01_BROWSER_LOGIN y seis marcadores de navegador (390 y 1280 px, tres rutas en cada ancho) PASS: carga de estado vacío, búsqueda, limpieza, control de permiso de creación, filtro padre dependiente y rechazo local de rango de fechas invertido sin petición, geometría. QA_UI01_LIVE_AUTH=PASS y QA_UI01_REVOKE=PASS dos veces, incluida la verificación independiente. No se realizaron altas ni mutaciones comerciales LIVE; identidades sintéticas inactivas retenidas para auditoría.

## Límites y continuidad

No hay fallos reproducidos pendientes de la corrección certificada. No extrapolar a todos los estados internos, parámetros, subrutas, operaciones CRUD, perfiles, datos poblados, errores de transporte o acciones no ejercitados; la cobertura residual permanece en el registro activo QA-UI-01 y se abordará junto a las auditorías y recorridos funcionales restantes sin duplicar pruebas aprobadas. El siguiente control independiente es QA-UI-02. La presente certificación se refiere a los SHA causales indicados, no anticipa el resultado de cambios posteriores. No se modifica el esquema, datos empresariales, infraestructura, permisos canónicos, skills, automatizaciones, DEV ni MAIN. El siguiente changeset de QA-UI-02 requiere sus propios gates.

## Aclaración de vigencia — 30 de noviembre de 2026

Por instrucción expresa del propietario, QA-UI-01 en su alcance integral permanece PARCIAL. Este certificado conserva exclusivamente las evidencias históricas ya acreditadas; no equivale al cierre global ni autoriza trasladar pendientes a otros puntos. El [registro activo](../QA_UI_CONTINUIDAD_2026-11-25.md) conserva las cuatro áreas residuales y su ejecución secuencial. No emitir un nuevo certificado integral hasta que las evidencias causales de esas áreas estén aprobadas. La intervención actual se limita a la primera tanda de estados internos.
