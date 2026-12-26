# QA UX-06 — Trazabilidad y candidato de barrido final

Estado: **pendiente de barrido, despliegue y certificación**. Rama QA exclusivamente. Fuente de aplicación candidata: aa2d4cbe2db906289c77ce3d5381383a1a0d3511. Esta entrega sólo añade evidencia y orquestación: no modifica aplicación, API, esquema, datos ni permisos del servidor.

## Inventario conciliado

- 1.821 identificadores del inventario UX-01 conciliados: 1.820 vinculados a controles o grupos vigentes; UXA-162-005 (onboarding de suscripción empresarial) retirado intencionalmente. La empresa consulta su plan, contratación se administra desde plataforma. No reintroducir escritura ni proveedor de pago.
- 150/150 rutas históricas; 183 componentes; 1.970 controles inventariados más 15 host bindings de apertura institucional, total 1.985 controles trazados. Los 1.406 bindings explícitos no tienen omisiones en el parse; una clase huérfana sin plantilla ni ruta/importación activa se conserva fuera de la cobertura runtime. 1.985 controles NO son 1.985 pruebas distintas.
- 293 candidatos HTTP, incluyendo 246 con rastro de confirmación y 47 sin detector; clasificación por contrato y fuente. No confundir POST de consulta, preferencia reversible, login, diagnóstico sin envío, reintento idempotente o pago externo deshabilitado con una escritura comercial sin confirmación.
- 293/293 disponen de clasificación y referencia; 112 referencias a método/confirmación son evidencia estática de contrato, no acreditación de prueba individual. 89 trazan UX-04; 18 operaciones plataforma fueron cubiertas directamente por nuevo ensayo de contratos; 17 referencias históricas se comprobaron en el registro de ejecución; 11 brechas del bloque inicial están corregidas y sus familias verificadas en pruebas dirigidas. El resto se clasifica por su efecto real y la evidencia de su familia. Se conserva la distinción entre análisis estático, caso de prueba y control representativo.
- 15 aperturas declarativas usan navegación directa autorizada, no escritura. Los controles de retorno, consulta, filtro, selección, cierre y descarte se vinculan a su operación actual; una coincidencia de grupo no prueba identidad individual. Las acciones transaccionales se someten a validación causal y de autorización.

| Evidencia | Filas | SHA-256 |
| --- | ---: | --- |
| QA_UX_06_CONTROLES_2026-12-25.csv | 1.985 | 5b160ecdd33f7fca1bd7d898482f981b61b05a8e20662e558234702bf9710616 |
| QA_UX_06_OPERACIONES_2026-12-25.csv | 293 | 5db2d80a494fb8602c87b7764e91b8f72b3250b353c00e5644bc2d4c629b35a6 |

Inventario estático original del candidato aa2d4cbe: SHA-256 8a6054d3b71a868a0db66797291fc9e526e0af725711f92e1795c7d18211880b, verificado por equivalencia de blobs Git. Se mantiene evidencia histórica sin atribuir resultados de otra versión al candidato sin equivalencia causal.

## Correcciones efectuadas

1. Preparación de pedidos: inicio y cuatro transiciones; confirmación, empresa/identidad/permiso vigentes, bloqueo de doble acción y rechazo sin escritura.
2. Cotización: enviar, aceptar, convertir y duplicar; solicitud de compra: enviar. Confirmación explícita, revisión y bloqueo de estado vigente.
3. Cuenta pública: eliminación de dirección por confirmación nativa accesible, Esc/cancelar sin escritura y exactamente una eliminación del ámbito/perfil verificado, sin exponer identificadores internos. Se corrigió el único fallo dirigido de la primera prueba (el contrato público no expone identificador numérico de empresa).
4. Plataforma: volver a comprobar permiso para abrir revisión después del consentimiento; congelar estado e identidad al cambiar rol/usuario; congelar vínculo y estado de suscripción/plan antes de asignar. Pruebas de cancelación, revocación, cambio de registro, doble acción, resultado y descarga privada en simulación.

## Ejecuciones verificadas antes del barrido

- UX-05: [cierre 51872054918](https://github.com/solqaryn/Solqaryn/actions/runs/51872054918), [prevalidación 51872054532](https://github.com/solqaryn/Solqaryn/actions/runs/51872054532), SUCCESS, SHA 783fb98d4725e58b66c31b8fdd697453b94248a3.
- Control histórico G: [51877430570](https://github.com/solqaryn/Solqaryn/actions/runs/51877430570), SUCCESS, SHA 3d384108552c15e746a5eea6879f7d0188f5cb77, 55 unitarias y Chromium/API/MySQL aislado.
- Primera validación dirigida: [51878662914](https://github.com/solqaryn/Solqaryn/actions/runs/51878662914), 35 unitarias y compilaciones aprobadas; un fallo causal al abrir diálogo de dirección. Recuperación [51879211883](https://github.com/solqaryn/Solqaryn/actions/runs/51879211883), SUCCESS SHA 34eec7a106df30b7ab4175298d0e656429a5a1a9, 5 unitarias, 6 combinaciones públicas y 1 Chromium de tres familias ERP.
- Plataforma [51880383233](https://github.com/solqaryn/Solqaryn/actions/runs/51880383233), SUCCESS exacto aa2d4cbe, 24 unitarias, 4 Chromium, compilación administrativa bajo límite. Control de identidad paralelo [51880383023](https://github.com/solqaryn/Solqaryn/actions/runs/51880383023), SUCCESS: 5 backend, 131 unitarias frontend y 10 Chromium.
- Recuperación de 17 referencias históricas: [49046653515/job/150865655512](https://github.com/solqaryn/Solqaryn/actions/runs/49046653515/job/150865655512), 153 aprobadas, lotes 02, 04, 06, 07, 08, ventas y formularios persistidos; [51676067739/job/159746226012](https://github.com/solqaryn/Solqaryn/actions/runs/51676067739/job/159746226012), modales de costos de envío 1280/390/320; [51688049217/job/159779387665](https://github.com/solqaryn/Solqaryn/actions/runs/51688049217/job/159779387665), caja física, idempotencia y recuperación.

## Puerta de cierre

Una sola barrida coordinada de los cuatro grupos en 16 anchos, con las pruebas históricas de familias y escrituras controladas en MySQL/API aislados. Los controles dirigidos ya aprobados se conservan mediante igualdad exacta de árbol de ejecución; no se repiten innecesariamente. Se exige prevalidación del mismo SHA, despliegue exclusivamente QA, comprobación de versión servida y evidencia final, acta Word y actualización única de matriz al certificar. No se ejecuta transacción real, compra, envío externo ni modificación de DNS. FUT-01 permanece deshabilitado para cobros reales. No afecta otros entornos.
