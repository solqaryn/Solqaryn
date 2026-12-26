# Acta de certificación GEO-02 — Divisiones administrativas y localidades

**Entorno:** QA exclusivo. **Fecha:** 25 de diciembre de 2026 (Honduras). **Candidato:** `d210405dd9412e3b525c3fc8e5027187c5ffdb35`.

**Resultado: CERTIFICADO técnicamente en QA aislado.** Todos los controles dirigidos, las regresiones históricas y el cierre coordinado aprobaron. No acredita despliegue de este esquema sobre la base activa.

## Alcance y contrato

- Tres tablas globales normalizadas: NivelesDivisionAdministrativa, DivisionesAdministrativas y LocalidadesGeograficas, vinculadas al catálogo de países y fuentes GEO-01. Claves únicas, orden y jerarquía configurable, relación padre/hijo, búsqueda y paginación. El código conserva ceros significativos.
- Referencias compuestas por país, nivel y padre; el nivel anterior es obligatorio, no se admiten ciclos, saltos, padres de otro país ni cambios de identidad que invaliden dependencias. Desactivación bloqueada cuando existen referencias activas. Colación sensible a acentos para las identidades normalizadas; se rechaza duplicidad equivalente.
- Administración global con permisos por acción y confirmaciones institucionales; revisión, transacción y auditoría. La consulta empresarial está aislada, sin acciones de modificación ni exposición de datos de otra empresa. Se acreditaron dos países y dos empresas sintéticas.
- Las tres tablas son catálogos globales, no forman parte del contenido privado del respaldo empresarial. El contrato físico aislado queda en 167 tablas y mantiene las 133 consultas seleccionadas para exportación empresarial.

## Controles dirigidos y regresiones

| Control | Resultado |
|---|---|
| Backend Release | 3,080/3,080 pruebas no integrales y auditoría NuGet aprobadas en el candidato causal 3617cdb; código de negocio y migraciones conservados, salvo materialización física fresh verificada después. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51895236909/job/160445914854). |
| MySQL aislado | 4/4 recuperadas, 2/2 contratos estáticos previos conservados. Ensayo de migración GEO-02, autoridad JWT, restricciones, acentos y respaldo aislado. [Job final](https://github.com/solqaryn/Solqaryn/actions/runs/51896126764/job/160448841452). |
| Frontend | 18/18 dirigidas iniciales, 11/11 en recuperación (6 nuevos contratos HTTP y 5 del diálogo), lint y compilación 649.22 KB bajo 650 KB. |
| Chromium | 3/3 recorridos conciliados, 16 anchos por ámbito; dos empresas de solo lectura y administración global con alta, cancelar, guardar y baja bloqueada por dependencia. [Empresas](https://github.com/solqaryn/Solqaryn/actions/runs/51893715557/job/160441128854), [Global final](https://github.com/solqaryn/Solqaryn/actions/runs/51896126764/job/160448841448). |
| Integraciones históricas | 19/19 aprobadas: galerías, pedidos/checkout, historial, propiedad comercial, sucursales y fiscal según filtro nativo de integración. Modelo EF sin cambios pendientes; cuatro scripts históricos generados. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51896126764/job/160448841399). |
| Caja aislada | 22/22 backend, 6/6 frontend y 1/1 recorrido Chromium/API/MySQL real desechable; cierre exitoso. [Ejecución](https://github.com/solqaryn/Solqaryn/actions/runs/51896126535). |
| Hostinger | Auditoría de solo lectura aprobada, sin modificar esquema ni datos activos. [Ejecución](https://github.com/solqaryn/Solqaryn/actions/runs/51896126494). |
| Cierre coordinado | SUCCESS en el candidato d210405. [Ejecución causal](https://github.com/solqaryn/Solqaryn/actions/runs/51896126764). |

## Recuperaciones causales y evidencia

La primera ejecución detectó dos referencias incorrectas en un fixture C# que impidieron compilar varias suites, más una dirección incorrecta de entrada en el recorrido global. Se recuperaron esas causas sin alterar las protecciones. La siguiente ejecución encontró una URL de cambio de estado sin el ID del registro y la omisión de colación por EF EnsureCreated en cuatro columnas del esquema recién creado. La corrección coloca el ID y aplica las colaciones exactas de la migración sólo cuando el esquema está vacío y sin marcador registrado. No se relajó el verificador. Las pruebas aprobadas y no afectadas se conciliaron por SHA, sin repetir la barrida integral.

- [Ejecución inicial](https://github.com/solqaryn/Solqaryn/actions/runs/51893715557), [recuperación intermedia](https://github.com/solqaryn/Solqaryn/actions/runs/51895236909) y [cierre final](https://github.com/solqaryn/Solqaryn/actions/runs/51896126764).
- Artefactos finales: MySQL 17892231020, SHA-256 4f33e346d45d100829deececf77f046bd4ef14d6620c712913b2e3b86755f00c; Chromium 17891957073, SHA-256 f2945eb9a7ceef0ccc8683e2c3db0fbf4a72b29271101a8774023eaeb44dce6d; regresiones MySQL 17892261986, SHA-256 6b7ea2b86623262fe3194929dea1537954085e57421b39890797ae79aac8fe6e.
- Caja: evidencia Chromium/API 17892440026 y migración 17891467545. El contrato de compilación, evidencia, identidad y permisos permanece vigente.

## Estado de integración y recuperación

No se importaron catálogos reales ni se infirieron localidades de empresas. No hubo DDL sobre el esquema QA activo, ni despliegue, DNS, producción, otras ramas o datos reales. La versión operativa aprobada anteriormente permanece intacta. La migración de datos se ensayará y conciliará en GEO-10; GEO-11 exigirá la autorización, respaldo, restauración, integración y validación desplegada correspondiente.

Si se necesita revertir el candidato de código, identificar los commits GEO-02 y efectuar su reversión controlada en QA, comprobando las dependencias de GEO-01 y las migraciones antes de desplegar. No se necesita restaurar la base activa por este punto, pues no se modificó.

La matriz única se actualiza exclusivamente al cierre acreditado: **18/83 certificados, 65 pendientes.** Siguiente GEO-03: teléfonos y prefijos internacionales.
