# QA — Certificación de aplicación física V9 (galerías 10–12)

Fecha: 2026-11-29 Honduras. Rama qa, QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT. SHA causal 5e65b24112cea893b3f5625283ce167cea607959, run 46342084051/job 141595841806 SUCCESS, 21/21 pasos aprobados. Skill instalada y canónica QA idénticas.

- Corrección de grants confirmada: QA_V9_GRANT_PARSER_SELF_TEST=PASS, QA_V9_REAL_GRANT_FORMATS_AND_MISSING_TRIGGER=PASS, QA_V9_EXACT_SCHEMA_GRANTS=PASS y QA_V9_TRIGGER_PRIVILEGES=PASS. El caso negativo TRIGGER ausente es intencional y sólo local. IAM real inalterado.
- Mantenimiento HTTP 503 confirmado antes y después de DDL. Respaldo fresco cifrado, 139 tablas/117 migraciones, restauración exacta; artefacto 15343100313 vigente, digest SHA256 94720ed573fb6dea1eca38d29790460ec0fd0622c2f4f7a861bfc8e88b352a62. Descarga REST autenticada y comparación de ZIP: QA_V9_RECOVERY_DOWNLOAD_VERIFIED=PASS.
- SQL exacto SHA256 7b896e6d8109ab6f48db61782c22f3c32cd558d706b4ab1b06cb4f0e0452296a. QA_REGISTRO_V9_SOURCE_BEFORE=PASS; QA_V9_SOURCE_DDL_STARTED; QA_REGISTRO_V9_SOURCE_AFTER=PASS; QA_V9_LIVE_MIGRATION=PASS. MySQL 8.4.11, 142 tablas/118 migraciones, tres tablas, nueve triggers, paridad exacta con contrato local, huellas históricas y grants preservados. No repetir DDL ni ejecutar Down destructivo.
- Aplicación real V9: CERTIFICADA. Los puntos funcionales 10, 11 y 12 aún no están cerrados; API, UI y pruebas auténticas A/B pendientes.
- Reapertura: cambio dirigido Maintenance__Enabled=false aceptado por Render QA personal, servicio srv-dc3390c0916s73fi7q30, deploy dep-dc6e6tsipgvc73cm1v30 sobre 5e65b24112cea893b3f5625283ce167cea607959, build_in_progress al comprobarlo. Árbol backend/frontend idéntico al SHA causal de CI e1723b8e690667b5e71f219d77f5cc2d88fe5462. Reapertura efectiva/readiness pendientes. No modificar otros recursos.

Recuperación: conservar respaldo cifrado y reconciliar mediante procedimiento autorizado; no repetir V9, no tocar otros tenants ni entornos.
