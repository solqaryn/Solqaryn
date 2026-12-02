# QA-UI-01 — Certificado local de tablas y ciclo de vida de compras

Fecha: 2026-12-02, Honduras. SOLQARYN QA, QA_MANUAL_OWNER.

**CERTIFICADO el alcance funcional local exacto de tablas pobladas y decisiones de Solicitudes y Órdenes de compra.** SHA causal `4de60d75ebd031f1f03fe0d3f9624c8f22be6308`, [46963857094](https://github.com/solqaryn/Solqaryn/actions/runs/46963857094), intento 1 SUCCESS.

- [Plan 143759149079](https://github.com/solqaryn/Solqaryn/actions/runs/46963857094/job/143759149079): Scope Lock y QA_PURCHASE_PRIOR_LIVE=PASS.
- [Navegador 143759339053](https://github.com/solqaryn/Solqaryn/actions/runs/46963857094/job/143759339053): 4/4 unitarias, compilaciones API/Angular, 2/2 casos exactos, cero fallos y omisiones, JUnit validado por el gate del workflow. [Artefacto 15650605996](https://github.com/solqaryn/Solqaryn/actions/runs/46963857094/artifacts/15650605996), digest declarado SHA256 3f46dc1f2534099b1fcdf6bfe0aa4c05a6a8b3658477a2592c9a355404bb1c12.
- [Cierre 143762431721](https://github.com/solqaryn/Solqaryn/actions/runs/46963857094/job/143762431721): QA_PURCHASE_LIFECYCLE_CLOSURE=PASS.

Por módulo: 11 borradores reales, filtros combinados, página de 10 y página restante, total y datos coherentes con la API, geometría en las 16 resoluciones, detalle real, rechazo controlado de envío sin mutación, envío y aprobación con readback, rechazo de solicitud/cancelación de orden con motivo, consulta ajena 404, filtros vacíos y limpieza. Órdenes: recuperación explícita de detalle tras 503 y reconciliación del listado tras cambio de estado. Se conservan las evidencias de editores y selectores no afectados.

La ejecución general 46963857170 es independiente y no se considera aprobada por este certificado. Su resultado y nueva equivalencia operativa deben verificarse. No se certifica RBAC granular por administrador ni escritura LIVE por la prueba descartable. Pendientes de compras: permisos granulares, equivalencia de la corrección desplegada y escenarios residuales aplicables. Pendientes de catálogos: reconciliación de consumidores y equivalencia desplegada. No se incrementa el contador integral. Publicación exclusivamente documental, sin cambios de aplicación ni nueva ejecución; rollback por revert. No iniciar QA-UI-02.
