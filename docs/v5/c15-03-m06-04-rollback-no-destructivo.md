# C15-03.M06.04 — Ensayo causal de rollback y desactivación sin borrado legítimo

DEV04 Javier | 2026-12-14 HN | PLAN 2267 | R0 registro de ensayo R2 real | V17 2000002267 | dev STRICT | base 0b489fb4806cbcda6aa76d60c3fa39425e52487e.

## Reproducción y observación

Fuente exacta 55ba21c2dbf6b98459707776bca42b2b6f42865a, [run 44481728026, job 135415319147](https://github.com/solqaryn/Solqaryn/actions/runs/44481728026/job/135415319147) SUCCESS: logs MySQL 8.4.13, 3/3 ejecutadas, cero fallas, marcador C1503_M0503_MYSQL84_TENANT_PERSISTENCE_PASS=TRUE. Scope Lock 44481727924, V5 44481727975 y ERP 44481727851 SUCCESS. Revisado el fixture real `backend/tests/Solqaryn.Tests/C1503M0503MySqlTenantPersistenceIntegrationTests.cs`, blob 7baa54b774dd9b7896664427a42193da70f9da30 igual al del HEAD base. El SHA histórico acredita el ensayo, no equivalencia de todo el runtime actual. Se reutiliza la ejecución causal sin relanzar verdes.

| Paso de ensayo ejecutado por el fixture | Aserción observada en código y CI aprobada |
|---|---|
| Guard de aislamiento | Hosts externos y puerto distinto a 3306 rechazados antes de abrir conexión; dos casos negativos. Base aleatoria efímera local en servicio MySQL de CI; no usar almacenes compartidos. |
| Línea base | Se materializan dos empresas, roles propios y membresías activas A/B; contextos nuevos verifican empresa y rol propios, rechazan rol cruzado. Scope global sólo para actor de plataforma preparado en el fixture. |
| Rollback | Dentro de transacción se inserta grant cruzado A→B, SaveChanges y consulta confirman que existe antes del rollback. RollbackAsync; nuevo contexto verifica ausencia del grant no autorizado. |
| Desactivación reversible sin borrado | Se obtiene la membresía legítima de A por ambas claves, Desactivar y SaveChanges; nuevo contexto recupera la misma membresía (no borrada) inactiva, rechaza rol efectivo. B permanece activa con su rol; scope global de plataforma permanece y A no escala. |
| Limpieza | Finally elimina exclusivamente la base aleatoria descartable de este fixture, no tablas ni datos de tenant compartido. |

Alcance: ensayo real Oracle EF/MySQL, no mock de persistencia. La comprobación de scope usa doble de identidad ICurrentUserService; no se anuncia como JWT/HTTP real. JWT/HTTP A/B y rechazo de tokens adulterados de M05.06 se acreditan separadamente en [49377171437/151965624057](https://github.com/solqaryn/Solqaryn/actions/runs/49377171437/job/151965624057). No inferir de estos casos rollback universal de sucursales, archivos o jobs externos. Riesgos R01–R06 de M06.03 intactos, no cierre terminal ni cambio de grants.

## Criterio y salida

D/P:S: ensayo de rollback y desactivación sin borrar registros legítimos, limitado a membresía A/B y grant revertido. A0 revisión de diff documental, fuente y guard; A1 positivo B preservado y ausencia de grant revertido; A2 negativo rol ajeno, scope y conexión no aislada; A3 prueba real histórica MySQL 8.4.13 y readback en contextos independientes. Nueva integración NO_APLICA a consolidación R0 sin cambio de código, no se sustituye el ensayo por un plan. A4 gates del nuevo SHA documental pendientes; A5 DEV posterior. Revert ordinario sólo del registro documental en dev, sin borrado de datos, sin restauración comercial ni ejecución QA/main/PROD. No se habilita recuperación de grants automáticamente.
