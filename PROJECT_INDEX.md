# SOLQARYN — Índice vigente (sin historiales de ejecución)

## Autoridad operativa
- .agents/skills/solqaryn-project-governance/SKILL.md — identidad, alcance y seguridad.
- AGENTS.md, docs/PROJECT_SCOPE_LOCK.md, docs/AUTOMATION_AUTHORITY.md y docs/AUTOMATION_STATUS.md — cuatro autoridades vigentes, seis Tasks Javier exclusivamente, A0–A5 DEV, SELF_DEV/PEER_DEV, V17/R5, CI asíncrona, continuidad sin techo y readback.
- docs/QUALITY_RISK_AUDIT_V15.md — pruebas adaptativas al riesgo. docs/GITHUB_ACCOUNT_ROLES.md — identidades y permisos efectivos; independencia de promoción fuera de DEV.
- docs/AUTOMATION_V13.md — referencia histórica NO OPERATIVA; no usar para reclamar, certificar ni recuperar antiguas automatizaciones.

## Desarrollo y arquitectura
- ARCHITECTURE.md, PROJECT_CONTEXT.md, .agents/skills/solqaryn-project-governance/references/architecture.md — arquitectura vigente frontend/backend/database.
- CHANGELOG_AI.md — evidencia documental, no plan ejecutable ni certificado de aceptación.
- frontend/ Angular 22.2.1; backend/ ASP.NET Core 10 y EF Core/MySQL; backend/tests/, frontend, Playwright y workflows GitHub Actions.

## Autoridades externas
- Plan comercial: https://docs.google.com/document/d/1KdunQg6g6ge9Q6rdgWlYex8f6OvlRodb9xxgW51JDtA/edit
- Sheet operativo: https://docs.google.com/spreadsheets/d/1VWJmV7udKk0UaNGL2VQJoEGmUYK9AMAmkqOrnrlmydU/edit
- GitHub DEV: https://github.com/solqaryn/Solqaryn/tree/dev
- Main/QA/PROD no se operan por inferencia. Histórico de pausa, ocho Tasks y otros planes en Git, sin autoridad.

## C02-04.M05.02 — Contrato QA HTTP por SHA (DEV, 2026-11-16)
La API privada global añade consulta de metadatos de checks reales de GitHub Actions por SHA canónico. Autoridad JWT + grant de plataforma se verifica por petición desde MySQL; no hay credenciales de GitHub en el cliente ni datos tenant. El servicio devuelve CI_MINIMA_ACREDITADA solo si todos los checks mínimos pertinentes terminaron SUCCESS y mantiene A5 SIN_VERIFICAR. Verificar el job HTTP/JWT/MySQL exact-SHA antes de cierre, sin alterar roles, tareas o producción. Evidencia: docs/v5/c02-04-m05-02-api-dto-global-qa.md y .github/workflows/v19-c02-04-m05-02-qa-http.yml.
- `scripts/automation-dev-prepublish.mjs` — conciliación conservadora y prepublicación con toolchain local; `.github/workflows/dev-ci-event-receipts.yml` / `scripts/automation-ci-event.mjs` — recibos GitHub de finalización CI en DEV, sin despertar Tasks ni conferir LISTO. Contrato operativo en AUTOMATION_STATUS.
