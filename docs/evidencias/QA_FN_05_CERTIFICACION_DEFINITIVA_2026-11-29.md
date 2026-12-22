# QA-FN-05 — Certificación funcional y cierre documental definitivo

**Estado: CERTIFICADO Y CERRADO, alcance funcional autorizado.** Fecha: 2026-11-29. Repositorio solqaryn/Solqaryn, rama qa, modo QA_MANUAL_OWNER. El propietario autorizó la alternativa A del punto 1.2 y posteriormente el cierre documental definitivo (punto 2). Se cierra exclusivamente QA-FN-05; no se declara la certificación integral de todos los módulos de SOLQARYN ni se modifica la cola de los restantes controles.

> **Referencia vigente para la fila 2.** Esta certificación sustituyó el estado «Parcial» y cerró el punto 2 de publicación documental. Los comprobantes 1.1, 1.2 y planes anteriores se conservan como evidencia de su corte, no como fuentes de pendientes vigentes. Las verificaciones posteriores de disponibilidad y conexión se consignan por separado; no equivalen a una nueva prueba de todos los escenarios administrativos. Las exclusiones de la sección 5 permanecen.

## 1. Dictamen y condiciones de aceptación

| Control | Resultado | Fuente de evidencia |
|---|---|---|
| 1.1 — Consolidación causal de evidencias funcionales | CERTIFICADO Y CERRADO | [Comprobante 1.1](./QA_FN_05_CONSOLIDACION_CAUSAL_2026-11-29.md), commit f9f0857816e5c859814b80ee101fd568fe3879fa |
| 1.2 — Cobertura del proveedor de pagos | CERTIFICADO Y CERRADO bajo alternativa A | [Comprobante 1.2, sección 7](./QA_FN_05_PROVEEDOR_PAGOS_COBERTURA_2026-11-29.md), commit 59bb459cee9fa83fa51d8b0857cbc21c85afbcf4 |
| 1 — Certificación funcional definitiva | CERTIFICADA para los escenarios y límites anteriores | Consolidación de 1.1 y 1.2, regresiones causales y evidencias operativas |
| 2 — Cierre documental definitivo | CERRADO mediante publicación de este certificado y depuración del registro activo en el mismo changeset | [Registro activo QA](../QA_UI_CONTINUIDAD_2026-11-25.md), [bitácora](../../CHANGELOG_AI.md) |

Se conservan las 14 filas de evidencia funcional del comprobante 1.1, incluidas las distinciones de jobs aprobados dentro de runs mixtos, y la delimitación técnica del proveedor registrada en 1.2. El cierre no amplía los escenarios ejercitados ni convierte las pruebas históricas en ejecuciones nuevas.

## 2. Cobertura funcional consolidada

| Componente | Alcance acreditado | Evidencia principal |
|---|---|---|
| Administración | Usuarios, roles, permisos, configuración, numeraciones, suscripción y límites en los escenarios autorizados; auditoría, reportes, exportaciones y aislamiento A/B | [45889767338](https://github.com/solqaryn/Solqaryn/actions/runs/45889767338) |
| Catálogos y métodos de pago | CRUD/RBAC de nueve catálogos, propiedad empresarial, lectura y denegaciones | [46016571272](https://github.com/solqaryn/Solqaryn/actions/runs/46016571272/job/140568205262) |
| Envíos y checkout visual | Tarifas y predeterminada A/B, modales y cotizaciones móvil/escritorio en los casos acreditados | [46022223048](https://github.com/solqaryn/Solqaryn/actions/runs/46022223048), checkpoints móviles de 46019247592 |
| Galerías y conteos | Galerías de categorías A/B, frontera de 15 MiB, persistencia y limpieza; conteos y detalles primarios con denegaciones cruzadas | [46148606964](https://github.com/solqaryn/Solqaryn/actions/runs/46148606964), [46148255441](https://github.com/solqaryn/Solqaryn/actions/runs/46148255441/job/140988945744) |
| Bancos | Conciliación, movimientos, reapertura, transferencias, ajustes, idempotencia y permisos A/B en escenarios ejercitados | [46161142966](https://github.com/solqaryn/Solqaryn/actions/runs/46161142966) |
| Fiscalidad | Descuentos e impuestos de compra/venta, snapshots e historial, cotización pública y pedido persistido | [46149839595](https://github.com/solqaryn/Solqaryn/actions/runs/46149839595/job/140993881648), [46185189673](https://github.com/solqaryn/Solqaryn/actions/runs/46185189673) |
| Conversión pedido-factura | Factura vinculada, reserva y recuperación física | [46190056752](https://github.com/solqaryn/Solqaryn/actions/runs/46190056752) |
| Cobros ERP | Idempotencia, concurrencia, recuperación, anulación y aislamiento A/B en cobros internos | [46256563257](https://github.com/solqaryn/Solqaryn/actions/runs/46256563257), [certificado V7](./QA_FN_05_PUNTO_12_COBROS_CERTIFICACION_DEFINITIVA_2026-11-29.md) |
| Recorrido integral | Checkout público → pedido persistido → reserva → factura → dos cobros internos; HNL 244.25, saldo cero y auditoría | [46261570384](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384), [certificado integral](./QA_FN_05_CHECKOUT_ERP_INTEGRAL_CERTIFICACION_DEFINITIVA_2026-11-29.md) |
| Proveedor de pagos | Contrato simulado, validación monetaria y de URL segura, errores sanitizados, aislamiento y bloqueo sin proveedor. Cobro ERP real en QA acreditado por los runs anteriores; no pasarela externa auténtica. | [46263109640](https://github.com/solqaryn/Solqaryn/actions/runs/46263109640), [1.2](./QA_FN_05_PROVEEDOR_PAGOS_COBERTURA_2026-11-29.md) |

Los ocho casos del proveedor simulado y el caso de alcance multiempresa se acreditan por inclusión en el filtro de pruebas sin categoría Integration y el resultado global sin omitidas, no por inspección individual del TRX. Las pruebas de navegador interceptadas no son transacciones reales. Los escenarios móviles se acreditan por sus checkpoints positivos aunque el job histórico completo falló después en escritorio, resuelto en el run correctivo. Las pruebas de cobro interno y el recorrido integral sí se ejecutaron contra QA y sus marcadores terminales se revalidaron.

## 3. Identidad, gates y continuidad causal

HEAD de QA examinado: `59bb459cee9fa83fa51d8b0857cbc21c85afbcf4`. Skill instalada y canónica QA idénticas (blob 3238ca846e153edcc2b6ab23eb2fb8190bc916a8), referencia de arquitectura 1931e1229752028229b6ad1bb3368038e2c6769b. Angular 22.2.1, Zone 0.16.3, net10.0, EF Core 10.0.12 y Oracle MySql.EntityFrameworkCore 10.0.9 comprobados. AGENTS.md conserva QA_MANUAL_OWNER y PROJECT_SCOPE_LOCK=STRICT.

El SHA técnico `049c11c866c4ff7f9113957d8697960505ef743a` es ancestro del HEAD, cinco commits por delante y cero divergentes. La comparación devuelve exactamente cinco archivos: AGENTS.md, CHANGELOG_AI.md y comprobantes de consolidación causal, Node24 y proveedor de pagos. No cambió código funcional, pruebas, configuración de runtime ni validador. El Scope Lock de QA fue verificado en log del job 141346988717; scripts/verify-project-scope.mjs conserva blob e003275cec569cb44ea1fc5057d4ce692f21283b. Los documentos modificados fueron revisados por los patrones de identidad retirados, sin infracciones; el modo QA de la Skill y AGENTS.md delimita la rama operativa. Se acredita por equivalencia documental, no se afirma un nuevo gate integral ejecutado sobre el HEAD.

| Gate técnico del SHA 049c11c8 | Run / job | Resultado |
|---|---|---|
| Scope Lock | 46263109640 / 141346988717 | SUCCESS; SOLQARYN PROJECT SCOPE GATE OK |
| Backend y seguridad de dependencias | 46263109640 / 141346988830 | SUCCESS; 2556/2556, cero fallos y omitidas |
| Frontend, lint, compilación y Chromium | 46263109640 / 141346988849 | SUCCESS; 77/77, npm audit sin vulnerabilidades detectadas, tarjeta fail-closed |
| Auditoría física Oracle V1–V7 | 46263109658 / 141346987966 | SUCCESS; historial 116, baseline preservada, QA_FACTURA_PAGO_SCHEMA=PASS, QA_CHECKOUT_SCHEMA=PASS, QA_DATABASE_WRITES=0 |
| Disponibilidad y base de datos | 46263109627 / 141346987880 | SUCCESS; QA_AVAILABILITY_AND_DB_PROBE=PASS |
| Preflight de sólo lectura | 46263109625 / 141346989786 | SUCCESS; QA_INTEGRAL_DEPLOYED_READONLY_PREFLIGHT=PASS |
| Integración MySQL descartable | 46263109625 / 141346990032 | SUCCESS; QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_MYSQL=PASS, total 244.25, dos pagos, saldo 0, existencias 6, aislamiento PASS |

Siete jobs SUCCESS revalidados en los cuatro runs técnicos. El job de intento único comercial omitido por su guard en 46263109628 se conserva como SKIPPED esperado según la evidencia previa; no se cuenta como éxito ni se reejecuta. Marcadores vivos QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS (141326398738), QA_INT_AIVEN_CHAIN=PASS y QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS (141342224036) revalidados en los logs. Los dos jobs vivos tienen estado completed/success. No se crean operaciones nuevas.

## 4. Despliegues personales de QA

- Render, servicio srv-dc3390c0916s73fi7q30, workspace QA autorizado tea-dc32ubgm7kps73cvkoi0: [dep-dc5r9hd6e07s73br1e20](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dc5r9hd6e07s73br1e20), LIVE, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a. Comparación al HEAD: 18 commits, 21 archivos, exclusivamente arneses, pruebas, workflows y documentación; sin diferencia ejecutable de aplicación.
- Vercel, proyecto personal QA prj_BIjoIFQz2oSHCosjj7lcc5blck9E: [dpl_LupCfAh1B8w2JcZqqmRdTLzuYEMC](https://vercel.com/solqaryn-platform/solqaryn_qa/LupCfAh1B8w2JcZqqmRdTLzuYEMC), READY, rama qa, SHA 59bb459cee9fa83fa51d8b0857cbc21c85afbcf4. El target del proyecto QA no identifica MAIN/PROD de SOLQARYN.

Estados verificados antes de publicar este cierre. El commit documental puede generar un build automático Vercel posterior; no se afirma su aprobación anticipada. No es necesario desplegar manualmente ni repetir pruebas de escritura por un cambio documental equivalente.

## 5. Exclusiones y protección del resto del trabajo

El propietario autorizó expresamente la alternativa A: cobro ERP más cobertura simulada. La integración real con una pasarela externa queda fuera de la certificación y se reserva a una implementación futura que requiere autorización específica. Se revalidó que endpointCheckoutTarjeta es null y origenesCheckoutPermitidos está vacío; no se habilitan tarjeta, sandbox, mensajes externos ni cobros reales. No se certifican liquidación, webhook, conciliación externa o reintentos de cargos remotos.

Se conservan los límites de 1.1 y 1.2: no se certifican todos los estados, perfiles o acciones posibles, WhatsApp externo, capacidad concurrente de autenticación QA-PERF-AUTH, recorridos visuales no ejercitados ni operaciones de otros controles QA. No se declara P0/P1 global cero ni ausencia universal de defectos. El cierre se refiere exclusivamente a QA-FN-05 en su alcance probado y autorizado.

## 6. Depuración y trazabilidad documental

En el registro activo se retira la fila QA-FN-05 y su apartado de pendientes residuales sobre V3, que duplicaban los flujos acreditados y la decisión de proveedor ya resuelta. Se actualiza la fecha del registro y la referencia del orden operativo al cierre de QA-FN-05. Las nueve filas de los otros identificadores permanecen literalmente intactas: QA-UI-01, QA-UI-02, QA-UI-04, QA-FN-01, QA-FN-02, QA-FN-03, QA-FN-04, QA-FN-06 y QA-PERF-AUTH. Se conservan también íntegros los requisitos expresos de galerías operativas selectivas e historial comercial por entidad, así como los criterios de certificación final transversal. No se eliminan ni sobrescriben los certificados históricos.

Resultado: cero pendientes internos de QA-FN-05 en el alcance autorizado; diez IDs activos anteriores → nueve IDs activos restantes, más los requisitos expresos existentes. No se inicia el siguiente trabajo. El registro sigue siendo de pendientes, no una certificación de toda la plataforma.

Changeset exclusivamente documental: este certificado, registro activo y CHANGELOG_AI.md (entrada añadida, historial preservado). No hay cambios a capas, interfaces, DTO, rutas, API, datos, migraciones, transacciones, IAM, RBAC, PII, secretos, observabilidad, workflows, Skills, automatizaciones, configuración de Render/Vercel, DEV o MAIN. Validación por comparación Git, preservación de filas ajenas, comprobación de enlaces y lectura posterior a publicación. Rollback: revert ordinario del changeset exclusivamente en qa. MAPA_ARQUITECTURA: SIN_CAMBIO.
