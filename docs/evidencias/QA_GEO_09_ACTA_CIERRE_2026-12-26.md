# Acta de certificación GEO-09

**Fecha:** 26 de diciembre de 2026, Honduras. **Matriz:** orden 25, GEO-09. **Estado:** certificado técnicamente en QA aislado; no desplegado ni migrado al esquema activo. Avance de la matriz: 25/83, 58 pendientes.

## Alcance certificado

- Catálogo fiscal regional normalizado y versionado: fuente normativa, perfil por país/régimen, reglas de impuestos, requisitos documentales y numeración interna. Gestión exclusiva de plataforma; cada empresa selecciona su perfil autorizado y vincula explícitamente sus impuestos, con sucursal propia cuando la regla la exige.
- Motor comercial existente: impuestos incluidos/adicionales, exenciones, redondeo y precisión de la moneda, protección de snapshots, versiones históricas y rechazo de referencias cruzadas. El registro de la identidad fiscal no presume jurisdicción por moneda ni dirección. Se conserva el historial y se elimina la siembra implícita de impuestos en nuevas empresas.
- Serie interna de factura reservada por operación con control transaccional, secuencia de empresa, validación de venta y no duplicación, auditoría y rollback; el número interno no es CAI, UUID, DTE ni autorización de la autoridad tributaria.
- Interfaz de gestión fiscal por plataforma y empresa, mapeo de reglas y sucursal, formularios y etiquetas de factura interna. Privilegios y referencias segregados.
- No se habilitó emisión ante proveedores fiscales externos, ni se incorporaron normas o tasas reales por inferencia. Honduras y Guatemala se verificaron en escenarios sintéticos de pruebas. Requiere revisión legal específica antes de habilitar cualquier régimen de producción.

## Evidencia conciliada

| Control | Resultado |
|---|---|
| Identidad del candidato | Candidato inicial 87cefa261b3d77d38d316a8ea9aec57fb2c98863, 55 archivos; recuperación a96704a843e3cf906552b202ebda4efa7392c570, 13 archivos verificados. [Cierre coordinado final](https://github.com/solqaryn/Solqaryn/actions/runs/51928352994) SUCCESS; alcance QA PASS. |
| Backend | [Candidato inicial](https://github.com/solqaryn/Solqaryn/actions/runs/51927100445/job/160547701442): compilación 0 advertencias y 0 errores, 3,142 de 3,154 pruebas verdes. 12 fallos en compatibilidad SQLite y expectativa de tablas corregidos; [recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/51928352994/job/160551619214) 18/18, compilación 0 errores y 0 advertencias. Evidencia de pruebas verdes conservada, sin sumar casos superpuestos. |
| MySQL 8.4 aislado | [Inicial](https://github.com/solqaryn/Solqaryn/actions/runs/51927100445/job/160547701467): 8/13, incluido el caso fiscal GEO-09; 5 expectativas de conteo histórico 174→178 corregidas. [Recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/51928352994/job/160551619050): 5/5; modelo EF sin cambios pendientes y script de migración generado. 13/13 conciliadas. |
| Integridad comercial | [16/16 comercio](https://github.com/solqaryn/Solqaryn/actions/runs/51927100445/job/160547701396) y [6/6 costeo/recepción](https://github.com/solqaryn/Solqaryn/actions/runs/51927100445/job/160547701463), aprobados y reutilizados mediante equivalencia causal. |
| Frontend y seguridad | [Job original](https://github.com/solqaryn/Solqaryn/actions/runs/51927100445/job/160547701475) 1,562/1,562, auditorías sin vulnerabilidades reportadas, paquete inicial 647,86 kB y 3 recorridos Chromium en 16 resoluciones. [Recuperación de tarifas](https://github.com/solqaryn/Solqaryn/actions/runs/51928352994/job/160551619126) 3/3, fixture de identidad monetaria corregido sin modificar código productivo frontend. |
| Infraestructura Hostinger | [Auditoría independiente](https://github.com/solqaryn/Solqaryn/actions/runs/51928352723/job/160551467082) SUCCESS, esquema QA activo 153 tablas, 137 migraciones, 35 disparadores, TLS obligatorio, solo lectura. No se ejecutó DDL sobre la base activa. |
| Recuperación | Cambio correctivo selectivo; evidencia previa conservada. Migración 20261226085500_QaPerfilesFiscalesRegionales, catálogo global excluido de exportación empresarial y manifest de 178 tablas en modelo aislado. Respaldo y ensayo de datos reales QA con reversión corresponden a GEO-10. |

## Fuentes normativas consultadas y límites

- [SAR Honduras: Régimen de facturación](https://www.sar.gob.hn/facturacion/) y [Acuerdo 739-2026](https://www.sar.gob.hn/download/acuerdo-no-739-2026/) (publicado el 7 de diciembre de 2026, marco de facturación electrónica). Los calendarios, condiciones fiscales y autorizaciones de emisión deben verificarse para cada contribuyente y supuesto concreto.
- [SAT Guatemala: proceso general FEL](https://portal.sat.gob.gt/portal/descarga/6524/factura-electronica-fel/25541/fel-proceso-general-2.pdf). Referencia para distinguir correlativo interno y documento tributario electrónico; no constituye autorización de operación.
- No se certifica cumplimiento tributario universal, ni disponibilidad de proveedores externos. No se realizaron cobros, compras, cambios de DNS, producción ni datos activos.

## Siguiente paso

GEO-10, migración de datos de localización: respaldo cifrado verificado, ensayo aislado de la secuencia de nueve migraciones, conciliación de campos históricos, IAM, saldos y reversión. Los valores ambiguos permanecen sin asignar. GEO-11 queda bloqueado hasta certificar el ensayo y confirmar el mantenimiento específico de QA.
