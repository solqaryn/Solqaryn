# QA-FN-05 — Punto 8: descuentos e impuestos del checkout público
Fecha: 2026-11-28. Estado: CERTIFICADO en QA, técnica y operativamente, para el alcance fiscal del checkout comercial y su pedido en borrador.

## Identidad, arquitectura y alcance
- Repositorio solqaryn/Solqaryn; rama qa; QA_MANUAL_OWNER; PROJECT_SCOPE_LOCK=STRICT. Skill instalada y canónica QA coincidentes; Scope Lock exacto aprobado.
- Código funcional 041cff088b9855ddfbb3384d90e3cde6975a4ba0; HEAD de prueba 32ca8b8217de93c907e0cdee0b858ade32f2fec4. Diff exclusivo de script y workflow de prueba fiscal y CHANGELOG_AI.md. Angular 22.2.1, ASP.NET Core 10, EF Core 10.0.12, Oracle MySql.EntityFrameworkCore 10.0.9; MySQL QA 8.4.11.
- Render dep-dc5j6nm1egvs73c5642g LIVE sobre 041cff088b9855ddfbb3384d90e3cde6975a4ba0, finalizado 20:05:06 UTC. Vercel dpl_EY5c3FcBrfLULrm5F9zKpBndaD9M READY sobre 32ca8b8217de93c907e0cdee0b858ade32f2fec4; alias solqarynqa-nu.vercel.app, rama qa. Equivalencia funcional verificada; no repetir deploy del backend.
- GET https://solqarynqa-nu.vercel.app/api/health/ready, 20:18:23 UTC: HTTP 200, ready, database connected, X-Solqaryn-Environment=QA, X-Render-Origin-Server=Kestrel, no-store y cache MISS. La certificación operativa incluye metadata externa de despliegue antes y después de la prueba.
- No cambia el esquema: continúa V6 20261128183000_QaCheckoutPedidoV6, historial EF 115. Snapshot Fiscal versionado dentro del JSON de entrega existente. No DDL ni nueva migración.

## Gates causales aprobados
| Control | Evidencia |
| --- | --- |
| Compilación, backend, lint, frontend, scope | [46183476176](https://github.com/solqaryn/Solqaryn/actions/runs/46183476176) SUCCESS, 2552 pruebas backend y 77 pruebas navegador aprobadas |
| Persistencia fiscal MySQL y aislamiento | [46183476118](https://github.com/solqaryn/Solqaryn/actions/runs/46183476118) SUCCESS, 1 prueba dirigida aprobada |
| Esquema Oracle EF10 | [46183476103](https://github.com/solqaryn/Solqaryn/actions/runs/46183476103) SUCCESS, historial 115, baseline preservada |
| Barrido integral rutas y tema | [46183476102](https://github.com/solqaryn/Solqaryn/actions/runs/46183476102) SUCCESS en cuatro grupos de resoluciones |
| Certificación viva | [46183476098](https://github.com/solqaryn/Solqaryn/actions/runs/46183476098) SUCCESS |
| Prueba fiscal real desplegada | [46185189673](https://github.com/solqaryn/Solqaryn/actions/runs/46185189673) SUCCESS, job 141103405788, todos los pasos aprobados |

## Resultado fiscal verificable
Pedido sintético 4 creado por la API desplegada, en Borrador, con una línea y dos unidades. El script comprueba las siguientes cantidades en moneda QA:
| Concepto | Importe |
| --- | ---: |
| Productos antes de descuento | 200.00 |
| Descuento público 10% | 20.00 |
| Subtotal | 180.00 |
| Impuesto adicional 15% | 27.00 |
| Envío | 37.25 |
| Total persistido | 244.25 |
| Impuesto incluido 10% (informativo, no sumar nuevamente) | 18.18 |

Conforme a las reglas sintéticas acumulativas del motor fiscal, se comprueba la base imponible incluida de 181.82 y el impuesto incluido de 18.18. No se trata de una certificación de las tasas legales de una jurisdicción. Al modificar exclusivamente la tasa adicional sintética de 15% a 20%, la nueva cotización totaliza 253.25; el pedido anterior permanece en 244.25 y su JSON permanece idéntico. Se rechaza la cotización desactualizada y el total manipulado sin crear pedido ni cliente adicional.

## Evidencia operativa
- QA_FISCAL_QUOTE_DISCOUNT_INCLUDED_ADDITIONAL=PASS; QA_ORDER_SERVER_PRICES=PASS; QA_ORDER_FOREIGN_PRODUCT_DENIED=PASS; QA_ORDER_TAMPER_REJECTED=PASS.
- QA_ORDER_CREATE=PASS; QA_ORDER_REPLAY=PASS; QA_ORDER_KEY_CONFLICT=PASS; QA_ORDER_RECEIPT=PASS; QA_ORDER_NO_KEY_DENIED=PASS; QA_ORDER_WRONG_KEY_DENIED=PASS.
- QA_ORDER_PERSISTENCE=PASS order_id=4 detail_count=1 stock_unchanged=YES. Se comprueban detalle, moneda, envío, snapshot persistido y que el borrador no consume usos de promociones.
- QA_FISCAL_NEW_QUOTE=PASS; QA_FISCAL_STALE_QUOTE_DENIED=PASS; QA_FISCAL_HISTORICAL_REPLAY=PASS; QA_FISCAL_HISTORICAL_READ=PASS; QA_FISCAL_HISTORICAL_SNAPSHOT=PASS.
- QA_ORDER_ERP_LOGIN_A=PASS; QA_ORDER_ERP_LOGIN_B=PASS; QA_ORDER_ERP_READ_A=PASS; QA_ORDER_ERP_B_DENIED=PASS; QA_ORDER_ERP_TENANT_SPOOF_DENIED=PASS; QA_ORDER_ERP_ANONYMOUS_DENIED=PASS; QA_ORDER_DEPLOYED_FUNCTIONAL=PASS.
- QA_ORDER_ERP_IAM_CLEANUP=PASS; QA_ORDER_DRAFT_CLEANUP=PASS; QA_ORDER_CATALOG_CLEANUP=PASS inactive_audit_company=0. Se verificó retirada de las reglas fiscales y sus relaciones, productos, existencias, tarifas, almacén, sucursal y empresa de ensayo con las FK habilitadas. No se eliminaron auditorías.
- QA_CHECKOUT_FISCAL_LIVE_CERTIFICATE=PASS a las 20:17:26 UTC. El pedido 4 y sus registros de ensayo ya no permanecen como datos comerciales activos.

## Cierre y límites
Queda certificado el punto 8 para promociones públicas elegibles, cálculo tributario según reglas vigentes, distinción de impuestos incluidos/adicionales, validación de huella fiscal y total, persistencia, recibo y lectura ERP aislada. Regresión de navegador controlada aprobada; la prueba desplegada usa API real, no una nueva compra E2E de navegador contra el despliegue. Exenciones aplicables de cuentas autenticadas requieren cotización personalizada; no se certifica su aplicación automática. No se certifica una factura fiscal emitida, un cobro electrónico, confirmación, reserva ni el recorrido de pedido a factura. No se amplía el cierre a la totalidad de QA-FN-05. Los puntos 10 y 12 permanecen pendientes. Aviso no bloqueante de GitHub: actions/checkout@v4 declara Node 20 y el runner fuerza Node 24; se mantiene fuera de este cierre. La prueba es de ejecución única; no repetir mutaciones ni recrear el pedido ya retirado. Cierre documental exclusivo QA, sin cambios a código funcional, datos, configuración, DEV, MAIN o automatizaciones.
