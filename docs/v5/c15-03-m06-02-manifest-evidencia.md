# C15-03.M06.02 — Manifest de evidencia reproducible

R0 documental, DEV05, 2026-12-14 HN. Alcance: siete fuentes causales de M05; fija versión, diff y localización de evidencia, sin convertir los resultados históricos en PASS global. Complementa M06.01; no modifica código, datos, grants ni infraestructura. Base 73a77ae048d4cf1e6a1c38ecc533b078329aa570. V17 2000002265.

## Fuentes

| Prueba | SHA40 | Diff causal (además de CHANGELOG) | Run/job y resultado |
|---|---|---|---|
| M05.01 | 22909f0884b72c0145584e1bb380fa36ff15ec2a | .github/workflows/v20-c15-03-m05-01-tenancy-rule-matrix.yml; backend/tests/Solqaryn.Tests/Application/C1503M0501TenancyRuleMatrixTests.cs; docs/v5/c15-03-m05-01-tenancy-rule-matrix.md | [44478138543/135403561632](https://github.com/solqaryn/Solqaryn/actions/runs/44478138543/job/135403561632), 6/6 |
| M05.02 | 492b0ee0f5e66f04dbb72f9adc1c6090ffe0a655 | .github/workflows/v20-c15-03-m05-02-platform-session-contract.yml; backend/tests/Solqaryn.Tests/API/Controllers/C1503M0502PlataformaSesionApiContractTests.cs; docs/v5/c15-03-m05-02-platform-session-contract.md | [44478980680/135406317188](https://github.com/solqaryn/Solqaryn/actions/runs/44478980680/job/135406317188), 6/6 |
| M05.03 | 55ba21c2dbf6b98459707776bca42b2b6f42865a | .github/workflows/v20-c15-03-m05-03-mysql.yml (corrección; fuente anterior 6b2cfe5fd73056cd378af44d1aa7b0022396ca1a en PLAN) | [44481728026/135415319147](https://github.com/solqaryn/Solqaryn/actions/runs/44481728026/job/135415319147), 3/3: una integración MySQL y dos rechazos de conexión no aislada |
| M05.04 | 79bb69d4c11ca2a9b5ffcc1aabe930c72644c285 | .github/workflows/v20-c15-03-m05-04-jwt-positive.yml; docs/quality/C15-03.M05.04-positive-jwt-acceptance.md; frontend/e2e/c15-03-m05-04-jwt-positive.spec.ts | [44479329447/135407445662](https://github.com/solqaryn/Solqaryn/actions/runs/44479329447/job/135407445662), 4/4 Chromium |
| M05.05 propiedad | c805ffb7432431ee5264efb3351a7222ecbc8f43 | .github/workflows/v23-c15-03-m05-05-ownership-mysql84.yml | [49348308935/151862244938](https://github.com/solqaryn/Solqaryn/actions/runs/49348308935/job/151862244938), 5/5 MySQL 8.4 |
| M05.05 JWT | 87c4178ad5c78d557330cd8159d951a68e9a2ed6 | frontend/e2e/c15-03-m05-05-jwt-negative.spec.ts | [49296261103/151676367188](https://github.com/solqaryn/Solqaryn/actions/runs/49296261103/job/151676367188), SUCCESS; 12/12 registrado en PLAN, contador no reinspeccionado |
| M05.06 | 7c0f1ed919570a5a37f8c9316d2ee31d37e723bf | frontend/e2e/c15-03-m05-05-jwt-negative.spec.ts | [49377171437/151965624057](https://github.com/solqaryn/Solqaryn/actions/runs/49377171437/job/151965624057), 13/13 |

## Artefactos

Metadatos consultados por API: SHA de origen exacto, no expirado al consultar, tamaño y digest publicados. No se descargó ni recalculó el ZIP; no se atribuye verificación de contenido.

| Run | ID / nombre | Bytes | SHA256 publicado |
|---|---|---:|---|
| 49348308935 | 16787244372 / c1503-m0505-ownership-mysql84 | 2500 | c61e9781e55f595a77296f054a43fe9b4d8ae53aeeac5e62134d3dd5b84c516b |
| 49296261103 | 16756470849 / c15-03-m05-05-real-jwt-negative-evidence | 388431 | 027c6d06f8ab76a0fb92086bbc60995f149f9100f0608ee4497d347eb5fc8a88 |
| 49377171437 | 16802996281 / c15-03-m05-05-real-jwt-negative-evidence | 2372872 | cbab6d1ffc5df219c4bf7c4baa184a0b6597b6e470568cd965196f6d051de03d |

M05.01–03: API no listó artefactos. M05.04: log identifica subida 14507268684; API no lo lista actualmente. No inferir expiración ni contenido. Conservar runs/jobs como localizadores.

## Reproducción y límites

1. Consultar diff del SHA40 de la fila, sin modificar ramas compartidas; usar el workflow causal del mismo SHA y su job/log para restaurar exactamente su filtro y dependencias.
2. Para xUnit de reglas y contrato, ejecutar el filtro de clase indicado por el job; para M05.03 usar C1503M0503MySqlTenantPersistenceIntegrationTests, con MySQL 8.4 aislado y rechazos negativos; nunca apuntar a un almacén compartido.
3. Para Chromium, utilizar el spec y workflow del SHA histórico, JWT de prueba y fixture A/B aislados. No sustituir integración por mocks ni ejecutar contra QA/PROD. Para propiedad/CSV/XLSX conservar el aislamiento real del workflow de M05.05.
4. Si se descarga un artefacto disponible, verificar SHA256 del ZIP contra el digest antes de inspección; si no coincide o no está accesible, registrar el hecho. No repetir ejecuciones verdes sin cambio causal.
5. Los contadores se refieren a sus jobs, no a cobertura global. Jobs/proveedores externos, contratos o alcance pendiente no quedan habilitados por este manifest.

A0–A3 proporcionales: diff documental, trazabilidad de fuentes positivas/negativas, revisión de límites y metadatos; nueva integración no aplica por ausencia de cambio runtime. A4/A5 pendientes de CI exacta y revisión crítica. Reversión: revert ordinario en dev; sin cambio de datos. No certificar promoción.
