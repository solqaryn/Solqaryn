# QA-FN-05 — Punto 10: conversión de pedido confirmado a factura

Fecha: 2026-11-28. Estado: CERTIFICADO técnica y operativamente en QA para el alcance de conversión pedido a factura, consumo de reserva y saldo pendiente sin cobros.

## Identidad y equivalencia funcional

- Repositorio solqaryn/Solqaryn; rama qa; QA_MANUAL_OWNER; PROJECT_SCOPE_LOCK=STRICT. Skill instalada y canónica QA coincidentes. Scope Lock aprobado sobre el HEAD causal y el HEAD de recuperación.
- Código funcional 0a44f4ec66a9db97609203b8f5896e5697e3dc04; HEAD de recuperación d983c73feb79f358f4c24bea5543e92215407578. Angular 22.2.1, ASP.NET Core 10, EF Core 10.0.12 y proveedor Oracle MySql.EntityFrameworkCore 10.0.9.
- Render QA LIVE: dep-dc5jod0u01pc7390t7u0 sobre 0a44f4ec66a9db97609203b8f5896e5697e3dc04, finalizado a las 20:43:08 UTC. Vercel QA READY: dpl_7FMytDS9Qwkw2jAg1VzQEzvpmtaG sobre c8499a43e8b30a807b8e38a63388c433ab9f3e4c, alias solqarynqa-nu.vercel.app y rama qa, comprobado antes y después de la recuperación final mediante conexiones personales autorizadas.
- Comparaciones GitHub entre código funcional, despliegue de Vercel y HEAD de evidencia: únicamente scripts/workflow de esta prueba y CHANGELOG_AI.md; ningún cambio de aplicación, proxy, esquema ni contratos de seguridad. Equivalencia funcional acreditada. No repetir deploy de Render.
- Readiness de Render y proxy QA aprobado en el run funcional 46188526476. Recuperación posterior confirma identidad QA de Aiven, esquema físico y migración existente 20261128183000_QaCheckoutPedidoV6. Sin DDL, nuevas migraciones ni cambios de configuración.

## Gates causales

| Control | Evidencia |
| --- | --- |
| Compilación, pruebas, lint, auditorías y Scope Lock | [46186678792](https://github.com/solqaryn/Solqaryn/actions/runs/46186678792) SUCCESS |
| Conversión, persistencia, rollback y aislamiento MySQL | [46186678776](https://github.com/solqaryn/Solqaryn/actions/runs/46186678776) SUCCESS |
| Esquema Oracle EF10 de solo lectura | [46186678866](https://github.com/solqaryn/Solqaryn/actions/runs/46186678866) SUCCESS |
| Certificación viva | [46186678756](https://github.com/solqaryn/Solqaryn/actions/runs/46186678756) SUCCESS |
| Barrido integral de rutas | [46186678745](https://github.com/solqaryn/Solqaryn/actions/runs/46186678745) SUCCESS |
| Conversión real en navegador, autenticación y aislamiento | [46188526476](https://github.com/solqaryn/Solqaryn/actions/runs/46188526476), job 141113780352: etapas funcionales PASS; fallo posterior exclusivo de consulta SQL del total calculado |
| Recuperación de evidencia física y certificación final | [46190056752](https://github.com/solqaryn/Solqaryn/actions/runs/46190056752), job 141118572936: SUCCESS, todos los pasos aprobados |

## Evidencia funcional y física recuperada

La ejecución real creó un pedido sintético desde cotización, lo confirmó con reserva de dos unidades y emitió su factura desde Chromium autenticado. Acreditó rechazo de facturar borrador, de importe manipulado y de acceso cruzado, lectura del pedido facturado y factura, replay idempotente y rechazo de suplantación empresarial. El acceso de ambos usuarios de ensayo fue revocado. El run de recuperación autentica 25 marcadores históricos únicos y ordenados (QA10_PREVIOUS_FUNCTIONAL_EVIDENCE=PASS markers=25) y correlaciona la pareja de empresas, actores y documentos exactos de la ejecución anterior.

| Resultado físico | Valor acreditado |
| --- | --- |
| Pedido, venta y factura | ID 5, ID 5, ID 5, vinculados y únicos |
| Cantidad y precio unitario | 2 unidades a HNL 100.00 |
| Total pedido, venta y factura | HNL 200.00 |
| Saldo pendiente | HNL 200.00 |
| Pagos registrados | 0 |
| Reserva | Consumida una sola vez: 2 unidades |
| Existencias físicas | 8 iniciales, 6 finales, 0 reservadas |
| Proyecciones de producto y variante | 6 unidades |
| Kardex | Una salida vinculada, 2 unidades, 8 a 6 |
| Movimiento financiero | Uno, pendiente, HNL 200.00 |
| Empresa B | Sin pedido, venta ni factura del ensayo |
| Accesos sintéticos | Revocados, evidencia de auditoría conservada |

Se verificaron además la cotización convertida, cardinalidad exacta de detalles de pedido/factura/reserva, estados canónicos de documentos y el esquema físico. Las 23 comprobaciones de recuperación se ejecutaron en transacciones de solo lectura, sin emitir otra factura ni crear cobros.

## Recuperación y cierre

- 46188098152: falla inicial de Scope Lock por etiqueta diagnóstica no canónica, corregida sin alterar el control.
- 46188526476: conversión auténtica, replay, aislamiento y revocación aprobados; error MySQL 1054/42S22 en lectura posterior de total no persistido en PedidosVenta. No se repitió la mutación.
- 46189830613: Scope Lock aprobado; GitHub CLI rechazó descarga del registro histórico por secuencias de terminal, antes de conectar a Aiven. Se corrigió la recuperación con descarga autenticada a fichero temporal y analizador exacto sin imprimir registros crudos.
- 46190056752: Scope Lock y cinco gates causales aprobados; autoprueba del analizador PASS; 25 marcadores históricos verificados; QA10_PHYSICAL_SCHEMA=PASS; QA10_PHYSICAL_CHECKS=PASS count=23; QA10_AIVEN_CONVERSION_RECOVERY=PASS run=46188526476 order=5 sale=5 invoice=5 total=200 reserve=2 stock=6 payments=0; QA10_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS; QA10_PEDIDO_FACTURA_LIVE_CERTIFICATE=PASS a las 21:09:28 UTC. Run SUCCESS.

## Límites

Queda cerrado el punto 10 en QA. La prueba real corresponde a un pedido comercial sintético originado en cotización; conservación del snapshot fiscal del checkout, rollback y concurrencia se acreditan por los gates MySQL causales, no por otra factura real de checkout. Los documentos de ensayo permanecen aislados en empresas desactivadas para auditoría; no se eliminan ni se reactivan accesos. No se certifica el punto 12, un cobro electrónico, ni la totalidad de QA-FN-05. Cierre documental exclusivamente QA; sin intervención en DEV, MAIN, Skills, automatizaciones, datos o infraestructura.
