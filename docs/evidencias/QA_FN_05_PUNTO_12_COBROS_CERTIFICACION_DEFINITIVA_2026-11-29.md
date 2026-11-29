# QA-FN-05 — Punto 12: certificación definitiva de cobros concurrentes e idempotencia V7

Fecha: 2026-11-29. Estado: CERTIFICADO Y CERRADO el punto 12, etapas 1 a 7. Alcance exclusivo de esta certificación: cobros internos ERP concurrentes, idempotencia, recuperación de navegador y consistencia financiera en QA. No constituye certificación de todo QA-FN-05 ni autorización para producción.

## Identidad y cadena causal

- Repositorio `solqaryn/Solqaryn`, rama `qa`, modo QA_MANUAL_OWNER, Scope Lock estricto aprobado. Cuenta personal autorizada para GitHub, Render y Vercel. Stack verificado: Angular 22.2.1, Zone.js 0.16.3, .NET 10, EF Core 10.0.12, Oracle MySql.EntityFrameworkCore 10.0.9.
- SHA funcional de regresión `8b75118a87fdce3e4a63782e73b3ef1c7244b64b`, siete gates SUCCESS (46195824535, 46195824600, 46195824538, 46195824532, 46195824614, 46195824510 y 46195824525), acreditados en los certificados previos.
- Etapa 3: [ensayo correctivo del respaldo V7](./QA_FN_05_PUNTO_12_ENSAYO_RESPALDO_V7_CERTIFICACION_2026-11-28.md).
- Etapa 4: [aplicación segura V7](./QA_FN_05_PUNTO_12_APLICACION_V7_CERTIFICACION_2026-11-28.md). Historial 115 a 116, 138 tablas preservadas, datos/IAM y demás esquema preservados; respaldo cifrado 15295454933.
- Etapa 5: [sincronización y reapertura](./QA_FN_05_PUNTO_12_SINCRONIZACION_CERTIFICACION_2026-11-28.md), run 46228274509 SUCCESS. Etapa 6 volvió a verificar esa evidencia causal y la disponibilidad real de ambos endpoints.
- Primer intento 46230280763: falló exclusivamente en preinstall por versiones Node/npm no exactas, prueba funcional omitida y sin escrituras de fixtures. Corrección en `9eff53ca175edba5c4b581d54d97b72e95928677`: Node 24.21.0, npm 11.19.0, instalación reproducible y preflight Chromium, sin alterar las pruebas ni los controles de seguridad; un solo intento anclado al padre exacto.
- [Run definitivo 46256563257](https://github.com/solqaryn/Solqaryn/actions/runs/46256563257), job 141326398738, intento 1, SHA `9eff53ca175edba5c4b581d54d97b72e95928677`, rama qa, completed/SUCCESS, 10/10 pasos SUCCESS y sin omisiones. Se inspeccionaron los logs de ejecución, no solo el estado agregado. Scope Lock y QA12_SYNC_CAUSAL_EVIDENCE=PASS; SOLQARYN_TOOLCHAIN=PASS, TOOLCHAIN_MODE=EXACT_LOCAL_CI, NODE=24.21.0, NPM=11.19.0 y QA12_BROWSER_PREFLIGHT=PASS.
- Render personal: [dep-dc5r9hd6e07s73br1e20](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc5r9hd6e07s73br1e20) LIVE sobre `85752167993bdaca54b9c0d40dbcd56ca0eeab5a`. Vercel personal: proyecto solqaryn_qa, alias solqarynqa-nu.vercel.app, deployment dpl_HqdnwxFnCdw885s9wAv6TgxvXL5H READY sobre `9eff53ca175edba5c4b581d54d97b72e95928677`. Metadatos consultados directamente en las cuentas personales. Ambas versiones tienen equivalencia de fuentes de aplicación con el SHA de regresión; la diferencia de SHA corresponde a pruebas, workflow y documentación, no a código desplegable. La comparación Git y el gate de equivalencia aprobaron.
- QA12_RENDER_READY=PASS, QA12_PROXY_READY=PASS, rechazos anónimos en ambas superficies y QA12_PHYSICAL_SCHEMA=PASS.

## Etapa 6 — Evidencia funcional en el entorno desplegado

Dos empresas sintéticas nuevas (A=90, B=91), tres usuarios de prueba aislados y facturas nuevas (A=6, B=7) de L 300. No se ejecutaron cargos externos. Las siguientes evidencias corresponden a resultados del job, no a simulaciones de UI.

| Control | Resultado observado |
| --- | --- |
| Peticiones simultáneas con la misma clave | QA12_SAME_PARTIAL_OVERLAP=PASS status=200,200; una fila y una auditoría, L 100 abonados |
| Replay secuencial | QA12_SEQUENTIAL_REPLAY=PASS |
| Conflictos por monto, referencia y observaciones | QA12_CONFLICT_MONTO, QA12_CONFLICT_REFERENCIA y QA12_CONFLICT_OBSERVACIONES = PASS |
| Recuperación por clave existente y desconocida | QA12_RECOVERY_EXISTING y QA12_RECOVERY_UNKNOWN = PASS |
| Claves ausentes o inválidas | QA12_MISSING_KEY_DENIED y QA12_INVALID_KEY_DENIED = PASS |
| Acceso cruzado, suplantación de empresa y operador sin permiso | QA12_FOREIGN_PAYMENT_DENIED, QA12_FOREIGN_RECOVERY_DENIED, QA12_TENANT_SPOOF_DENIED y QA12_OPERATOR_DENIED = PASS |
| Respuesta perdida en navegador real, reload y recuperación | QA12_BROWSER_RECOVERY=PASS; readback L 150, dos filas, dos auditorías |
| Abonos legítimos del mismo importe con claves distintas | QA12_DISTINCT_EQUAL_AMOUNT=PASS; L 200, tres filas |
| Carrera de saldo desactualizado | QA12_DIFFERENT_STALE_OVERLAP=PASS status=409,200; L 280, saldo L 20 |
| Cierre concurrente con la misma clave | QA12_SAME_FINAL_OVERLAP=PASS status=200,200; L 300, saldo cero |
| Replay con factura pagada y sobrepago | QA12_REPLAY_FULLY_PAID y QA12_NEW_OVERPAYMENT_DENIED = PASS |
| Anulación y replay sin reactivar | QA12_ANNUL y QA12_ANNULLED_REPLAY = PASS |
| Misma clave en otra empresa | QA12_SAME_UUID_OTHER_TENANT=PASS |
| Persistencia física y auditoría | QA12_AIVEN_PAYMENTS=PASS |
| Revocación de IAM de fixtures y auditoría preservada | QA12_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS |

### Readback final independiente de Aiven QA

| Factura sintética | Total (L) | Abonado activo (L) | Saldo (L) | Filas de pago | Activas | Auditorías de pago |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Empresa A, factura 6 | 300 | 200 | 100 | 5 | 4 | 5 |
| Empresa B, factura 7 | 300 | 100 | 200 | 1 | 1 | 1 |

El estado A conserva un cobro anulado, sin reactivación ni duplicación. La prueba cruzada mantuvo intacta B hasta su cobro autorizado; el readback físico final confirmó el aislamiento. Se retiraron los accesos de los fixtures y se conservaron las evidencias de auditoría. No se eliminaron registros comerciales históricos para fabricar resultados.

Marcador definitivo emitido 2026-11-29T11:21:45.7768441Z: `QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS`.

## Etapa 7 — Cierre

Las etapas 1 (correcciones de gates), 2 (regresión), 3 (ensayo de respaldo), 4 (aplicación segura V7), 5 (sincronización), 6 (prueba real) y 7 (certificación documental) quedan cerradas para el punto 12. Evidencia funcional y física revisada; no se observan fallos en los controles ejecutados. La advertencia de deprecación de Node.js 20 para actions/checkout@v4 y actions/setup-node@v4 no fue un fallo del gate y no se modifica fuera del alcance solicitado.

Este cierre agrega únicamente este documento y CHANGELOG_AI.md. No requiere repetir cobros, reaplicar DDL, cambiar código de aplicación, alterar configuraciones de despliegue ni modificar DEV, MAIN, Skills o automatizaciones. Cualquier despliegue automático posterior por un cambio documental debe conservar equivalencia funcional; no se exige un nuevo despliegue manual para certificar el mismo código.
