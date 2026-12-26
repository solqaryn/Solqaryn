# Acta de certificación GEO-06 — Moneda transaccional y tipos de cambio

**Entorno:** QA exclusivo. **Fecha:** 26 de diciembre de 2026 (Honduras). **Candidato técnico:** `27b932f01cce656e1ff50b96731c19a5d04b1018`.

**Resultado: CERTIFICADO técnicamente en QA aislado.** Cierre coordinado aprobado. No se ha migrado ni desplegado este candidato sobre la base activa.

## Alcance y contrato

- La moneda base y precisión por empresa se conservan según GEO-05. El nuevo catálogo global registra pares dirigidos, fuente, vigencia UTC y tasa versionada e inmutable. Se exige una sola versión publicada por dirección; los borradores futuros no convierten hasta su vigencia; la inversa debe registrarse explícitamente. El reintento de identidad exacta recupera el registro, y la revisión concurrente protege publicación y retiro.
- El cálculo usa tasa DECIMAL(20,10), importes DECIMAL(18,2), precisión de las unidades, redondeo explícito y límites. La API transmite cadenas decimales exactas, no números de coma flotante. Una consulta empresarial sólo parte de su propia moneda normalizada vigente y verifica de nuevo fuente, versión y vigencia antes de responder. Los resultados contienen ambos importes, código, fuente y fecha; no se convierte por reetiquetar un importe.
- La plataforma administra tasas y la empresa consulta una cotización informativa. **No se habilitan liquidaciones multimoneda, cobros, transferencias ni asientos FX.** La facturación y finanzas conservan su requisito de igualdad de moneda. Los snapshots de cotización no son una autorización financiera ni reemplazan documentos comerciales; una tasa posterior no reexpresa el histórico.
- Migración 20261226070500_QaTiposCambio: dos tablas globales, claves, FK y disparadores, control de revisión y baja lógica; DOWN se bloquea si existen registros históricos. El manifiesto de respaldo candidato contiene 174 tablas y 133 consultas y excluye ambos catálogos globales. No se inventaron tasas reales ni se modificaron datos de empresas.

## Controles y regresiones

| Control | Resultado |
|---|---|
| Backend Release | 3,136/3,136, cero errores y cero advertencias. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646/job/160506947513). |
| Frontend | 1,559/1,559, calidad, auditoría de dependencias sin vulnerabilidades notificadas y paquete inicial 649.22 kB. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51913948133/job/160505529653). |
| Chromium | 3/3 conciliadas: plataforma en 16 anchos, registro exacto, cancelación, publicación y retiro; empresas A/B con cotización propia, sin llamadas fuera de ámbito ni escrituras financieras. [Plataforma](https://github.com/solqaryn/Solqaryn/actions/runs/51913948133/job/160505529653), [A/B](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646/job/160506947430). |
| MySQL aislado | 8/8, DOWN/UP, modelo EF sin cambios pendientes y script SQL exacto. Monedas diferenciadas, tasas vigentes, futuras, inversas y versión histórica, reintento idempotente, rechazo físico y permisos. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646/job/160506947424). |
| Comercio y costeo | 15/15 comercio e idempotencia [job](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646/job/160506947429), 6/6 costeo y recepción [job](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646/job/160506947476), todos aislados. |
| Hostinger | [Auditoría de solo lectura](https://github.com/solqaryn/Solqaryn/actions/runs/51914402317/job/160506819586) PASS: MySQL 8.4.13, 153 tablas, 137 migraciones y 35 disparadores vigentes; TLS obligatorio y activo, esquema QA sin alteraciones. |
| Cierre coordinado | SUCCESS: [plan](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646/job/160506823757) y [ejecución final](https://github.com/solqaryn/Solqaryn/actions/runs/51914402646). |

## Recuperación y estado de integración

La ejecución inicial se detuvo en una colisión de nombres de una consulta C# antes de iniciar pruebas nativas. Dos recorridos de empresa en Chromium obtuvieron la cotización correcta, pero el simulador clasificaba las consultas telefónicas permitidas del formulario como accesos globales. Se corrigieron el nombre local y el fixture, preservando todas las negativas de seguridad. El plan final conservó exactamente las evidencias verdes de calidad y navegador global; repitió únicamente los casos afectados y las pruebas nativas que aún no habían alcanzado sus operaciones.

Matriz única: **22/83 certificados (26.5%), 61 pendientes**. Siguiente GEO-07, direcciones y logística normalizadas. Los cambios de esquema acumulados se aplicarán únicamente en GEO-11 tras respaldo, restauración y verificación. No se modificaron la base activa, DNS, producción, otras ramas ni se compraron servicios.
