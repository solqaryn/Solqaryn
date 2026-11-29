# QA-FN-05 — Punto 12, etapa 3: certificación del ensayo correctivo de respaldo V7

Fecha: 2026-11-28. Estado: CERTIFICADO el ensayo de restauración y migración en copia descartable. No equivale a aplicar V7 a Aiven QA ni a certificar el punto 12 completo.

## Identidad y evidencia causal

- Repositorio `solqaryn/Solqaryn`, rama `qa`, modo QA_MANUAL_OWNER, Scope Lock estricto aprobado.
- SHA ensayado: `8b75118a87fdce3e4a63782e73b3ef1c7244b64b`. HEAD previo a este cierre: `6d29f7d86dbdd8db053236103d4ea6537a54b2f3`. La comparación entre ambos demuestra un único cambio documental de CHANGELOG_AI.md. Skill instalada y canónica de QA coincidentes.
- [Run 46195824532](https://github.com/solqaryn/Solqaryn/actions/runs/46195824532), intento 1, job 141136663250, SUCCESS. Todos los pasos, incluidos restore, EF, verificación física, upload y limpieza, aprobados.
- Aiven QA MySQL 8.4.11; Oracle EF Core 10.0.12, MySql.EntityFrameworkCore 10.0.9. Migración exacta `20261128211500_QaFacturaPagoIdempotenciaV7` sobre V6 `20261128183000_QaCheckoutPedidoV6`.
- Los siete gates causales del SHA ensayado ya constan en la etapa 2 (commit 6d29f7d86dbdd8db053236103d4ea6537a54b2f3); no se modificó código funcional.

## Respaldo y restauración

| Control | Evidencia |
| --- | --- |
| Identidad exclusiva QA | QA_BACKUP_SCOPE=PASS |
| Respaldo y cifrado | QA_BACKUP_ENCRYPTED=PASS; AES-256-CBC, PBKDF2 600000 iteraciones y sal; secretos fuera del repositorio |
| Integridad de contenido durante CI | qa.sql.enc: OK; qa-rowcounts.json: OK; hash del texto descifrado contrastado con su SHA-256 por el paso restore |
| Restauración | QA_RESTORE_SNAPSHOT_COUNTS=PASS tables=138 rows_exact=YES |
| Historial restaurado | QA_BACKUP_RESTORE=PASS tables=138 history=115 rows_exact=YES oracle_marker=1 category_gallery=1 |
| Base activa | QA_ORIGINAL_DB_WRITES=0; sin aplicar DDL al origen |

## Migración ensayada y preservación

- EF no detectó cambios pendientes respecto del snapshot. Generó el SQL exacto V6 a V7 y aplicó la migración exclusivamente a MySQL efímero loopback, con credenciales de Aiven retiradas del proceso de migración.
- Se conservaron 138 tablas; historial local pasó de 115 a 116. Dos columnas nullable, índice único por FacturaId y ClaveIdempotenciaHash, y restricción de pareja válida; no se rellenaron claves históricas.
- Se contrastaron huellas de todas las tablas, excluyendo exclusivamente las dos columnas nuevas y el nuevo marcador de historial. Se comparó el resto del esquema y las definiciones de triggers. Datos comerciales e IAM del esquema de aplicación preservados.
- Se corrigió el error 1449 del ensayo anterior recreando únicamente una identidad de ejecución de trigger ausente en la instancia local, con cuenta bloqueada y autoridad limitada a esa copia. Sin alterar IAM, permisos o triggers en Aiven.
- QA_COBROS_V7_PHYSICAL_PAIR=PASS valid=accepted partial=rejected rollback=verified.
- QA_COBROS_V7_EXACT_REHEARSAL=PASS history=116 historical_data=preserved iam=preserved other_constraints=preserved unique_key=verified.
- QA_ORIGINAL_DB_WRITES=0.

## Artefacto cifrado y trazabilidad

- Nombre: `qa-cobros-v7-respaldo-verificado`. ID: 15283717993. Tamaño: 1026371 bytes. [Artefacto asociado a la ejecución](https://github.com/solqaryn/Solqaryn/actions/runs/46195824532/artifacts/15283717993).
- GitHub reporta `expired=false`, creado 2026-11-28T22:21:35Z, expira 2026-12-05T22:21:34Z. Identidad de rama y SHA coincidentes con el ensayo.
- SHA-256 del ZIP, coincidente entre log de carga y metadatos actuales de GitHub: `b320324bf505df0b75c9640772708adface79aba1dbf23e47cef6907b7ed065d`.
- SHA-256 del SQL generado para el ensayo: `1ebea29a2da4676d035aa2605c1fb28a312fed0fe2f9943aa4e0d33237f21bdc`.
- El workflow publica únicamente el dump cifrado, los dos archivos de hashes, el manifiesto de conteos y el SQL de migración exacto. La restauración y el cotejo de hashes internos ocurrieron en CI antes de publicar; en este cierre se consultaron logs y metadatos, sin descargar, descifrar ni recalcular independientemente los bytes del ZIP.
- Limpieza del material temporal verificada. No se exponen credenciales o contenido de la base.

## Siguiente etapa, fuera de este cierre

Antes de aplicar V7: autorización específica del propietario para Aiven QA, identidad y SHA fijos, comprobación de esquema V6 vivo, artefacto accesible/no expirado e integridad interna, respaldo fresco verificado acorde al estado del origen, control de escrituras concurrentes, plan de recuperación y equivalencia del SQL con el ensayo. Ante un fallo, detener escrituras/despliegue y preservar evidencia; no ejecutar Down destructivo ni restaurar automáticamente sobre una base activa. La restauración de recuperación sobre el origen requiere autorización y una estrategia que evite pérdida de datos posteriores.

No se aplicó V7 a Aiven QA, no se desplegó Render/Vercel y no se certificó la operación real de cobros. DEV, MAIN, Skills y automatizaciones permanecen fuera de la intervención.
