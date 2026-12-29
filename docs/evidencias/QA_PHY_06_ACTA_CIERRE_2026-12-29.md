# Acta técnica QA — PHY-06: ciclo patrimonial, mantenimiento y disposición

Fecha: 29 de diciembre de 2026, Honduras. Alcance exclusivo `solqaryn/Solqaryn:qa`. Matriz V81: 54/83 antes de este cierre. La certificación documental exige que la corrida de conciliación de esta revisión sea exitosa; no autoriza una promoción a producción.

## Alcance funcional

- Expediente independiente del inventario: asignación de custodio, traslado, inspección, garantía, apertura y cierre de reparación, programación de mantenimiento por fecha/kilómetros/horas, apertura y cierre de mantenimiento, disposición irreversible.
- Autoridad por empresa, permiso de lectura/historial y permisos específicos de cambio/confirmación, versión optimista, evento propietario inmutable, idempotencia, exclusión de intervención incompatible. Evidencia privada R2 de propietario, auditoría y moneda canónica propia, sin permiso adicional de configuración. Cero efectos de compra, inventario, pago o contabilidad.
- Migración aditiva a la única base QA MySQL: dos tablas, siete triggers, nueve relaciones FK y cinco CHECK de las tablas nuevas. Restauración cifrada documentada: 202 huellas originales idénticas, tres definiciones de permiso sin concesión automática; cinco privilegios de tablas nuevos exclusivamente para el usuario Render QA. Esquema activo 205 tablas / 158 migraciones / 134 triggers. Sin backfill ni cambios comerciales.

## Evidencias conciliadas

| Control | Corrida / resultado |
| --- | --- |
| Frontend (lint, build 649,59 kB, 16 dirigidas) | [52519516643](https://github.com/solqaryn/Solqaryn/actions/runs/52519516643), job 162485095732, éxito; el único cambio posterior de frontend fue espacio final, verificado por diff. |
| Backend dirigido inicial | [52519801269](https://github.com/solqaryn/Solqaryn/actions/runs/52519801269), job 162486061204: 82/83; MySQL rechazó la primera asignación. |
| Corrección física | [52521661338](https://github.com/solqaryn/Solqaryn/actions/runs/52521661338) job 162492353619, 4/4; proyección tipada y relaciones propietarias, sin eliminar controles. Regresión V8 [52521660946](https://github.com/solqaryn/Solqaryn/actions/runs/52521660946) 42/42. |
| Recuperación de autorización monetaria | [52526070677](https://github.com/solqaryn/Solqaryn/actions/runs/52526070677), job 162507354686, 2/2; servicio monetario real con dependencias de autorización estrictas; HNL/USD, acceso cruzado denegado. |
| LIVE inicial | [52524684094](https://github.com/solqaryn/Solqaryn/actions/runs/52524684094), 403 de permiso Configuración; usuarios revocados, empresas archivadas, R2 vacío, secreto retirado. No activos ni operaciones creados. |
| LIVE parcial | [52527696041](https://github.com/solqaryn/Solqaryn/actions/runs/52527696041), job 162512853822: 3 sesiones, 2 activos, 2 documentos privados con verificación de bytes, 12 negativas, 3 eventos A. Timeout del localizador de formulario; sin duplicar registros. Artefacto 18147991286, SHA256 af38133727e6affbb361dc444b78d997c040bc090c6ae5d121c948d2d411b5a8. |
| LIVE recuperación | [52529602291](https://github.com/solqaryn/Solqaryn/actions/runs/52529602291), job 162519347997: éxito, relectura del expediente existente, 7 eventos A + 1 B nuevos, 6 negativas adicionales, 20 capturas con 16 anchos 320–2560 px, programación real desde UI, baja irreversible, lector sin escritura, historia preservada y pre/postflight. Artefacto 18147038931 SHA256 10aa1f2ca3cd40878df38d86369db3b8d4b549a744313a35c70181ff1f4552d5, ZIP comprobado y capturas revisadas. |
| Conciliación BD y limpieza | A 1 activo/10 eventos, B 1 activo/1 evento, 0 stock/Kardex/compras/pagos/asientos. Tres actores revocados y dos empresas archivadas por intento, documentos retirados y metadatos históricos conservados, R2 cero objetos sintéticos, secreto QA_PHY06_EPHEMERAL ausente, leases retiradas y timers inactivos. |

Backend desplegado exacto `64456df73a67d74d5114f7a737d1d4bfb6336e59`, Render `dep-dcpqvj2vcj2c73cghvs0`; frontend desplegado exacto `956935f45c31510d664af8b7a952b2c152a55318`, Vercel `dpl_FH7Mf1topcEx2tQdkp4N9rDN4TGb`. Alias QA confirmó HTTP 200, entorno QA y ambos SHA, MySQL conectado. QA pública negó ruta administrativa (404). El backend VPS histórico no se representa como despliegue actualizado; continúa su conciliación posterior antes de salida. Auditor Hostinger automatizado obsoleto falla por secreto de auditoría ausente y baseline anterior; la migración actual fue ensayada y verificada manualmente, sin restaurar secretos antiguos. Sin compras, otros entornos, DNS, Aiven, Cloudinary, ni datos de clientes reales.

**Cierre sujeto a conciliación CI exacta:** si queda verde, matriz V82: 55/83 (66,27 %), 25 pendientes activos y 3 diferidos autorizados (AUTH-05/06/10). Siguiente PHY-07; la entrega no constituye autorización para Main/producción.

## Regresión general y conciliación de permisos institucionales

La corrida [52531686821](https://github.com/solqaryn/Solqaryn/actions/runs/52531686821) concluyó la conciliación de evidencias (job 162526492390 éxito) y compiló correctamente. Regresión general job 162526491504: 3.425 aprobadas, 2 fallidas, 3.427 ejecutadas, cero omitidas. Ambas negativas verificaban el catálogo anterior de cinco permisos patrimoniales. Se ajustan sólo las dos pruebas institucionales para exigir el conjunto exacto de ocho acciones (Ver, Crear, Editar, Confirmar, Activar, Desactivar, CambiarEstado y ConsultarHistorial) y ausencia de asignación automática tanto empresarial como de revisión de plataforma. No se cambia la política de permisos ni código de aplicación. Artefacto inicial 18147518894 SHA256 8c51f1b16411a169ae79db15a7c2a2801f14b17fa73f8c6f24ee71d73ea915e9. El gate causal final concilia las 3.425 pruebas verdes con las dos recuperadas; no reejecuta casos aprobados ni pruebas vivas. Sólo el éxito de ese gate habilita la actualización V82.
