# C02-01.M06.02 — Manifest de reproducción de evidencia M05

DEV04 Javier, 2026-12-14 HN. PLAN fila 321 D/P:S, STANDARD V5 FINAL, dev STRICT. V17 2000000321. Base a40edc45e1bd6893a80d1c9c8ee4a82bcd17cb91; Scope Lock 49439707573 SUCCESS. R0 documental, ningún cambio de runtime, permisos, datos, infraestructura o dependencias. Este manifest complementa la auditoría de cobertura M06.01: no la sustituye ni certifica el cierre terminal.

## Versiones, diffs y reproducción

Consultar cada commit exacto (pestaña Files changed) y sus logs del run original; no asumir equivalencia con HEAD. Si se necesita reproducir tras un cambio causal, usar checkout de ese SHA en entorno de pruebas aislado y la receta del workflow de esa ejecución; no ejecutar contra datos comerciales. Los enlaces fijan el árbol y la ejecución, no la rama mutable.

| ID | SHA40 | Diff causal (además de CHANGELOG cuando existe) | Run / job | Resultado constatado |
|---|---|---|---|---|
| M05.01 | 3159d10b9b0f5cf6c80836c359ce390d5cd3cdd0 | .github/workflows/v22-c02-01-m05-01-tenant-rule.yml; backend/tests/Solqaryn.Tests/C0201M0501UniqueTenantMembershipRuleTests.cs; docs/v5/c02-01-m05-01-tenant-unit-rule-v22.md | [44738648895/136296352507](https://github.com/solqaryn/Solqaryn/actions/runs/44738648895/job/136296352507) | TRX 1/1 unitario InMemory |
| M05.02 | cfacdb608cfff8fbd74c8e5dd156a354ad3e57a2 | backend/tests/Solqaryn.Tests/C0201M0502TenantContextHttpApiContractTests.cs; docs/v5/c02-01-m05-02-http-api-dto-contract.md | [44739434294/136299025077](https://github.com/solqaryn/Solqaryn/actions/runs/44739434294/job/136299025077) | Release 6071/6071 total suite, HTTP TestServer JWT y doble de membresía |
| M05.03 | 5942912f939a88858889b8ea6ecec57637085ff1 | .github/workflows/v22-c02-01-m05-03-mysql.yml; backend/tests/Solqaryn.Tests/C0201M0503MySqlTenantScopeIntegrationTests.cs; docs/v5/c02-01-m05-03-real-mysql-tenant.md | [44739754564/136300123553](https://github.com/solqaryn/Solqaryn/actions/runs/44739754564/job/136300123553) | TRX 1/1 SQL MySQL 8.4.13 real; actor simulado |
| M05.04 | 20e65afb90dd8b6fd732d3bb801596e8e078f00f | frontend/e2e/c03-01-m03-03-real-branch-consumer.mjs | [47824913151/146648601118](https://github.com/solqaryn/Solqaryn/actions/runs/47824913151/job/146648601118) | P4 JWT/HTTP/RBAC/MySQL A/B y browser; 4 permitidas, 6 denegadas, 0 fugas de auditoría |
| M05.05 | bc40bda3f3092b408aac12d6d0e8fe440f42a495 | .github/workflows/v22-c02-01-m05-05-adversarial-mysql.yml; backend/tests/Solqaryn.Tests/C0201M0505SignedJwtMysqlNegativeTests.cs; docs/v5/c02-01-m05-05-negative-jwt-mysql-v22.md | [44742140782/136308186373](https://github.com/solqaryn/Solqaryn/actions/runs/44742140782/job/136308186373) | TRX 1/1 JWT/HTTP/MySQL real; preferencia ajena sintética |
| M05.06 | 77cfb4e0f79deddfe227f932467a236308961671 | frontend/e2e/c01-03-m04-01-dynamic-config.spec.ts | [48230420477/148052561813](https://github.com/solqaryn/Solqaryn/actions/runs/48230420477/job/148052561813) | Chromium suite 20/20, formularios 10/10; revocación SQL física y restauración finally |

## Artefactos indexados

Metadatos GitHub leídos 2026-12-15 UTC. No se descargaron los ZIP ni se recalculó localmente su digest; SHA-256 es el valor publicado por Actions. Los cuatro runs unitario/API/SQL/adversarial M05.01/.02/.03/.05 devolvieron lista vacía de artefactos; no inventar un ZIP, conservar sus logs y fuente.

| Run | Artifact ID / nombre | Bytes | SHA-256 publicado |
|---|---|---:|---|
| 47824913151 | [16062647505 p4-http-real-jwt-ab](https://github.com/solqaryn/Solqaryn/actions/runs/47824913151/artifacts/16062647505) | 1335583 | 58c378e6d517736c86ff04a5371b4ee3d2d241859997a36bf2deb0e77a7a2d0a |
| 47824913151 | [16061937777 c0301-real-branch-browser](https://github.com/solqaryn/Solqaryn/actions/runs/47824913151/artifacts/16061937777) | 313909 | 17c391d272165fa70f182c45027d82cfade0c4cfb9ab20518e8e9ccdccab52c0 |
| 47824913151 | [16061229061 c1504-private-native-zoom](https://github.com/solqaryn/Solqaryn/actions/runs/47824913151/artifacts/16061229061) (adyacente, no prueba adicional M05) | 2031561 | bc5b7e3a7ce9db83846e6516d61b30743515d185dbc5e48d7711ef171ae6952c |
| 48230420477 | [16248519741 c01-03-m04-01-dynamic-config-v22](https://github.com/solqaryn/Solqaryn/actions/runs/48230420477/artifacts/16248519741) | 5657263 | 0603dc55743c6677670f1c00713d8839218b6f1ae71d93a460c229120498090e |

Todos los anteriores no expirados al consultar y con SHA de ejecución coincidente. Para verificación futura: comprobar primero repo, SHA40, run, job y conclusión SUCCESS; descargar artefacto autorizado sólo si sigue disponible, contrastar digest cuando se disponga de bytes, revisar logs/fixtures y preservar la distinción entre evidencia histórica y nueva. No repetir verdes sin cambio causal. P4/V24 se ejecutan con API .NET real, JWT firmado, MySQL aislado y Chromium; los workflows históricos fijan sus comandos, entorno y guardas; nunca ejecutar una revocación fuera del fixture.

A0–A3: revisión documental de fuentes, pruebas positivas/negativas y límites; nuevo runtime/SQL/UI/skills externas NO_APLICA por diff sólo documental, no exime revisión causal terminal. A4 Scope Lock/V5 exactos y CI aplicable; A5 DEV crítica con evidencia. Rollback ordinario del commit documental; no datos, QA/main/PROD ni autorización de promoción.
