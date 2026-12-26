# Acta de certificación GEO-01 — Catálogo maestro internacional

**Entorno:** QA exclusivo. **Fecha:** 25 de diciembre de 2026 (Honduras). **Candidato:** `fd22f94a01f5ff4987f842829c4ae801d63f9b90`.

**Resultado: CERTIFICADO técnicamente en QA aislado.** Los controles dirigidos y su cierre coordinado aprobaron. No acredita despliegue de este esquema sobre la base activa.

## Alcance y contrato

- Once nuevas tablas relacionales normalizadas, con claves únicas, restricciones referenciales y relaciones múltiples para los catálogos internacionales. Se separa el dato maestro global de los datos de cada empresa.
- País e identificadores ISO de dos y tres letras ASCII mayúsculas; fuentes con proveedor, versión, documento, licencia, huella SHA-256 y registro. Los catálogos globales no se incluyen en exportaciones privadas de empresa.
- Administración global con permisos específicos por acción, control de concurrencia y auditoría transaccional. Consulta empresarial restringida al ámbito autorizado, sin alterar configuración ni datos de terceros.
- No se importaron corpus ni se infirieron nacionalidades, monedas o datos históricos. Las divisiones administrativas y localidades pertenecen al siguiente alcance GEO-02. GEO-11 es el punto de integración, respaldo, ajuste de esquema y despliegue posterior.

## Controles dirigidos

| Control | Resultado |
|---|---|
| MySQL real aislado | 8/8 aprobadas; migración desde el esquema anterior, preservación de empresas, autorización, auditoría, restauración y respaldo aislado. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51890230032/job/160429854409). |
| Backend Release | 0 errores, 0 advertencias. 3,069 pruebas históricas verdes en el candidato anterior y los 10 casos históricos SQLite restantes en recuperación. Total histórico conciliado: 3,079. |
| SQLite nuevo | 1/1 aprobada; 3,080 pruebas no integrales conciliadas en total, 0 advertencias y 0 errores de compilación. [Job selectivo](https://github.com/solqaryn/Solqaryn/actions/runs/51891688669/job/160434545383). |
| Frontend | 13/13 dirigidas; lint, calidad, compilación, auditorías y límite inicial de 649.22 KB inferior al presupuesto de 650 KB. CI frontend histórico aprobado. |
| Chromium | 3/3 recorridos acumulados, 16 resoluciones; dos empresas y administración global. [Empresas](https://github.com/solqaryn/Solqaryn/actions/runs/51890230032/job/160429854357), [Global](https://github.com/solqaryn/Solqaryn/actions/runs/51890971494/job/160432272178). |
| Hostinger | Auditoría de solo lectura aprobada; [ejecución](https://github.com/solqaryn/Solqaryn/actions/runs/51891688403). Sin DDL activo y sin escritura en base de datos. |
| Controles nativos | Persistencia de sucursales, propiedad de suscripción y checkout aprobados en los jobs automáticos de la corrección anterior. |
| Cierre coordinado | SUCCESS, 03:42 UTC; el plan constató los SHA, el alcance y los resultados previos. [Ejecución causal](https://github.com/solqaryn/Solqaryn/actions/runs/51891688669). |

## Recuperaciones causales y conservación de evidencia

Los candidatos previos y sus resultados se conciliaron mediante controles de SHA y equivalencia exacta. Se corrigieron referencias de fixture y geometría/selector accesible; el proveedor SQLite usa GLOB y length para expresar la misma restricción ISO que MySQL. Los diez casos históricos SQLite fueron recuperados; el ensayo nuevo requería registrar la función CHAR_LENGTH ya utilizada por otros fixtures, sin modificar el producto. Se exige error real de restricción relacional, no una excepción genérica. No se repitieron los resultados verdes de MySQL ni los recorridos de las dos empresas y del ámbito global.

- [CI inicial y controles frontend](https://github.com/solqaryn/Solqaryn/actions/runs/51888377687).
- [MySQL, backend, navegador](https://github.com/solqaryn/Solqaryn/actions/runs/51890230032).
- [Recuperación de diez SQLite y Chromium global](https://github.com/solqaryn/Solqaryn/actions/runs/51890971494).
- [Recuperación final del ensayo nuevo](https://github.com/solqaryn/Solqaryn/actions/runs/51891688669).

## Estado de integración y recuperación

El candidato físico aislado tiene 164 tablas y conserva las 133 consultas del contrato de respaldo empresarial. Los once catálogos globales quedan fuera de la exportación particular. No se modificó el esquema de QA activo, no se desplegaron nuevos servicios, no se tocaron datos reales, DNS, producción ni otras ramas. El despliegue anterior aprobado se conserva como referencia operativa. La migración conjunta tendrá su propia compuerta, ensayo y acta en GEO-11.

El cierre de este punto se registra una sola vez en la matriz maestra, con los controles técnicos acreditados: 17/83 puntos certificados; 66 pendientes. GEO-02 sigue en orden secuencial, sin mezclar sus pruebas con GEO-01.
