# Acta de certificación GEO-05 — Moneda base y precisión

**Entorno:** QA exclusivo. **Fecha:** 26 de diciembre de 2026 (Honduras). **Candidato técnico:** `27e9891765763f65cbfade7ca096c03913692cc5`.

**Resultado: CERTIFICADO técnicamente en QA aislado.** El cierre coordinado aprobó las pruebas y la equivalencia exacta de la evidencia reutilizada. No se ha migrado el esquema activo ni desplegado este candidato.

## Alcance y contrato

- Catálogo monetario ISO 4217, país vinculado, especificaciones versionadas e inmutables de símbolo y decimales, fuente y autoridad de plataforma. Una regla vigente por moneda. Debe seleccionarse una unidad explícita, sin heredar datos de plataforma ni inferir el país o la moneda de otra empresa.
- Control de concurrencia: selección y escritura económica comparten el bloqueo de configuración empresarial. Una operación que capturó una unidad obsoleta se rechaza. No se permite cambiar el código o precisión base con dependencias históricas; se preservan los documentos y sus unidades. No se activa FX ni se modifica un importe por cambiar su etiqueta.
- Precios, descuentos, impuestos, crédito, órdenes de compra, facturas y tesorería consumen la unidad autorizada; banco y vistas públicas operan con su referencia. El checkout fiscal v2 conserva código, decimales y versión, con contrato v1 preservado. Los costos técnicos conservan su precisión.
- Migración 20261226061500_QaMonedaBase con claves compuestas, restricciones, disparadores y restauración ensayada en MySQL aislado. Contrato de respaldo candidato: 172 tablas y 133 consultas; el catálogo global queda excluido del respaldo individual. La base activa sigue en su esquema anterior.

## Controles y regresiones

| Control | Resultado |
|---|---|
| Backend Release | 3,118/3,118 pruebas no integrales [anteriores](https://github.com/solqaryn/Solqaryn/actions/runs/51910290744/job/160493898344); 38/38 dirigidas a crédito, selección y precisión [recuperadas](https://github.com/solqaryn/Solqaryn/actions/runs/51911313733/job/160497187171). Compilación final con 0 errores y 0 advertencias. Los 38 casos son revalidaciones dirigidas; no se suman al total como pruebas únicas. |
| Frontend | 1,556/1,556, calidad y auditoría de dependencias sin vulnerabilidades notificadas; paquete inicial 649.22 kB por debajo del límite 650 kB. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51910290744/job/160493898409). |
| Chromium | 3/3 conciliadas, catálogo global y dos empresas. Plataforma en 16 anchos; elección explícita y permisos de empresa. [Plataforma](https://github.com/solqaryn/Solqaryn/actions/runs/51910290744/job/160493898409), [A/B](https://github.com/solqaryn/Solqaryn/actions/runs/51911313733/job/160497187138). |
| MySQL aislado | 7/7 conciliadas (5 anteriores y 2 recuperadas); DOWN/UP, selección A/B, rechazo de unidad obsoleta, dependencias, protección física y respaldo. EF sin cambios pendientes y script SQL exacto generado. [Anterior](https://github.com/solqaryn/Solqaryn/actions/runs/51911313733/job/160497187183), [final](https://github.com/solqaryn/Solqaryn/actions/runs/51912100889/job/160499670720). |
| Comercio y costeo | 15/15 comerciales e idempotencia [job](https://github.com/solqaryn/Solqaryn/actions/runs/51911313733/job/160497187145), 6/6 costeo y recepción [job](https://github.com/solqaryn/Solqaryn/actions/runs/51911313733/job/160497187180), en contenedores aislados. |
| Hostinger | Auditoría de solo lectura [PASS](https://github.com/solqaryn/Solqaryn/actions/runs/51912100635): MySQL 8.4.13, esquema activo 153 tablas, 137 migraciones, 35 disparadores, enlace TLS obligatorio y activo. |
| Cierre coordinado | SUCCESS: [plan de conciliación](https://github.com/solqaryn/Solqaryn/actions/runs/51912100889/job/160499526681) y [ejecución final](https://github.com/solqaryn/Solqaryn/actions/runs/51912100889). |

## Recuperación causal e integridad

El candidato inicial se detuvo por un término retirado en un comentario; se corrigió únicamente ese comentario. La siguiente ejecución encontró dos advertencias de nulabilidad en crédito, dos expectativas del estado nativo de opción en Chromium y un verificador físico anterior que desconocía la nueva clave única monetaria. Se corrigieron las causas preservando el alcance y los controles de seguridad. Después, 5 de 7 casos MySQL aprobaron; los dos restantes usaban un marcador de migración anterior y un contexto de prueba compartido que perdía la autorización de una petición al simular otra. Se corrigieron sólo las pruebas, no la autoridad ni el manifiesto de respaldo. La última ejecución revalidó esos dos casos y EF. El plan acredita el encadenamiento por SHA, jobs, resultados y diferencia exacta de fuentes.

## Estado de integración

Matriz única: **21/83 certificados (25.3%), 62 pendientes**. Siguiente GEO-06, moneda transaccional y tipos de cambio. La certificación es del candidato aislado; GEO-11 conserva el control de respaldo, restauración y migraciones acumuladas antes de activar el esquema. No se hicieron cambios de base activa, despliegues, DNS, otras ramas ni producción. No se compraron servicios.
