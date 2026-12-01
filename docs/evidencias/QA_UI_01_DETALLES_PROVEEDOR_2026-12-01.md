# QA-UI-01 — Certificación de estados de lectura de tres detalles documentales de proveedor

**Estado: CERTIFICADO el alcance E2E ejercitado; cierre integral pendiente.** Fecha 2026-12-01; SOLQARYN, solqaryn/Solqaryn, qa, QA_MANUAL_OWNER, Scope Lock STRICT. Skill instalada cotejada con la canónica de QA. Stack Angular 22.2.1, .NET 10 y Oracle EF Core 10.0.12/MySQL 10.0.9.

[Barrido 46694244199](https://github.com/solqaryn/Solqaryn/actions/runs/46694244199), SHA `34d74017847691b533989911f109cfd319aa0755`, SUCCESS: 85/85 por grupo, 340/340 total; jobs 142809698642 (320–390), 142809699344 (412–480), 142809699391 (768–1440) y 142809699145 (1920–2560). Los tres detalles aprobaron 12/12 escenarios dirigidos: carga demorada, HTTP 503, envoltorio rechazado, respuesta incompleta, recuperación con API autenticada, 404 real, identificador inválido sin consulta, cero mutaciones durante la lectura y geometría. [CI 46694244057](https://github.com/solqaryn/Solqaryn/actions/runs/46694244057) SUCCESS: Scope Lock (142809699122), backend 2688/2688 sin omitidas (142809699620), frontend compilación y 105/105 regresiones visuales (142809699980); [certificación viva 46694244242](https://github.com/solqaryn/Solqaryn/actions/runs/46694244242) SUCCESS de disponibilidad/aislamiento/smoke (142809699696), no demuestra nuevo SHA desplegado.

| Ruta | Escenarios dirigidos |
| --- | ---: |
| /facturas-proveedor/1 | 4/4 |
| /devoluciones-proveedor/1 | 4/4 |
| /notas-credito-proveedor/1 | 4/4 |

Se preservan los resultados de operaciones API de ae2437e5. La nueva prueba de navegador consulta registros reales del MySQL descartable, inyecta únicamente fallos de lectura controlados y recupera la respuesta autenticada real. No se simuló la recuperación exitosa ni se ejercieron escrituras en el escenario. La regresión global contiene los escenarios anteriores de cierre comercial. No extrapolar a la operación desplegada ni a las transiciones de botones/dialogos no ejercitadas.

**Límites:** La regresión E2E no ejercita cambios de parámetro dentro de una misma instancia, acciones de escritura desde estos detalles ni todos los roles. La suite unitaria detalle-proveedor-consulta.spec.ts está en código, pero no consta en los includes del workflow ni en sus logs; pendiente su ejecución explícita. No se declara certificación integral de la ruta. La publicación de este certificado no modifica código, datos, permisos, workflows o infraestructura. Las evidencias causales corresponden al SHA indicado. La matriz conserva las restantes 96 rutas por reconciliar y cobertura residual en las 150. No se ha autorizado ni aplicado V10 servida.
