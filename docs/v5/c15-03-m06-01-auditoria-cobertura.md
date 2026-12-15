# C15-03.M06.01 — Auditoría de correspondencia de pruebas de seguridad y tenancy

DEV05 Javier | 2026-12-14 HN | PLAN fila 2264 | R0 documental | V17 2000002264 | dev STRICT | base dc7246b5fe4c22622e02685690da281c3b9ec67e.

## Criterio y evidencia causal

D/P:S: reconciliar el alcance real de M05, sin convertir una regla aislada o doble en prueba de integración. Las seis M05 están LISTO; los jobs indicados fueron consultados y sus conclusiones SUCCESS y resultados dirigidos contrastados en logs. No se presume equivalencia de SHA históricos con el HEAD. No hay cambio de runtime, autorización, datos, proveedor ni arquitectura.

| ID / SHA causal | Ejecución fuente | Cobertura efectivamente observada | Límite de inferencia |
|---|---|---|---|
| M05.01 / 22909f0884b72c0145584e1bb380fa36ff15ec2a | [44478138543/135403561632](https://github.com/solqaryn/Solqaryn/actions/runs/44478138543/job/135403561632) | 6/6 xUnit: cinco superficies, revocación, actor/propiedad y cancelación; preflight nunca concede ejecución | Reglas y lector de evidencia aislados; no acreditan HTTP/SQL ni transporte real de archivos/jobs. |
| M05.02 / 492b0ee0f5e66f04dbb72f9adc1c6090ffe0a655 | [44478980680/135406317188](https://github.com/solqaryn/Solqaryn/actions/runs/44478980680/job/135406317188) | 6/6 contrato controlador/DTO: GET autenticado, no-store, cuatro propiedades, denegación de suplantación y revocación, auditoría | Prueba de contrato, no prueba integral de JWT firmado ni persistencia. |
| M05.03 / 55ba21c2dbf6b98459707776bca42b2b6f42865a | [44481728026/135415319147](https://github.com/solqaryn/Solqaryn/actions/runs/44481728026/job/135415319147) | 3/3: Oracle EF/MySQL 8.4 aislado, membresía, revocación, rollback, no escalación global y dos conexiones no autorizadas rechazadas | Persistencia real, no acredita cada endpoint público ni ejecución de proveedor externo. |
| M05.04 / 79bb69d4c11ca2a9b5ffcc1aabe930c72644c285 | [44479329447/135407445662](https://github.com/solqaryn/Solqaryn/actions/runs/44479329447/job/135407445662) | 4/4 Chromium con JWT firmado/API y MySQL descartable: lectura global de cuatro fronteras 320/1280, GET sin mutación, A y B sólo contexto propio | Caso positivo, no cubre todas las mutaciones negativas; no campo ni dispositivos físicos. |
| M05.05 / c805ffb7432431ee5264efb3351a7222ecbc8f43 | [49348308935/151862244938](https://github.com/solqaryn/Solqaryn/actions/runs/49348308935/job/151862244938) | 5/5 MySQL propiedad A/B, CSV/XLSX, revocación y cuarentena; cero fallos/skips según TRX | Artefacto 16787244372 registrado en PLAN; este documento no recalcula ZIP ni extrapola a todos los consumidores. |
| M05.05 / 87c4178a (referencia histórica del PLAN; no se inventa SHA40) | [49296261103/151676367188](https://github.com/solqaryn/Solqaryn/actions/runs/49296261103/job/151676367188) | Job JWT/MySQL negativo y revocación SUCCESS; PLAN registra 12/12 | Antecedente de regresión, no sustituye ejecución correctiva posterior. |
| M05.06 / 7c0f1ed919570a5a37f8c9316d2ee31d37e723bf | [49377171437/151965624057](https://github.com/solqaryn/Solqaryn/actions/runs/49377171437/job/151965624057) | 13/13 real JWT/API/MySQL/Chromium: headers falsos, sucursal, logo ajeno, alg none, token alterado, revocación SQL, credencial contextual, alternancia A/B y recuperación accesible | Quarantenas son denegaciones de seguridad, no capacidad comercial activa; no asegura rendimiento de campo ni exhaustividad global. |

## Reconciliación del criterio

- Tenant y control plane: pruebas reales M05.04/M05.06 y reglas M05.01/M05.02 se complementan; no duplicar sus totales como casos distintos. Las pruebas de autoridad global no autorizan grants reales.
- Sucursal/propiedad/archivos: M05.05 y M05.06 demuestran las operaciones y cuarentenas nombradas; no se afirma enumeración universal de rutas ni proveedor externo de archivos.
- Jobs: M05.01 prueba barreras y ausencia de grant a nivel de regla. No se obtuvo aquí prueba de entrega real, idempotencia de consumidor o proveedor externo. Mantener ese límite visible para M06.03/05/06 y no certificar la fase terminal por este inventario.
- La evidencia M05.06 corrige un fallo de lectura de respuesta vacía; el antecedente fallido no se cuenta como PASS. No se confunde cobertura global C15-04 con esta auditoría de seguridad C15-03.
- Los límites anteriores son condiciones de evaluación terminal y no defectos nuevos demostrados ni aceptación de riesgo. Si un consumidor cambió materialmente, revisar diff y ejecutar su integración dirigida; no asumir equivalencia global ni repetir verdes sin cambio causal.

A0: diff exclusivamente documental, criterio D/P:S completo, fuente y alcance separados. A1/A2: se revisaron siete jobs y los resultados dirigidos de seis de ellos; no afirmar casos no inspeccionados. A3: nueva integración NO_APLICA a la edición documental; se preserva evidencia real histórica y su limitación. A4: Scope Lock/V5/CI pertinente del nuevo SHA; pendiente a publicación. A5 crítica DEV después de A4. P0/P1 nuevo documental no identificado, no es certificación del producto global. Reversión ordinaria del commit documental; ninguna mutación de datos, permisos, QA/main/PROD ni promoción.
