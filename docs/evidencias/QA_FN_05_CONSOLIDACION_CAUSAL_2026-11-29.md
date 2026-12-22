# QA-FN-05 — Punto 1.1: consolidación causal de evidencias funcionales

> **Evidencia histórica del punto 1.1.** Los puntos 1.2 y 2 se resolvieron después del corte descrito abajo. El dictamen vigente de todo el bloque en su alcance autorizado está en el [certificado definitivo de QA-FN-05 del 29 de noviembre de 2026](./QA_FN_05_CERTIFICACION_DEFINITIVA_2026-11-29.md).

Fecha: 2026-11-29. Dictamen: CERTIFICADA LA CONSOLIDACIÓN CAUSAL DEL ALCANCE YA EJERCITADO (punto 1.1). No constituye una certificación funcional general de QA-FN-05 ni una nueva ejecución de todos los escenarios históricos. Alcance exclusivo: solqaryn/Solqaryn, rama qa, intervención manual autorizada por el propietario. Quedan fuera de esta intervención el proveedor externo de pruebas (1.2) y el cierre documental general (2), incluido el retiro de QA-FN-05 del registro activo.

## Identidad y base causal

HEAD examinado: `56ddad521c41de5a3fdc0225577a5d08ff145a89`. Skill QA canónica cotejada con la instalada, contenido idéntico; blob 3238ca846e153edcc2b6ab23eb2fb8190bc916a8. Arquitectura de referencia blob 1931e1229752028229b6ad1bb3368038e2c6769b. Angular 22.2.1, Zone 0.16.3, API net10.0, EF Core 10.0.12 y Oracle MySql.EntityFrameworkCore 10.0.9 confirmados en los archivos de la rama. AGENTS.md declara BRANCH=qa y QA_MANUAL_OWNER.

Scope Lock: job 141346988717 del run 46263109640, SUCCESS; checkout exacto 049c11c866c4ff7f9113957d8697960505ef743a y marcador SOLQARYN PROJECT SCOPE GATE OK comprobados en log. Desde ese SHA hasta el HEAD examinado hay dos commits, sólo AGENTS.md, CHANGELOG_AI.md y evidencia de mantenimiento Node24. El validador scripts/verify-project-scope.mjs conserva exactamente el blob e003275cec569cb44ea1fc5057d4ce692f21283b. Se reaplicaron a los tres documentos modificados las comprobaciones de identidad, marcador estricto cuando corresponde, URI directa, tokens retirados y patrones de identidad prohibidos pertinentes del validador; cero infracciones. Acreditación por equivalencia documental diferencial, no se afirma una nueva ejecución integral de Scope Lock sobre 56ddad52. Se conserva la declaración histórica BRANCH=dev de docs/PROJECT_SCOPE_LOCK.md sin alterarla; el modo QA de la Skill y AGENTS.md fija la rama operativa. No se usó evidencia DEV para sustituir un gate QA.

## Matriz de evidencias funcionales

Cada fila corresponde a marcadores observados en los logs del job indicado y a su estado real; los resultados históricos se conservan con sus límites. Los runs con otros jobs fallidos no se presentan como aprobados globalmente.

| Alcance | Run / job | SHA de ejecución | Evidencia |
|---|---|---|---|
| Administración, usuarios/roles, configuración, numeraciones, suscripción, límites, comercio, auditoría, reportes y exportaciones A/B | 45889767338 / 140149235603 | 269edac18224b6df9e17d0c2f6b6ee12c4e95536 | SUCCESS; QA_FN05_FINAL_CAUSAL_EVIDENCE, QA_FN05_FINAL_REPORT_PLATFORM_UI, QA_FN05_FINAL_RUNTIME, QA_FN05_FINAL_REVOKE y QA_FN05_FINAL_CLEANUP=PASS. Causalidad previa de administración/comercio/numeraciones acreditada por el propio job. |
| Nueve catálogos, permisos y métodos de pago internos | 46016571272 / 140568205262 | 11089e1a84715dbdc83dcaca8522dc0eb8cac148 | Job SUCCESS; QA_V3_CATALOG_CRUD_AB, QA_V3_CATALOG_LIVE_CERTIFICATE y revocación PASS. Dos jobs visuales del mismo run fallaron y fueron tratados por separado. |
| Checkout visual móvil | 46019247592 / 140574278095 | e4add6fdcc0258bda4225889df993d546fd19e9b | Ocho checkpoints móviles PASS (bootstrap, vacío, hidratación, cero, pagado, sin cobertura, restablecimiento y canal seguro); job FAILURE posterior en CHECKOUT_RESTORE_PAID_API_DESKTOP, no se presenta como éxito global. Limpieza PASS. |
| Checkout visual escritorio | 46022223048 / 140584469500 | 180fe8ed81d816278a24087ee73a436244e0e0eb | SUCCESS; QA_V3_CHECKOUT_DESKTOP_CERTIFICATE y QA_V3_CHECKOUT_BROWSER_REAL_QUOTE=PASS; completa la etapa de escritorio que había fallado. |
| Tarifas, administración y predeterminada A/B | 46022223048 / 140585814172 | 180fe8ed81d816278a24087ee73a436244e0e0eb | SUCCESS; QA_V3_SHIPPING_DEFAULT_AB, QA_V3_SHIPPING_UI_DEFAULT_CERTIFICATE y revocación PASS. |
| Galerías de categorías A (frontera 15 MiB, API/UI, persistencia y limpieza) | 46148606964 / 140990003477 | fb71af95604e50961eb3e0fb70e4c664155015c3 | SUCCESS; QA_RESIDUAL_GALLERY_A_CERTIFICATE=PASS. |
| Galerías de categorías B | 46148255441 / 140988945744 | 692a06641e201974ae4b548429f0db5ee29da3fd | Job SUCCESS; QA_RESIDUAL_GALLERY_B_CERTIFICATE=PASS. Otros dos jobs fallaron y se corrigieron en 46148606964. |
| Conteos y detalles primarios A/B | 46148606964 / 140990003135 | fb71af95604e50961eb3e0fb70e4c664155015c3 | SUCCESS; QA_COUNT_AUTHENTICATED_TRANSITIONS_AB y QA_RESIDUAL_CONTEOS_CERTIFICATE=PASS. No certifica la confirmación del ajuste ni mutación de existencias de QA-FN-03. |
| Conciliaciones, movimientos, transferencia, ajustes y reapertura bancaria A/B | 46161142966 / 141028500676 | 8dfa90ce4b87c2b77aeceacf442ef3f5ecb61b67 | SUCCESS; QA_BF_BANK_IMPORT_MATCH_CLOSE_LEDGER_AB, QA_BF_FIXTURES_REVOKED y QA_BF_BANCOS_CERTIFICATE=PASS. |
| Descuentos/impuestos, compras/ventas internas e historial A/B | 46149839595 / 140993881648 | a8ea8b43d1b929137a1f583ff6a6bf24779ad69f | Job fiscal SUCCESS; QA_BF_PURCHASE_CONFIRM_A/B, QA_BF_SALE_CONFIRM_A/B, snapshots históricos A/B, denegación cruzada y QA_BF_FISCAL_CERTIFICATE=PASS. El job bancario del mismo run falló y se resolvió en 46161142966. |
| Checkout fiscal y pedido persistido | 46185189673 / 141103405788 | 32ca8b8217de93c907e0cdee0b858ade32f2fec4 | SUCCESS; QA_ORDER_DEPLOYED_FUNCTIONAL, QA_CHECKOUT_FISCAL_LIVE_CERTIFICATE=PASS; limpieza comprobada. |
| Conversión de pedido a factura | 46190056752 / 141118572936 | d983c73feb79f358f4c24bea5543e92215407578 | SUCCESS; 25 marcadores del run 46188526476, 23 comprobaciones físicas y QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS. |
| Cobros internos V7, concurrencia, anulación e idempotencia A/B | 46256563257 / 141326398738 | 9eff53ca175edba5c4b581d54d97b72e95928677 | SUCCESS; QA12_AIVEN_PAYMENTS, QA12_FIXTURE_IAM_REVOKED_AUDIT_RETAINED y QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS. |
| Recorrido comercial integral público → pedido → factura → cobro interno ERP | 46261570384 / 141342224036 | 47c8db86c1f6f86cd2e7751de8a5af86fc90fd78 | SUCCESS 11/11 pasos; QA_INT_AIVEN_CHAIN, QA_INT_PHYSICAL_RETAINED_PAID y QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS. Pedido 6, venta 8, factura 8, HNL 244.25, dos pagos, saldo cero, existencias 6, dos auditorías; IAM revocado. |

Enlaces: https://github.com/solqaryn/Solqaryn/actions/runs/45889767338 ; https://github.com/solqaryn/Solqaryn/actions/runs/46016571272 ; https://github.com/solqaryn/Solqaryn/actions/runs/46019247592 ; https://github.com/solqaryn/Solqaryn/actions/runs/46022223048 ; https://github.com/solqaryn/Solqaryn/actions/runs/46148606964 ; https://github.com/solqaryn/Solqaryn/actions/runs/46148255441 ; https://github.com/solqaryn/Solqaryn/actions/runs/46161142966 ; https://github.com/solqaryn/Solqaryn/actions/runs/46149839595 ; https://github.com/solqaryn/Solqaryn/actions/runs/46185189673 ; https://github.com/solqaryn/Solqaryn/actions/runs/46190056752 ; https://github.com/solqaryn/Solqaryn/actions/runs/46256563257 ; https://github.com/solqaryn/Solqaryn/actions/runs/46261570384 .

## Puente causal hasta el HEAD

Comparaciones Git verificadas: cada base indicada es ancestro de qa, behind_by=0. No se confunden pruebas históricas con una repetición exacta en el HEAD.

| Base | Diferencia hasta 56ddad52 | Dictamen de continuidad |
|---|---|---|
| 269edac1 | 110 commits / 267 archivos | Hubo cambios de propiedad, catálogos, contexto efectivo, envíos, galería, bancos y recorrido comercial. No declarar identidad byte a byte. Se conserva evidencia administrativa histórica y se enlaza con V3/V4 MySQL A/B, regresión de permisos, rutas y auditoría física V7. UsuarioScopeService ahora usa membresía efectiva cuando hay empresa autorizada; permisos-runtime añade la ruta de tarifas. |
| 11089e1a | 84 commits / 200 archivos | Cambios posteriores de galería, conteos, envíos y operaciones, con certificaciones dirigidas posteriores. Catálogos/métodos conservan evidencia CRUD; esquema y relaciones V3/V4 auditados en V7. |
| 180fe8ed | 82 commits / 197 archivos | La UI de tarifas y el checkout recibieron cambios; se conservan pruebas vivas por escenario y regresión visual posterior de modales y storefront. El checkout fiscal/pedido/cobro se acredita adicionalmente por los runs nuevos. |
| fb71af95 | 62 commits / 168 archivos | No hay modificaciones posteriores en controladores/servicios/componentes directos de galerías ni conteos. Cambios compartidos de persistencia comercial y nuevas migraciones se contrastan con auditoría física V7, regresión backend y prueba MySQL. |
| 8dfa90ce | 54 commits / 141 archivos | No hay cambios posteriores en controlador, servicio, repositorio o agregado directo bancario. Program.cs agrega DI de CheckoutTiendaService; el delta de QaCommercialOwnershipModel y AppDbContext limita el alta pública al grafo autorizado de checkout, no concede autorización administrativa. |
| a8ea8b43 | Cambios posteriores en motor fiscal compartido | CalculoService añade cálculo de tienda/pedido, envío adicional de tienda, orden secundario de descuentos, rechazo de monto negativo y cálculo fiscal con netos/fecha opcionales. Se conserva la evidencia viva de compra/venta histórica; la nueva evidencia del checkout fiscal y recorrido integral junto con la regresión general cubre las rutas nuevas ejercitadas. No se afirma una repetición viva de todas las compras/ventas históricas ni todos los empates de prioridad. |
| 32ca8b82 | 29 commits / 82 archivos | Conversión y cobros agregados posteriormente; la evidencia fiscal del pedido se complementa con el recorrido real de 47c8db86. |
| d983c73f | 23 commits / 52 archivos | Cambios de V7 y cobros; evidencia posterior de cobros A/B y recorrido integral. |
| 9eff53ca | 13 commits / 15 archivos | Sin cambios de fuentes de aplicación, modelo físico ni configuración de runtime. |
| 47c8db86 | 4 commits / 10 archivos | Sólo workflows (mantenimiento de acciones Node24) y documentación; sin código de aplicación. |
| 049c11c8 | 2 commits / 3 archivos | Sólo documentación; equivalencia exacta de aplicación, pruebas y validador. |

Regresión de propiedad MySQL: 45998425272 / 140503599767, SHA 0eac4c71c4001bae79e57f0f764d9c148c00d22f, 5/5, QA_COMMERCIAL_OWNERSHIP_MYSQL y QA_COMMERCIAL_EF_MODEL=PASS. Regresión V1–V4: 46153385642 / 141004657442, SHA c3bb43b245852f1e04092c7a6f525ca09e44b314, 6/6, mismos marcadores y modelo EF sin drift. Son pruebas MySQL descartables, no nuevas mutaciones en Aiven.

## Gates acumulados del último SHA técnico 049c11c8

| Run / job | Resultado comprobado |
|---|---|
| 46263109640 / 141346988717 | SUCCESS, Scope Lock PASS |
| 46263109640 / 141346988830 | SUCCESS, backend 2556/2556; 0 fallos/omitidas; auditoría NuGet aprobada |
| 46263109640 / 141346988849 | SUCCESS, npm audit sin vulnerabilidades detectadas, lint/build/regresiones y Chromium 77/77 |
| 46263109658 / 141346987966 | SUCCESS, Oracle físico V1–V7, historial 116, baseline preservada, QA_FACTURA_PAGO_SCHEMA=PASS, QA_CHECKOUT_SCHEMA=PASS, QA_DATABASE_WRITES=0 |
| 46263109627 / 141346987880 | SUCCESS, QA_AVAILABILITY_AND_DB_PROBE=PASS |
| 46263109625 / 141346989786 | SUCCESS, preflight de sólo lectura, empresa pública 1, un pedido/venta/factura y dos pagos, moneda coincidente |
| 46263109625 / 141346990032 | SUCCESS, QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_MYSQL=PASS, HNL 244.25, dos pagos, saldo 0, existencias 6, aislamiento PASS |
| 46263109628 / 141346989123 | SKIPPED esperado por guard de intento único; no repetir la operación real |

Se inspeccionaron estados de los siete jobs y sus logs, con SHA exacto; cero jobs fallidos en las cuatro ejecuciones técnicas. Los resultados de compilación y disponibilidad no sustituyen la evidencia operativa.

## Despliegues personales QA comprobados al consolidar

- Render: servicio srv-dc3390c0916s73fi7q30, workspace QA autorizado tea-dc32ubgm7kps73cvkoi0, despliegue dep-dc5r9hd6e07s73br1e20 LIVE, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a. Comparación con HEAD: 15 commits, 19 archivos, sólo pruebas, arneses QA, workflows y documentación; ninguna fuente ejecutable de aplicación ni configuración de runtime modificada. Readiness y binding comprobados por el run causal 46263109627, no nueva solicitud de escritura.
- Vercel: proyecto prj_BIjoIFQz2oSHCosjj7lcc5blck9E, cuenta personal autorizada; dpl_D6AE7j2nSCKNcMdNFcT6XVFPEirG READY, rama qa, SHA 56ddad521c41de5a3fdc0225577a5d08ff145a89. El target de Vercel se refiere a la publicación del proyecto QA, no al entorno MAIN/PROD de SOLQARYN.

## Dictamen y límites

Punto 1.1: consolidación completada y certificada, con trazabilidad de resultados, ancestros, regresiones y despliegues; conservar el alcance exacto de los escenarios aprobados. No equivale a reejecutar cada prueba viva en 56ddad52 ni demuestra ausencia de todos los defectos posibles. No convertir el resultado de un job individual en aprobación de un run mixto. No se certifica proveedor externo, tarjeta real, WhatsApp, otros flujos de QA-FN-01/02/03/04/06, capacidad concurrente QA-PERF-AUTH, recorridos visuales no ejercitados ni advertencias de compilación previamente documentadas. No se cierra QA-FN-05 general ni se retira su fila del registro activo. No se amplía el alcance de una certificación anterior.

La única modificación autorizada para esta consolidación es este comprobante y su entrada en CHANGELOG_AI.md; no se cambia código de aplicación o pruebas, esquema, IAM, secretos, workflows, Skills, configuración de proveedores, datos, DEV, MAIN ni automatizaciones. No se relanzan migraciones, cobros, pruebas de escritura o despliegues manuales. El repositorio puede iniciar un build Vercel automáticamente por el commit documental; no requiere cambio de configuración ni implica cambio funcional. Rollback por revert de este changeset en qa.
