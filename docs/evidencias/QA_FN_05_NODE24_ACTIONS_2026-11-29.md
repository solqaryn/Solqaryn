# QA-FN-05 — Mantenimiento de runtime Node.js 24 de GitHub Actions

Estado: CERTIFICADO Y CERRADO.

Alcance manual autorizado: exclusivamente rama qa de solqaryn/Solqaryn. Advertencia de la ejecución 46261570384, job 141342224036: actions/checkout@v4 y actions/setup-node@v4 declaran Node.js 20 y el runner los fuerza a Node.js 24. GitHub retiró Node 20 de los runners el 23-09-2026: https://github.blog/changelog/2026-09-23-node-20-is-no-longer-available-in-github-actions/ . Runner de la prueba certificada: 2.338.2. La advertencia no invalida el certificado funcional anterior.

## Cambio y procedencia

Se actualizan 17 referencias en los cinco workflows causales de la certificación integral. Versiones estables oficiales y commits con firma verificada mediante GitHub; action.yml leído tanto en tag como en el SHA exacto, todos declaran runs.using node24 y conservan los inputs empleados. SHA fijado para impedir deriva del tag:

| Acción | Versión | SHA |
|---|---|---|
| actions/checkout | [v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1) | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| actions/setup-node | [v7.1.0](https://github.com/actions/setup-node/releases/tag/v7.1.0) | `949feb2413d6458794dcd2491c4babbbce0c15c1` |
| actions/setup-dotnet | [v6.1.0](https://github.com/actions/setup-dotnet/releases/tag/v6.1.0) | `0f4a354dd5547a28c70b7853dbd95d5b67886e73` |
| actions/upload-artifact | [v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |

## Impacto y controles

- `.github/workflows/qa-fn-05-checkout-erp-live.yml`: 2 referencias.
- `.github/workflows/qa-fn-05-checkout-erp-integral.yml`: 4 referencias.
- `.github/workflows/qa-ci.yml`: 9 referencias.
- `.github/workflows/qa-schema-recovery.yml`: 1 referencias.
- `.github/workflows/qa-live-certification.yml`: 1 referencias.

El diff se comprobó mediante sustitución reversible exacta de las referencias. Se conservan triggers, permisos, concurrencia, condiciones, entradas, cachés, nombres de artefactos, aserciones y todos los comandos. El entorno de aplicación no cambia: Node.js 24.21.0, npm 11.19.0 como versión declarada, SDK .NET 10.0.401 y stack vigente. La caché npm explícita se conserva; no se configura registro ni autenticación nueva. No se modifica frontend, backend, API, DTO, DDL, secretos, RBAC, configuración de despliegue, infraestructura, Skills, automatizaciones ni otras ramas.

La prueba comercial desplegada ya ejecutada es de intento único: se mantiene intacta su condición de padre histórico y run_attempt. No se reactiva, no se crea otro pedido y no se repiten cobros. Su job debe quedar omitido en este push. La regresión técnica MySQL descartable, su preflight de lectura, QA CI, certificación viva y esquema Oracle ejercitan las nuevas acciones sin repetir documentos contables. El smoke de binding vivo conserva la tabla temporal de sesión original, sin escrituras comerciales persistentes. Rollback si procede: revert documental y de referencias, sin reescribir historia. No se modifica ningún otro workflow histórico o ajeno a estos cinco controles.

Certificación del mantenimiento sólo cuando se acrediten SHA, resultados y ausencia de la advertencia Node20 en los jobs ejecutados. El certificado del recorrido original permanece válido e inalterado.

[Certificación funcional original](./QA_FN_05_CHECKOUT_ERP_INTEGRAL_CERTIFICACION_DEFINITIVA_2026-11-29.md)


## Certificación definitiva del mantenimiento — 29 de noviembre de 2026

**CERTIFICADO Y CERRADO.** SHA causal `049c11c866c4ff7f9113957d8697960505ef743a`, rama qa. Cuatro runs completed/success y siete jobs aprobados, todos los pasos ejecutados SUCCESS. Se inspeccionaron los siete logs completos y no aparece la advertencia de Node.js 20. Runner 2.338.2 y descarga de acciones oficiales en sus SHA fijados comprobados.

| Control | Run / jobs | Resultado |
|---|---|---|
| Compilación y regresiones | 46263109640 / 141346988717, 141346988830, 141346988849 | SUCCESS |
| Oracle EF10 | 46263109658 / 141346987966 | SUCCESS |
| Certificación viva | 46263109627 / 141346987880 | SUCCESS |
| Integración técnica MySQL y preflight | 46263109625 / 141346989786, 141346990032 | SUCCESS |
| Recorrido comercial de intento único | 46263109628 / 141346989123 | SKIPPED esperado; no repetir operación |

Evidencia: Scope Lock aprobado; backend 2556/2556 pruebas sin fallos u omisiones, SDK 10.0.401 instalado, auditoría NuGet aprobada y artefactos 15311201436 y 15311296219 publicados. Frontend Node 24.21.0/npm 11.19.0 observados, auditorías npm sin vulnerabilidades detectadas, compilación y regresiones unitarias aprobadas, Chromium 77/77 pruebas; artefactos 15311161764 y 15310734652 publicados. Integración técnica MySQL descartable: QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_MYSQL=PASS total=244.25 payments=2 balance=0 existencias=6 isolation=PASS; TRX 15310514915. Disponibilidad y binding QA aprobados. Readback de empresa pública 1: un pedido, una venta, una factura, dos pagos, moneda fiscal coincidente. No se repitieron operaciones comerciales. Auditor Oracle: MySQL 8.4.11, historial 116, baseline preservada, QA_FACTURA_PAGO_SCHEMA=PASS, QA_CHECKOUT_SCHEMA=PASS, QA_DATABASE_WRITES=0. El contrato V7 verifica físicamente ClaveIdempotenciaHash y HuellaSolicitud varchar(64) nullable, índice único FacturaId+ClaveIdempotenciaHash y CHECK de par/longitud. No se creó columna nueva en este mantenimiento.

Render personal QA LIVE dep-dc5r9hd6e07s73br1e20, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a, Vercel personal QA READY dpl_7fd3188ZRoo82qHzKdVdoHNQ5WDB, SHA 049c11c866c4ff7f9113957d8697960505ef743a, alias QA. Comparación Git sin cambios funcionales. La certificación integral de pedido 6/venta 8/factura 8 permanece vigente. Las 17 referencias de cinco workflows fueron actualizadas; cuatro workflows ejecutados ejercitaron las cuatro nuevas acciones. Se preservó la condición de ejecución única del quinto workflow, sin ejecutar su trabajo comercial. Sin modificaciones funcionales, DDL, configuración de plataformas, DEV/MAIN, Skills o automatizaciones.

Observación fuera del alcance: las advertencias de compilación CS8604, CS0108, CS0618 y EF1002 aparecen también en el gate anterior 46258127555; no son de runtime Node20 ni se introdujeron nuevos códigos de advertencia en esta revisión. No se declara que todas las advertencias del repositorio estén resueltas ni que EF1002 haya sido auditado como ausencia de riesgo. Revisión independiente si el propietario la solicita. Los workflows históricos ajenos a los cinco actualizados quedan fuera de este cierre. No se incorporan pasarelas externas.
