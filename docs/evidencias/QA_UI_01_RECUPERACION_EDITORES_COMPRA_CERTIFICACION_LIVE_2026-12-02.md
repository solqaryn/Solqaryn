# QA-UI-01 — Certificado LIVE de recuperación de editores de compra

Fecha: 2026-12-02 (Honduras). Entorno: exclusivamente SOLQARYN QA; modalidad QA_MANUAL_OWNER.

**CERTIFICADO el alcance de recuperación LIVE acreditado**, no la certificación integral de las rutas ni de QA-UI-01.

- SHA causal LIVE: `4f7c760780edbceaa5640e37a5aa9f0f1b0b193f`; ejecución [46960065484](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484), intento 1, SUCCESS.
- [Plan 143745247011](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484/job/143745247011): Scope Lock, identidad y causalidad PASS; conserva 25/25 unitarias y 4/4 E2E con persistencia MySQL descartable de [46947797112](https://github.com/solqaryn/Solqaryn/actions/runs/46947797112) en c1002bc44e760a9796aca98783a3a18f7f79e1e4. El verificador acreditó la cadena, el JUnit y la equivalencia de frontend/backend y guardas; el delta por API contiene únicamente arneses, workflow y documentación.
- [LIVE 143745554452](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484/job/143745554452): 42/42 marcadores de navegador PASS, incluyendo 32 verificaciones de error y geometría (16 por editor), recuperación con catálogos auténticos, detalle inexistente, parámetros inválidos, autenticación A/B, lector y ausencia de escrituras comerciales. Lecturas propias antes/después, rechazo ajeno/anónimo y revocación independiente PASS. Backend servido c1002bc44e760a9796aca98783a3a18f7f79e1e4; frontend servido 4f7c760780edbceaa5640e37a5aa9f0f1b0b193f; identidad por capa y readiness aprobados antes/después. Los registros acreditan QA_EDITOR_RECOVERY_LIVE=PASS y dos QA_UI01_REVOKE=PASS.
- [Cierre 143748435327](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484/job/143748435327): QA_EDITOR_LIVE_CLOSURE=PASS.

Se acreditan Solicitudes y Órdenes de compra en el alcance de recuperación de editores, no escrituras de negocio LIVE, tablas pobladas, ciclo de decisiones ni todos los escenarios de permisos y dependencias. Las 25 unitarias y cuatro E2E anteriores acreditan creación/edición local; no se repiten sin impacto causal. Contador integral: 0/54 y 0/150. No iniciar QA-UI-02.

Los registros de CI se consultaron directamente. No se modifican evidencias previas ni se extrapola la equivalencia a cambios futuros. El siguiente changeset modifica exclusivamente el shell de Órdenes, sus pruebas dirigidas, el arnés local y documentación. Se conserva el certificado causal anterior; la aplicación modificada requiere acreditar sus nuevas regresiones y equivalencia LIVE.
