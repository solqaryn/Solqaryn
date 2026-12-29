# SOLQARYN QA — Acta PHY-10: historial privado de Caja y Activos Fijos

Estado: **evidencia completa candidata a cierre institucional**, sujeto al gate exacto y revisión documental. Matriz previa V85 58/83; al aprobar el gate y actualizar matriz, 59/83 (71,08%). No autoriza producción.

## Implementación y seguridad

- Autoridad GET tenant/no-store existente, catálogo conserva ocho historiales anteriores. Caja presenta sesiones/turnos y movimientos, conservando el snapshot de apertura incluso si cambia ubicación actual; no se imputa moneda, usuario, referencia libre ni datos sensibles.
- Activos: seis fuentes separadas (eventos, mantenimiento, compra, eventos contables, asientos, evidencia); permisos maestro y fuente específicos; SQL parametrizado, claves íntegras y asientos deduplicados; no se mezclan importes ni se inventan enlaces. Evidencia privada descargada por la ruta autorizada existente; retiro no borra eventos. [ADR](../adr/QA_PHY10_HISTORIAL_CAJA_ACTIVOS.md).
- Sin DDL ni migración nueva; modelo EF sin cambios. QA Render/Vercel con backend/frontend exactos cd1d33a42f837ac87b6b99d496f880c636ef91d5, conexión MySQL y frontera web pública 404. Producción, DEV, DNS y otros entornos no intervenidos.

## Evidencia técnica y funcional verificable

| Control | Resultado |
|---|---|
| Backend, frontend, EF y física | [52576573257](https://github.com/solqaryn/Solqaryn/actions/runs/52576573257): backend 3456/3456, frontend lint/build/unit, EF sin cambios, MySQL físico 3/3. Compra y contabilidad positivas sólo en MySQL aislado. |
| Regresión historiales | [52575690112](https://github.com/solqaryn/Solqaryn/actions/runs/52575690112): 33/33 MySQL. |
| QA auténtica | [52578672733](https://github.com/solqaryn/Solqaryn/actions/runs/52578672733): 3 sesiones, 8 denegaciones, A/B, paginación, snapshot, 6 fuentes, PDF privado hash exacto, 16 capturas Activos A; fallo residual del selector Angular de Caja, sin fallo funcional. |
| Recuperación de Caja | [52580713747](https://github.com/solqaryn/Solqaryn/actions/runs/52580713747): selector corregido por etiqueta exacta de opción ngValue, 18 geometrías, lectura posterior de documento retirado y health exacto. Capturas de Caja aún mostraron carga, por lo que se exigió evidencia visual con resultados. |
| Visualización cargada | [52582340290](https://github.com/solqaryn/Solqaryn/actions/runs/52582340290): 18 capturas finales con resultados cargados, 16 Caja A, 1 Caja B, 1 Activo B vacío explícito; 34 evidencias finales incluyendo 16 Activo A ya aprobadas. No se repitió ninguna escritura de negocio. |
| Auditoría y cierre | MySQL 207 tablas, 160 migraciones, 179 triggers; A dos eventos y B ninguno; snapshots Caja sin cambios; 0 stock, Kardex, compras, pagos, asientos. Dos empresas archivadas, tres cuentas revocadas, 0 permisos residuales, 0 objetos R2, dos secretos temporales y temporizadores retirados. |

## Trazabilidad de artefactos

Huellas SHA256 oficiales y archivos originales conciliados: [auditoría](QA_PHY_10_AUDITORIA_FINAL_2026-12-29.json). Verificadas 34 capturas finales sin PII, no desbordamiento horizontal, fuente autorizada visible; las capturas intermedias de carga se conservan como evidencia secundaria, no se cuentan como resultado final.

QA exclusivo, datos sintéticos, ninguna compra/pago real, ningún otro entorno.
