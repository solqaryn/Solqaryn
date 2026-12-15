# C15-03.M06.03 — Registro de limitaciones, riesgos y decisiones

DEV04 Javier | 2026-12-14 HN | PLAN 2266 | R0 documental | V17 2000002266 | dev STRICT | base d5167b0f9356f893c9d4141679cda59c14cc4c6f.

## Alcance y fuentes

Criterio D/P:S: documentar limitaciones, riesgos abiertos y decisiones verificables de la auditoría de seguridad y tenancy. No equivale a declarar E terminal (cero cruces, enumeraciones o bypasses de autoridad). No cambia aplicación, proveedor, esquema, permisos ni estados de otros IDs.

- [M06.01: cobertura](c15-03-m06-01-auditoria-cobertura.md), commit 73a77ae048d4cf1e6a1c38ecc533b078329aa570, blob 9eeb93757f338fd1a407bff8b218b9817733f634.
- [M06.02: manifest](c15-03-m06-02-manifest-evidencia.md), commit 1dac5c21df8a65182352f2c533f93fc9df46faa4, blob fa39e6633f0a03fcefa6b575e78817bd751db56d.
- Ambos LISTO en PLAN; siete fuentes causales reconciliadas allí. No se duplican pruebas ni contadores ni se afirma equivalencia global del HEAD.

## Registro de decisiones y riesgos

| ID | Evidencia y límite verificable | Decisión DEV y criterio de resolución |
|---|---|---|
| R01 — jobs/consumidor | M05.01 [44478138543/135403561632](https://github.com/solqaryn/Solqaryn/actions/runs/44478138543/job/135403561632), 6/6 reglas, actor/propiedad/revocación y preflight sin grant. No acredita entrega real, reintentos, idempotencia ni consumidor autorizado. | Abierto. No habilitar proveedor o grant por evidencia aislada. Resolver en alcance causal del consumidor: autorización vigente, prueba real A/B, rechazo ajeno, duplicado/reintento sin efecto indebido; registrar SHA y evidencia de transporte. |
| R02 — archivos/proveedores | M05.05 [49348308935/151862244938](https://github.com/solqaryn/Solqaryn/actions/runs/49348308935/job/151862244938), 5/5 MySQL propiedad, CSV/XLSX, revocación y cuarentena; M05.06 [49377171437/151965624057](https://github.com/solqaryn/Solqaryn/actions/runs/49377171437/job/151965624057), 13/13 JWT/API/MySQL/Chromium. No demuestra proveedor externo real ni todos los consumidores. | Abierto fuera de operaciones demostradas. Cuarentena es denegación, no funcionalidad habilitada. Exigir contrato autorizado, fixture aislado, identificación de propietario, revocación y rechazo A/B por operación; no tocar proveedor compartido. |
| R03 — cobertura de rutas | M05.02 [44478980680/135406317188](https://github.com/solqaryn/Solqaryn/actions/runs/44478980680/job/135406317188), 6/6 DTO; M05.04 [44479329447/135407445662](https://github.com/solqaryn/Solqaryn/actions/runs/44479329447/job/135407445662), 4/4 navegador real, lecturas delimitadas; M05.06 negativas nombradas. No enumera cada mutación, ruta o dispositivo. | Mantener inventario por superficie/operación, titularidad, RBAC, respuesta y efecto persistente; comparar sólo cambios causales; una regla o GET positivo no acredita mutaciones. Si aparece cruce real, reparar y probar antes del gate afectado. |
| R04 — alcance temporal | M05.03 [44481728026/135415319147](https://github.com/solqaryn/Solqaryn/actions/runs/44481728026/job/135415319147), 3/3 MySQL 8.4 aislado/rechazos; M05.05 JWT [49296261103/151676367188](https://github.com/solqaryn/Solqaryn/actions/runs/49296261103/job/151676367188) antecedente; M05.06 SHA 7c0f1ed919570a5a37f8c9316d2ee31d37e723bf posterior correctivo. | No extrapolar a HEAD ni sumar antecedentes como nuevas pruebas. Verificar SHA/run/attempt, diff y equivalencia causal por consumidor; si cambia código material, ejecutar regresión dirigida, no repetir verdes sin causa. |
| R05 — integridad de artefactos | M06.02 registra metadata de IDs 16787244372, 16756470849, 16802996281 y digest API; no descargó ni recalculó ZIP. Ausencia de otros artefactos listados no prueba expiración. | Abierto para auditoría binaria. Si se requiere contenido, descargar desde run causal permitido y recalcular SHA256 antes de inspección; si no disponible, registrar ausencia. No certificar integridad visual/binaria por metadata. |
| R06 — retención y promoción | Las pruebas aisladas de seguridad/tenancy no fijan política de retención, destino de datos ni autorización de operación externa; ninguna concede promoción. | No inventar plazos ni aprobación. Mantener decisión pendiente de contrato vigente y prueba causal aplicable; no cambiar configuración ni borrar datos legítimos. Independencia de promoción intacta. |

Los riesgos son límites de evidencia, no aceptación formal de riesgo ni afirmación de defectos P0/P1 de producto. M06.05/.06 deben evaluar evidencia aplicable al cierre terminal y conservar bloqueos reales; no afirmar cierre integral por esta matriz. Las decisiones anteriores no cambian DAG, fórmulas, owners ni políticas.

## Verificación proporcional

A0: revisión de diff de dos Markdown y sintaxis de tabla; fuentes enlazadas, SHA/blob preservados. A1: cada límite tiene evidencia, decisión y condición de resolución; casos positivos/negativos históricos se distinguen. A2: ninguna concesión de RBAC, tenant, secretos o datos; denegación no equivale a permiso. A3: nueva integración NO_APLICA al cambio R0 documental; las pruebas reales históricas conservan su alcance. A4: Scope Lock/V5/CI pertinente exact-SHA pendiente de publicación. A5: revisión crítica DEV posterior a A4. P0/P1 nuevo documental no identificado, no certificación global. Reversión ordinaria del commit documental en dev; sin QA/main/PROD.
