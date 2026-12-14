PROJECT_SCOPE_LOCK=STRICT

# SOLQARYN — Contexto vigente del proyecto

## Identidad, arquitectura y fuentes
- Repositorio: solqaryn/Solqaryn. Rama DEV, rama QA=qa, rama producción existente=main. No crear ramas adicionales ni modificar QA/PROD por inferencia.
- Frontend: Angular 22.2.1 standalone, Material/CDK 22.2.1, Zone.js 0.16.3. Backend: ASP.NET Core 10, capas Domain→Application→Infrastructure, API como borde. Datos: MySQL, EF Core 10.0.12, proveedor MySql.EntityFrameworkCore 10.0.9, migraciones auditables.
- Seguridad: JWT, BCrypt, RBAC relacional, empresa/tenant A/B aislados, auditoría, CORS explícito, rate limiting, cabeceras; secretos fuera de Git. Integraciones: Cloudinary, QuestPDF, SMTP. E2E: Playwright/Chromium.
- Contrato de código: ARCHITECTURE.md y .agents/skills/solqaryn-project-governance/references/architecture.md; el código actual de dev prevalece sobre narraciones históricas.
- Plan único: STANDARD DE IMPLEMENTACIÓN DE AUTOMATIZACIONES, Drive ID 1KdunQg6g6ge9Q6rdgWlYex8f6OvlRodb9xxgW51JDtA. Tablero: STANDARD DE AUTOMATIZACIONES EN SOLQARYN, Sheet ID 1VWJmV7udKk0UaNGL2VQJoEGmUYK9AMAmkqOrnrlmydU.

## Operación DEV vigente
- Seis Tasks Javier exclusivamente, horarios e identidades conservados. Fuente: STANDARD, AGENTS.md, docs/PROJECT_SCOPE_LOCK.md, docs/AUTOMATION_AUTHORITY.md y docs/AUTOMATION_STATUS.md; estado nativo por readback. No hay permiso operativo para cuentas retiradas ni motores antiguos.
- PENDIENTE → EN_PROGRESO → VALIDANDO → LISTO con selección dinámica, V17/R5 exclusivo, A0–A5 causal, CI obligatoria SUCCESS y readback. A5 DEV SELF_DEV o PEER_DEV con evidencia; independencia de promoción QA/main/PROD intacta. Una escritura y EN_PROGRESO propia simultánea, no cupo de cierres; durante CI externa tomar otra elegible independiente. Sin PR obligatorio en DEV, nuevas ramas ni force-push.
- HEAD vivo y SHA causal, no SHA congelado; no confundir herramientas 404 o self_owned=false con permisos efectivos. Saltar sólo impedimento real, preservar todas las certificaciones, fórmulas y BITACORA. No telemetría ni actividad continua inferida.
- Reglas históricas de pausa, ocho Tasks y metas 1/3/5 no constituyen autoridad vigente; se conservan en historia Git, no en instrucciones activas.

## C02-04.M05.02 — Contrato QA HTTP por SHA (DEV, 2026-11-16)
La API privada global añade consulta de metadatos de checks reales de GitHub Actions por SHA canónico. Autoridad JWT + grant de plataforma se verifica por petición desde MySQL; no hay credenciales de GitHub en el cliente ni datos tenant. El servicio devuelve CI_MINIMA_ACREDITADA solo si todos los checks mínimos pertinentes terminaron SUCCESS y mantiene A5 SIN_VERIFICAR. Verificar el job HTTP/JWT/MySQL exact-SHA antes de cierre, sin alterar roles, tareas o producción. Evidencia: docs/v5/c02-04-m05-02-api-dto-global-qa.md y .github/workflows/v19-c02-04-m05-02-qa-http.yml.
- Recibos consultivos por eventos GitHub CI y prepublicación/conciliación DEV con los scripts canónicos del índice. No cambian permisos, estados, arquitectura de producto ni horarios; revalidar evidencia causal y V17/R5.
