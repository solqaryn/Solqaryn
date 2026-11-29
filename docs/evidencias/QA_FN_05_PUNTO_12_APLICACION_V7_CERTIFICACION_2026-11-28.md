# QA-FN-05 — Punto 12, etapa 4: aplicación segura V7 en Aiven QA

Fecha local: 2026-11-28 (UTC-06:00); ejecución UTC: 2026-11-29. Estado: CERTIFICADA la aplicación física de V7 y la preservación del esquema y los datos. No equivale al cierre funcional de cobros concurrentes.

## Identidad y autoridad

- Repositorio solqaryn/Solqaryn, rama qa, QA_MANUAL_OWNER, Scope Lock estricto aprobado sobre 56951d00bc4947404b1842a565391815fdc05ae4. Skill QA instalada y canónica coincidentes. Stack ASP.NET Core 10, Angular/Material 22.2.1, Zone.js 0.16.3, EF Core 10.0.12, Oracle MySql.EntityFrameworkCore 10.0.9, Aiven MySQL 8.4.11.
- Siete gates causales SUCCESS sobre 8b75118a87fdce3e4a63782e73b3ef1c7244b64b: 46195824535, 46195824600, 46195824538, 46195824532, 46195824614, 46195824510 y 46195824525. Comparación de fuentes funcionales sin cambios desde ese SHA.
- Run [46227082070](https://github.com/solqaryn/Solqaryn/actions/runs/46227082070), job 141234461779, intento 1, SUCCESS con los 21 pasos aprobados, sin omisiones. DDL iniciado una sola vez a las 05:07:31 UTC y certificación final a las 05:10:59 UTC.
- Render QA personal: dep-dc5qvl6c6qcc73a3jmng LIVE sobre 2a70d689b2c323de32224d4df7cc9e8f60d28bbc. Se acreditó mantenimiento HTTP 503 institucional antes, durante y después del procedimiento. La plataforma Render no usa su mantenimiento nativo; se usa el middleware institucional. Vercel QA personal alias solqarynqa-nu.vercel.app READY sobre 56951d00bc4947404b1842a565391815fdc05ae4 antes de sincronizar. No se usó DEV/MAIN.

## Respaldo y ensayo fresco

- Respaldo transaccional cifrado AES-256, restore real loopback y contraste SHA-256, 138 tablas y 115 registros de historial antes de V7. QA_ORIGINAL_DB_WRITES=0 durante respaldo y ensayo.
- Artefacto recuperable [15295454933](https://github.com/solqaryn/Solqaryn/actions/runs/46227082070/artifacts/15295454933), 1026273 bytes, no expirado, vence 2026-12-13T05:02:55Z. SHA-256 ZIP 7c6d508b9ddf87b4c4a7659ab2a1ac20f3a20216486c44433a421b76985270d3, coincidente entre log de carga y metadatos. El workflow volvió a descargar el artefacto y cotejó el contenido cifrado; este cierre consulta logs y metadatos sin descargar ni descifrar nuevamente.
- SQL exacto V6 a V7 con SHA-256 1ebea29a2da4676d035aa2605c1fb28a312fed0fe2f9943aa4e0d33237f21bdc. EF sin cambios pendientes. Ensayo local repetido: par válido aceptado, parcial rechazado, rollback comprobado, índice único y preservación de datos/IAM/esquema. Identidad de trigger restaurada únicamente en instancia descartable.
- QA_COBROS_V7_RECOVERY_ARTIFACT_VERIFIED=PASS id=15295454933. Paridad del origen con respaldo fresco, identidad exacta, mantenimiento y ausencia de otras sesiones verificadas antes de aplicar.

## Aplicación física y resultados

| Control | Antes | Después |
| --- | --- | --- |
| Historial EF | 115 | 116 |
| Tablas | 138 | 138 |
| V7 | Ausente | Aplicada una vez |
| ClaveIdempotenciaHash y HuellaSolicitud | Ausentes | varchar(64) nullable |
| Índice por FacturaId/ClaveIdempotenciaHash | Ausente | Único |
| CHECK de pareja de identidad | Ausente | Activo |
| Datos históricos, IAM y otros contratos | Huellas del respaldo fresco | Coincidentes |
| Claves de cobros históricos | No aplicable | NULL, sin rellenar |

- Migración existente 20261128211500_QaFacturaPagoIdempotenciaV7, sin nuevas migraciones ni cambios de código. Se preservaron datos, grants del usuario QA, otros índices, relaciones, CHECK y triggers. Auditoría de contrato comercial completa posterior con history=116 baseline_preserved=YES.
- QA_COBROS_V7_SOURCE_BASELINE=PASS history=115 historical_data=preserved iam=preserved other_constraints=preserved.
- QA_COBROS_V7_SOURCE_AFTER=PASS history=116 historical_data=preserved iam=preserved other_constraints=preserved.
- QA_FACTURA_PAGO_SCHEMA=PASS.
- QA_COBROS_V7_LIVE_MIGRATION=PASS.
- QA_COBROS_V7_BACKEND_MAINTENANCE_REMAINS_ENABLED.

Se cierra etapa 4. Etapa 5 autorizada por el propietario: comprobar equivalencia de las versiones desplegadas y retirar mantenimiento de Render QA únicamente, verificar readiness, proxy, tienda y rechazo anónimo. No ejecutar cobros ni crear fixtures de pago en esta etapa. Si falla la reapertura, preservar respaldo y recuperar mantenimiento; no revertir V7 ni restaurar datos sobre origen automáticamente. Etapa 6 de prueba real y certificación definitiva separadas. No se modifica DEV, MAIN, Skills ni automatizaciones.
