# QA-UI-01 — Certificación del ciclo correctivo y alcance funcional acreditado

## 2026-12-03 Honduras — CERTIFICADO alcance local de evaluaciones de proveedor; validación LIVE dirigida

[Run 47178087348](https://github.com/solqaryn/Solqaryn/actions/runs/47178087348), SHA `3e59cb6c9348c24ed197f3ce6c6d8ae8ac5456b1`, intento 1 SUCCESS. Scope Lock del plan 144509412327, backend 144509716382, higiene 144509716407, frontend 144509716430, navegador 144509716471, smoke 144509716915 y cierres 144511778601/144518326941 aprobados. [JUnit 15762366345](https://github.com/solqaryn/Solqaryn/actions/runs/47178087348/artifacts/15762366345), SHA256 `8f2bfd6a6a0a8fa8e08d312793c4b619542ae99e051c466c9a454abdf2eeb50a`, descargado y verificado: tests=1, failures=0, errors=0, skipped=0; marcador `QA_EVALUATION_POPULATED=PASS seeded=21 generated=1 paging=PASS recovery=PASS stale_detail=REJECTED rbac=PASS isolation=PASS widths=16`. CERTIFICADOS los escenarios ejecutados en MySQL descartable: 21 evaluaciones persistidas, filtros inválidos y vacíos, página inconsistente, recuperación, detalle concurrente, generación real y relectura, idempotencia, RBAC, aislamiento y 16 resoluciones. No equivale a certificación LIVE ni a ruta integral.

Nueva tanda exclusiva LIVE de `/evaluaciones-proveedor`: verificación causal de los ocho gates y JUnit anterior por digest; protección anónima, autenticación en la cuenta/tenant QA existente, 503 y metadatos inconsistentes, reintento, filtros inválidos sin GET, filtro real y limpieza, estado poblado/vacío, 16 resoluciones, paginación real si disponible, detalle con 503/identidad alterada/reintento y filtros combinados si existen registros; validación de entrada de generación sólo si existe permiso, sin POST de negocio. Se registran explícitamente los estados no ejercitados. Scope Lock, identidad estable de ambas capas y cierre obligatorio; no se repite CI general ni escenarios certificados. Preflight: sintaxis del cuerpo JavaScript validada en V8 y diff exacto revisado; workflow basado en el arnés LIVE de recepciones aprobado, sintaxis YAML/Python y self-test de 18 casos se verifican en el nuevo runner. No se ejecutó Chromium local. Sin cambios aplicativos, API, esquema, permisos, Skills, infraestructura ni datos LIVE. Referencia Humanizer consultada en su pin autorizado. Rollback mediante revert del changeset. QA-UI-01 integral continúa NO CERTIFICADO 0/150; QA-UI-02 sin iniciar.
MAPA_ARQUITECTURA: SIN_CAMBIO.

## 2026-12-01 Honduras — Cierre CERTIFICADO de recuperación LIVE post-V10

[Run 46815114387](https://github.com/solqaryn/Solqaryn/actions/runs/46815114387), SHA causal `325578a194b966b8bd0b21ecdd52b03913190422`, intento 1 SUCCESS. Cinco trabajos obligatorios SUCCESS: plan 143234708158, identidad 143234816642, smoke-after 143235258689, live-auth 143235501804 y cierre obligatorio 143236516099. CI, sweep, priority, smoke previo y V10 omitidos intencionalmente por equivalencia causal acreditada (QA_POST_V10_CAUSAL_EQUIVALENCE=PASS); ninguna prueba seleccionada quedó omitida. QA_REQUIRED_CLOSURE=PASS. No repetir DDL ni gates ya acreditados.

Identidad HTTP y equivalencia: QA_DEPLOYED_BOTH_SHA=PASS (backend/frontend b5ec1209, HEAD 325578a1 equivalente); durante LIVE backend b5ec1209 y frontend 325578a1, ambos árboles funcionales equivalentes y proxy QA verificado. Readiness directo/proxy y binding MySQL PASS. Posteriormente Render dep-dc7qih9srm7s73ai4b80 LIVE y Vercel QA 2ijLS7i8tbwj9ccXMoibZLdHPEkr SUCCESS sobre 325578a1, confirmados por sus conectores personales. No es necesaria otra ejecución ni despliegue manual para publicar esta evidencia documental.

LIVE: 15 endpoints de consulta × 4 contextos (propio permitido, permiso insuficiente 403, empresa ajena 403, anónimo 401), 60 controles PASS; dos sesiones temporales A/B y contextos verificados; 6 recorridos Chromium en almacenes, ubicaciones y reservas (390 y 1280 px), login, vacío real, filtros, limpieza, geometría y restricciones de escritura ejercitados. Validación de rango invertido en reservas. Revocación y readback independiente PASS. V10 sigue CERTIFICADA, 142 tablas y 119 migraciones. La recuperación operativa pendiente tras V10 queda cerrada.

Alcance: sólo los escenarios efectivamente ejercitados y la equivalencia del despliegue causal. No se añaden certificaciones integrales de rutas: 0/54 prioritarias y 0/150 totales, según aceptación binaria. Las brechas restantes son operaciones/modales/estados y consumidores específicos de cada fila, parámetros de detalles, perfiles/acciones no cubiertos y clasificación de propiedad de CuentaContable. Los requisitos de escritura y dependencias no se sustituyen por lecturas LIVE. No abrir QA-UI-02 ni ampliar la cohorte. Este changeset es exclusivamente documental: sin modificación de aplicación, CI, pruebas, permisos, base de datos, infraestructura o gobierno. Equivalencia por diff restringido a documentación; revisión de contenido y readback de commit. No ejecutar nuevamente pruebas por este registro; rollback documental mediante revert. DEV, MAIN y PROD sin intervención operativa.

[Certificado de recuperación LIVE y cobertura exacta](./QA_UI_01_LIVE_POST_V10_CERTIFICACION_2026-12-01.md).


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
