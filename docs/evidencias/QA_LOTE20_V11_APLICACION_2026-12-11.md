# QA — Lote 20: aplicación física V11

**CERTIFICADA exclusivamente la aplicación física, integridad del histórico, esquema y permisos.** Fecha 2026-12-11 Honduras.

- [GitHub 48869130872](https://github.com/solqaryn/Solqaryn/actions/runs/48869130872), job 150280535876, intento 1 SUCCESS, SHA 72d60b61ab05d98c56fbbafb7df8ca151a3a1a0c.
- [Respaldo cifrado 16566207859](https://github.com/solqaryn/Solqaryn/actions/runs/48869130872/artifacts/16566207859), 1357790 bytes, vence 2026-12-25T20:33:45Z, digest SHA-256 3204524e4b1f281bcdee23b3f90801f10f196bb86ca015e6a1c2c3d884770fb6. Descarga y miembros verificados por el runner antes de DDL.
- SQL SHA-256 5d11f5650ad4698cdabeccf8b9e537d0ce65ea18b59399e00e3cad3fe482c808; candidato 4e2df05b46c8d3faa832e14b9519ed28c38cbfc5, CI 48861857145 SUCCESS, 2813/2813 y 2/2 pruebas físicas.
- 142 tablas, historial 119 a 120, migración única 20261210190000_QaAccountingOwnershipV11; histórico intacto, IAM intacto, cero filas contables históricas sin titularidad. DDL de origen una vez, 20:36:55 UTC; verificación física final PASS 20:40:33 UTC.
- Las cuatro restricciones naturales pasan a unicidad por empresa. Las relaciones empresariales de cuentas, períodos, asientos, detalles y configuraciones se conservan y verifican. Los nuevos registros no comparten titularidad entre empresas.

El cierre funcional LIVE exige la reapertura y comprobación del código exacto integrado, identidad por capa, readiness, lectura autenticada, recuperación y geometría. Conservar las brechas de escritura/dependencias no ejercitadas. No repetir V11 ni ejecutar Down. No crear V12.
